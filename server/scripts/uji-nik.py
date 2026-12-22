"""
Analisis NIK dari OCR dokumen identitas.

Tiga pertanyaan dijawab:
  1. Seberapa sering NIK terbaca dari 145 KTP/paspor di arsip?
  2. Bila siswa sudah punya NIK di DB, apakah NIK OCR sama? (uji akurasi)
  3. Berapa siswa yang NIK-nya kosong bisa diisi dari OCR? (peluang)

Jalankan: uv run --with pymupdf python scripts/uji-nik.py
"""

from __future__ import annotations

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
LAPORAN = SERVER / "reports/uji-nik.csv"
PSQL = r"C:\laragon\bin\postgresql\postgresql\bin\psql.exe"

ocr.set_cache_dir(SERVER / "reports/cache-ocr")
POLA_IDENTITAS = re.compile(r"ktp|passport|paspor", re.I)


def _password_db() -> str:
    env = SERVER / ".env"
    if not env.exists():
        return ""
    m = re.search(r'DATABASE_URL="?postgresql://postgres:([^@"]+)@', env.read_text(encoding="utf-8"))
    return m.group(1) if m else ""


def tanya_db(sql: str) -> list[list[str]]:
    env = dict(os.environ)
    if not env.get("PGPASSWORD"):
        env["PGPASSWORD"] = _password_db()
    hasil = subprocess.run(
        [PSQL, "-h", "127.0.0.1", "-U", "postgres", "-d", "pssp_v2", "--csv", "-c", sql],
        capture_output=True, text=True, env=env, timeout=180,
    )
    if hasil.returncode != 0:
        raise RuntimeError(hasil.stderr.strip()[:300])
    baris = list(csv.reader(hasil.stdout.splitlines()))
    return baris[1:] if baris else []


def token(nama: str) -> set[str]:
    return {t for t in re.sub(r"[^a-z\s]", " ", nama.lower()).split() if len(t) > 1}


def siswa_dari_folder(berkas: Path) -> str:
    for bagian in reversed(berkas.relative_to(ARSIP).parts):
        if bagian.upper().startswith("BUP_"):
            return bagian[4:]
    return ""


def main() -> None:
    siswa = tanya_db("SELECT id::text, nama FROM siswa ORDER BY nama")
    nik_db = {
        r[0]: r[1]
        for r in tanya_db("SELECT id::text, nik FROM siswa WHERE nik ~ '^[0-9]{16}$'")
    }

    identitas = sorted(f for f in ARSIP.rglob("*") if f.is_file() and POLA_IDENTITAS.search(f.name))
    print(f"berkas identitas: {len(identitas)}")

    keluaran: list[dict] = []
    terbaca = valid = cocok = beda = 0
    peluang: dict[str, str] = {}  # id siswa -> NIK dari OCR

    for b in identitas:
        try:
            teks = ocr.ocr_berkas_cache(b)
        except Exception:  # noqa: BLE001
            continue
        nik = ocr.cari_nik(teks)
        gender_nik = ocr.gender_dari_nik(nik) if nik else ""

        # Cocokkan berkas ke siswa lewat nama folder BUP_<NAMA>.
        folder = siswa_dari_folder(b)
        t = token(folder)
        terbaik = None
        for id_siswa, nama in siswa:
            u = token(nama)
            if not u:
                continue
            sama = len(t & u)
            # Rasio ≥80% mencegah dua orang berbeda yang berbagi dua nama
            # umum dianggap sama.
            if sama >= 2 and sama / min(len(t), len(u)) >= 0.8:
                if terbaik is None or sama > terbaik[2]:
                    terbaik = (id_siswa, nama, sama)

        baris = {
            "berkas": b.name, "folder": folder, "nik_ocr": nik or "",
            "valid": "", "gender_nik": gender_nik,
            "siswa": terbaik[1] if terbaik else "", "nik_db": "", "cocok": "",
        }
        if nik:
            terbaca += 1
            ok, alasan = ocr.validasi_nik(nik)
            if ok:
                valid += 1
                baris["valid"] = "ya"
                if terbaik:
                    db = nik_db.get(terbaik[0], "")
                    baris["nik_db"] = db
                    if db:
                        if db == nik:
                            cocok += 1
                            baris["cocok"] = "ya"
                        else:
                            beda += 1
                            baris["cocok"] = "TIDAK"
                    else:
                        peluang.setdefault(terbaik[0], nik)
        else:
            baris["valid"] = "tak terbaca"
        keluaran.append(baris)

    with LAPORAN.open("w", encoding="utf-8", newline="") as f:
        penulis = csv.DictWriter(f, fieldnames=list(keluaran[0].keys()))
        penulis.writeheader()
        penulis.writerows(keluaran)

    print(f"NIK terbaca          : {terbaca}")
    print(f"NIK lolos validasi   : {valid}")
    print(f"NIK sama dengan DB   : {cocok}")
    print(f"NIK beda dengan DB   : {beda}")
    print(f"siswa nik-kosong bisa diisi dari OCR: {len(peluang)}")
    for id_siswa, nik in list(peluang.items())[:10]:
        nama = next((n for i, n in siswa if i == id_siswa), "")
        print(f"   {nama[:34]:36} {nik}  ({ocr.gender_dari_nik(nik)})")
    print(f"laporan: {LAPORAN}")


if __name__ == "__main__":
    main()
