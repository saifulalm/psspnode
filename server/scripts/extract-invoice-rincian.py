"""Baca metadata invoice PDF ke data/invoice-rincian.json.

Skrip ini melengkapi entri yang sudah ada (charges/credits/balance dari
pembacaan sebelumnya) dengan kolom yang tertulis di invoice tetapi belum
tercatat: statement date, due date, nomor invoice, semester, dan nama
mahasiswa. Angka yang sudah ada TIDAK diubah.

Jalankan dari folder server:
    python scripts/extract-invoice-rincian.py
"""

from __future__ import annotations

import json
import re
import sys
from datetime import date
from pathlib import Path

import pymupdf

SERVER_ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = SERVER_ROOT / "data" / "invoice-rincian.json"
FILES_DIR = SERVER_ROOT / "uploads" / "files"

BULAN = {
    "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6,
    "july": 7, "august": 8, "september": 9, "october": 10, "november": 11,
    "december": 12,
}

RE_TANGGAL = re.compile(r"\b([A-Z][a-z]+)\s+(\d{1,2}),\s*(\d{4})\b")
RE_TANGGAL_NUMERIK = re.compile(r"\b(\d{1,2})/(\d{1,2})/(\d{4})\b")
RE_INVOICE = re.compile(
    r"invoicenumber[:#]?\s*([a-z0-9][a-z0-9\-/]{3,})"
    r"|invoice\s*(?:no\.?|number|#)\s*:?\s*([a-z0-9][a-z0-9\-/]{3,})"
    r"|invoice\s*:?\s*(?!date|no\b|number)([a-z0-9][a-z0-9\-/]{3,})",
    re.IGNORECASE,
)
RE_NAMA = re.compile(r"^[^\n]*?\bName\s*:\s*([^\n]+)$", re.IGNORECASE | re.MULTILINE)
RE_SEMESTER = re.compile(r"\b(Spring|Summer|Fall|Winter)\s+(\d{4})\b", re.IGNORECASE)
RE_DUE = re.compile(r"\bDue\s*Date\s*:?\s*([^\n]+)", re.IGNORECASE)


def tanggal_iso(teks: str) -> str | None:
    """Ubah 'May 10, 2024' menjadi '2024-05-10'."""
    cocok = RE_TANGGAL.search(teks or "")
    if not cocok:
        return None
    bulan = BULAN.get(cocok.group(1).lower())
    if not bulan:
        return None
    try:
        return date(int(cocok.group(3)), bulan, int(cocok.group(2))).isoformat()
    except ValueError:
        return None


def baca_teks(path: Path) -> str:
    with pymupdf.open(path) as dokumen:
        return "\n".join(halaman.get_text("text") for halaman in dokumen)


def baris_dekat(teks: str, label: str, jendela: int = 160) -> str | None:
    """Ambil nilai di kanan label pada baris yang sama (layout PDF datar)."""
    posisi = teks.lower().find(label.lower())
    if posisi < 0:
        return None
    potongan = teks[posisi : posisi + jendela]
    return potongan


def ekstrak(nama: str, teks: str) -> dict:
    hasil: dict[str, object] = {}

    # Statement date: label "Date"/"Statement Date" lebih dulu, lalu tanggal
    # pertama di bagian atas dokumen (invoice selalu mencetak tanggal terbit
    # di kepala surat), terakhir format numerik M/D/YYYY.
    jendela_date = baris_dekat(teks, "Date:")
    if jendela_date:
        iso = tanggal_iso(jendela_date)
        if iso:
            hasil["statement_date"] = iso

    if "statement_date" not in hasil:
        awal = teks[:1400]
        cocok = re.search(r"\b(?:Statement\s*)?DATE\b[^\n]*\n?\s*([A-Z][a-z]+\s+\d{1,2},\s*\d{4})", awal, re.IGNORECASE)
        if cocok:
            iso = tanggal_iso(cocok.group(1))
            if iso:
                hasil["statement_date"] = iso

    if "statement_date" not in hasil:
        cocok = RE_TANGGAL.search(teks[:1400])
        if cocok:
            iso = tanggal_iso(cocok.group(0))
            if iso:
                hasil["statement_date"] = iso

    if "statement_date" not in hasil:
        cocok = RE_TANGGAL_NUMERIK.search(teks[:600])
        if cocok:
            bulan, hari, tahun = int(cocok.group(1)), int(cocok.group(2)), int(cocok.group(3))
            try:
                hasil["statement_date"] = date(tahun, bulan, hari).isoformat()
            except ValueError:
                pass

    cocok = RE_DUE.search(teks)
    if cocok:
        nilai = " ".join(cocok.group(1).split())
        if nilai:
            hasil["due_date_text"] = nilai[:80]
            iso = tanggal_iso(nilai)
            if iso:
                hasil["due_date"] = iso

    cocok = RE_INVOICE.search(teks)
    if cocok:
        nilai = next((g for g in cocok.groups() if g), None)
        if nilai:
            hasil["invoice_number"] = nilai.strip()

    for baris in teks.splitlines():
        if "name:" not in baris.lower():
            continue
        if any(kata in baris.lower() for kata in ("account", "bank", "beneficiary")):
            continue
        cocok = RE_NAMA.search(baris)
        if cocok:
            kandidat = " ".join(cocok.group(1).split())
            if 2 < len(kandidat) <= 120:
                hasil["student_name"] = kandidat
                break

    cocok = RE_SEMESTER.search(teks)
    if cocok:
        hasil["semester"] = f"{cocok.group(1).capitalize()} {cocok.group(2)}"

    if "semester" not in hasil:
        cocok = re.search(r"(Spring|Summer|Fall|Winter)\s+(\d{4})\s+Semester", nama, re.IGNORECASE)
        if cocok:
            hasil["semester"] = f"{cocok.group(1).capitalize()} {cocok.group(2)}"

    return hasil


def main() -> int:
    if not DATA_PATH.exists():
        print(f"Data tidak ditemukan: {DATA_PATH}", file=sys.stderr)
        return 1

    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    total = len(data)
    terbaca = {k: 0 for k in ("statement_date", "due_date", "invoice_number", "semester", "student_name")}
    diproses = 0
    hilang: list[str] = []

    for nama, entri in sorted(data.items()):
        path = FILES_DIR / nama
        if not path.exists():
            hilang.append(nama)
            continue
        try:
            teks = baca_teks(path)
        except Exception as galat:  # noqa: BLE001 - laporan, bukan crash
            print(f"  gagal membaca {nama}: {galat}", file=sys.stderr)
            continue
        diproses += 1
        entri.update(ekstrak(nama, teks))
        for kunci in terbaca:
            if entri.get(kunci):
                terbaca[kunci] += 1

    DATA_PATH.write_text(
        json.dumps(data, ensure_ascii=False, indent=1, sort_keys=True) + "\n",
        encoding="utf-8",
    )

    print(f"diproses {diproses}/{total}, berkas tidak ada {len(hilang)}")
    for kunci, jumlah in terbaca.items():
        print(f"  {kunci}: {jumlah}/{diproses}")
    if hilang:
        print("contoh tidak ada:", hilang[:3])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
