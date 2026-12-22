"""
Uji akurasi OCR gender: bandingkan hasil OCR dokumen identitas dengan
`jkelamin` yang SUDAH terisi di DB.

Ini uji yang tepat sebelum memakai OCR untuk mengisi data kosong: kalau OCR
setuju dengan nilai yang sudah diketahui, hasilnya layak dipercaya. Kalau
sering berbeda, jangan dipakai.

Jalankan: uv run --with pymupdf python scripts/uji-akurasi-gender.py
"""

from __future__ import annotations

import csv
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ocr_identitas as ocr  # noqa: E402

SERVER = Path(__file__).resolve().parent.parent
ARSIP = SERVER / "Dokumentasi Siswa_i BUP"
LAPORAN = SERVER / "reports/uji-akurasi-gender.csv"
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
    """Jalankan psql --csv dan pecah hasilnya."""
    import os  # noqa: PLC0415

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


def main() -> None:
    # Siswa yang jenis kelaminnya sudah diketahui — jadi pembanding.
    siswa = tanya_db(
        "SELECT id::text, nama, jkelamin::text FROM siswa "
        "WHERE jkelamin::text IN ('Pria','Wanita') ORDER BY nama"
    )
    print(f"siswa dengan jkelamin terisi: {len(siswa)}")

    identitas = sorted(
        f for f in ARSIP.rglob("*") if f.is_file() and POLA_IDENTITAS.search(f.name)
    )
    print(f"berkas identitas            : {len(identitas)}")

    keluaran: list[dict] = []
    setuju = beda = tak_terbaca = tak_cocok = 0

    for b in identitas:
        try:
            teks = ocr.ocr_berkas_cache(b)
        except Exception:  # noqa: BLE001
            continue
        gender = ocr.jenis_kelamin_mrz(teks) or ocr.jenis_kelamin_label(teks) or ""
        if not gender:
            tak_terbaca += 1
            continue

        # Cocokkan berkas ini ke siswa lewat nama folder siswa di arsip.
        nama_folder = ""
        for bagian in reversed(b.relative_to(ARSIP).parts):
            if bagian.upper().startswith("BUP_"):
                nama_folder = bagian[4:]
                break
        if not nama_folder:
            tak_cocok += 1
            continue

        t = set(token(nama_folder))
        terbaik = None
        for id_siswa, nama, jk in siswa:
            u = set(token(nama))
            if not u:
                continue
            sama = t & u
            # Rasio ≥80% mencegah dua orang berbeda yang berbagi dua nama
            # umum dianggap sama.
            if len(sama) >= 2 and len(sama) / min(len(t), len(u)) >= 0.8:
                if terbaik is None or len(sama) > terbaik[3]:
                    terbaik = (id_siswa, nama, jk, len(sama))
        if not terbaik:
            tak_cocok += 1
            continue

        id_siswa, nama, jk_db, jml = terbaik
        jk_ocr = "Pria" if gender == "Laki-laki" else "Wanita"
        sama = jk_ocr == jk_db
        if sama:
            setuju += 1
        else:
            beda += 1
        keluaran.append(
            {"berkas": str(b.relative_to(SERVER)), "siswa": nama, "folder": nama_folder,
             "gender_db": jk_db, "gender_ocr": gender, "cocok": "ya" if sama else "TIDAK",
             "token_sama": str(jml)}
        )
        tanda = "OK " if sama else "BEDA"
        print(f"  {tanda} {nama[:28]:30} db={jk_db:7} ocr={gender:10} ({b.name[:30]})")

    with LAPORAN.open("w", encoding="utf-8", newline="") as f:
        penulis = csv.DictWriter(
            f, fieldnames=["berkas", "siswa", "folder", "gender_db", "gender_ocr", "cocok", "token_sama"]
        )
        penulis.writeheader()
        penulis.writerows(keluaran)

    total = setuju + beda
    print("")
    print(f"dibandingkan   : {total}")
    print(f"  setuju       : {setuju}")
    print(f"  beda         : {beda}")
    print(f"  gender tak terbaca / siswa tak cocok: {tak_terbaca} / {tak_cocok}")
    if total:
        print(f"akurasi        : {setuju / total * 100:.1f}%")
    print(f"laporan        : {LAPORAN}")


if __name__ == "__main__":
    main()
