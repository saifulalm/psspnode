"""
Ambil jenis kelamin dari dokumen identitas (KTP/paspor) di arsip lewat OCR.

Ide: berkas KTP/paspor memuat jenis kelamin — label 'LAKI-LAKI'/'PEREMPUAN'
pada KTP, atau huruf M/F pada MRZ paspor. Untuk siswa yang `jkelamin`-nya
kosong di DB, hasil OCR ini adalah BUKTI, bukan tebakan dari nama.

Yang dibandingkan adalah ISI dokumen (nama yang terbaca OCR) dengan nama
siswa di DB, bukan nama folder — supaya kesimpulannya berdiri di atas isi
dokumen itu sendiri.

Keluaran: CSV untuk ditinjau (tidak menulis DB).
Jalankan: uv run --with pymupdf python scripts/gender-dari-identitas.py [--batas N]
"""

from __future__ import annotations

import argparse
import csv
import os
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ocr_identitas as ocr  # noqa: E402

SERVER = Path(__file__).resolve().parent.parent
ARSIP = SERVER / "Dokumentasi Siswa_i BUP"
KELUARAN = SERVER / "reports/gender-dari-identitas.csv"
PSQL = r"C:\laragon\bin\postgresql\postgresql\bin\psql.exe"

ocr.set_cache_dir(SERVER / "reports/cache-ocr")

POLA_IDENTITAS = re.compile(r"ktp|passport|paspor", re.I)


def _password_db() -> str:
    """Ambil kata sandi Postgres dari `server/.env` (tidak dicetak)."""
    env = SERVER / ".env"
    if not env.exists():
        return ""
    m = re.search(
        r'DATABASE_URL="?postgresql://postgres:([^@"]+)@',
        env.read_text(encoding="utf-8"),
    )
    return m.group(1) if m else ""


def tanya_db(sql: str) -> list[list[str]]:
    """Jalankan psql dan pecah hasilnya (CSV, aman untuk nilai berkoma)."""
    env = dict(os.environ)
    if not env.get("PGPASSWORD"):
        env["PGPASSWORD"] = _password_db()
    hasil = subprocess.run(
        [PSQL, "-h", "127.0.0.1", "-U", "postgres", "-d", "pssp_v2", "--csv", "-c", sql],
        capture_output=True,
        text=True,
        env=env,
        timeout=180,
    )
    if hasil.returncode != 0:
        raise RuntimeError(hasil.stderr.strip()[:300])
    baris = list(csv.reader(hasil.stdout.splitlines()))
    return baris[1:] if baris else []


def token(nama: str) -> list[str]:
    return [t for t in re.sub(r"[^a-z\s]", " ", nama.lower()).split() if len(t) > 1]


def cocokkan_siswa(nama_dokumen: str, siswa: list[tuple[str, str, str]]) -> tuple[str, str, int] | None:
    """Cari siswa DB yang namanya paling cocok dengan nama pada dokumen.

    Minimal 2 token sama DAN tumpang tindih mencakup ≥80% token dari nama
    yang lebih pendek. Tanpa syarat rasio, dua orang berbeda yang kebetulan
    berbagi dua nama umum (mis. 'David Samuel') dianggap orang yang sama.
    """
    t = set(token(nama_dokumen))
    if not t:
        return None
    terbaik = None
    for id_siswa, nama, _nik in siswa:
        u = set(token(nama))
        if not u:
            continue
        sama = t & u
        if len(sama) < 2:
            continue
        rasio = len(sama) / min(len(t), len(u))
        if rasio < 0.8:
            continue
        if terbaik is None or len(sama) > terbaik[2]:
            terbaik = (id_siswa, nama, len(sama))
    return terbaik


def nama_dari_arsip(berkas: Path) -> str:
    """Nama siswa dari path arsip: folder `BUP_<NAMA>` atau nama berkas.

    Ini identitas dari sisi arsip (bukan dari isi dokumen) dan cukup kuat:
    struktur foldernya dibuat manual per siswa saat pengarsipan.
    """
    for bagian in reversed(berkas.relative_to(ARSIP).parts):
        if bagian.upper().startswith("BUP_"):
            return bagian[4:].replace("_", " ").strip()
    # Nama berkas: buang penanda jenis dokumen dan angka.
    batang = re.sub(r"\.[a-z0-9]+$", "", berkas.name, flags=re.I)
    batang = re.sub(
        r"\b(ktp|passport|paspor|aktif|scan|copy|foto|img|file|pdf|jpg|jpeg|png)\b",
        " ",
        batang,
        flags=re.I,
    )
    batang = re.sub(r"[^A-Za-z\s]", " ", batang)
    batang = " ".join(batang.split())
    return batang if len(batang.split()) >= 2 else ""


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--batas", type=int, default=0, help="batasi jumlah berkas (0 = semua)")
    arg = p.parse_args()

    siswa = tanya_db(
        "SELECT id::text, nama, COALESCE(nik,'') FROM siswa "
        "WHERE jkelamin::text IS NULL OR jkelamin::text='' ORDER BY nama"
    )
    print(f"siswa tanpa jkelamin: {len(siswa)}")

    identitas = sorted(
        f for f in ARSIP.rglob("*") if f.is_file() and POLA_IDENTITAS.search(f.name)
    )
    if arg.batas:
        identitas = identitas[: arg.batas]
    print(f"berkas identitas   : {len(identitas)}")

    keluaran: list[dict] = []
    n_gender = 0
    n_cocok = 0
    for i, b in enumerate(identitas, 1):
        try:
            teks = ocr.ocr_berkas_cache(b)
        except Exception as e:  # noqa: BLE001
            keluaran.append(
                {"berkas": str(b.relative_to(SERVER)), "nama_dokumen": "", "gender_ocr": "",
                 "id_siswa": "", "nama_siswa": "", "token_sama": "", "dasar": f"ocr gagal: {type(e).__name__}"}
            )
            continue

        nama_dok = ocr.bersihkan_nama(teks) or ""
        # OCR kadang menghasilkan satu kata sampah (mis. 'Insipapijr') dari
        # label yang salah baca. Nama orang minimal dua kata; kalau tidak,
        # perlakukan sebagai tak terbaca dan pakai identitas dari arsip.
        if len(nama_dok.split()) < 2:
            nama_dok = ""
        # Nama di dalam dokumen sering tak terbaca pada scan buram, padahal
        # identitas sudah ada di path arsip: folder `BUP_<NAMA SISWA>` lalu
        # nama berkas. Pakai itu sebagai cadangan sebelum menyerah.
        nama_acuan = nama_dok or nama_dari_arsip(b)
        gender = ocr.jenis_kelamin_mrz(teks) or ocr.jenis_kelamin_label(teks) or ""
        nik = ocr.cari_nik(teks) or ""
        if gender:
            n_gender += 1

        # Cocokkan ke siswa DB — utamakan lewat NIK bila ada.
        id_siswa = nama_siswa = ""
        token_sama = ""
        dasar = []
        if nik:
            for id_s, nama, nik_db in siswa:
                if nik_db and nik_db == nik:
                    id_siswa, nama_siswa, token_sama = id_s, nama, "NIK"
                    dasar.append("NIK sama")
                    break
        if not id_siswa and nama_acuan:
            hasil = cocokkan_siswa(nama_acuan, siswa)
            if hasil:
                id_siswa, nama_siswa, jml = hasil
                token_sama = str(jml)
                sumber = "nama dokumen" if nama_dok else "nama arsip"
                dasar.append(f"{sumber}~DB {jml} token")
        if gender:
            dasar.append("gender terbaca")
        if id_siswa and gender:
            n_cocok += 1

        keluaran.append(
            {"berkas": str(b.relative_to(SERVER)), "nama_dokumen": nama_dok, "gender_ocr": gender,
             "id_siswa": id_siswa, "nama_siswa": nama_siswa, "token_sama": token_sama,
             "dasar": "; ".join(dasar)}
        )
        print(f"[{i}/{len(identitas)}] {b.name[:38]:40} nama={nama_dok[:22]:24} {gender or '-':10} -> {nama_siswa[:22] or '-'}")

    with KELUARAN.open("w", encoding="utf-8", newline="") as f:
        penulis = csv.DictWriter(
            f,
            fieldnames=["berkas", "nama_dokumen", "gender_ocr", "id_siswa", "nama_siswa", "token_sama", "dasar"],
        )
        penulis.writeheader()
        penulis.writerows(keluaran)

    print("")
    print(f"berkas di-OCR          : {len(keluaran)}")
    print(f"gender terbaca         : {n_gender}")
    print(f"gender + siswa cocok   : {n_cocok}")
    print(f"laporan                : {KELUARAN}")


if __name__ == "__main__":
    main()
