"""
Pulihkan berkas hilang dengan bukti OCR.

Alur:
  1. Baca `reports/berkas-hilang.csv` (berkas yang dirujuk DB tapi tak ada).
  2. Untuk tiap baris, temukan folder siswa di arsip (cocokkan nama siswa).
  3. OCR setiap kandidat di folder siswa itu, hitung bukti:
     - tipe dokumen cocok (KTP vs paspor vs transkrip vs invoice)
     - nama pada dokumen muncul di nama siswa
     - NIK/nomor paspor cocok dengan yang tertulis di nama berkas
  4. Hanya kandidat berkeyakinan TINGGI yang disalin (opsional `--salin`).

Tanpa OCR: `--tanpa-ocr` (hanya cocokkan nama berkas, ditandai lemah).

Jalankan:  uv run --with pymupdf python scripts/pulihkan-ocr.py [--salin] [--batas N]
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import re
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ocr_identitas as ocr  # noqa: E402

SERVER = Path(__file__).resolve().parent.parent
ARSIP = SERVER / "Dokumentasi Siswa_i BUP"
MASUK = SERVER / "reports/berkas-hilang.csv"
LAPORAN = SERVER / "reports/pemulihan-ocr.csv"
TUJUAN = SERVER / "uploads/files"
CACHE = SERVER / "reports/cache-ocr"

# Cache OCR dipakai bersama modul lain (lihat ocr_identitas.ocr_berkas_cache).
ocr.set_cache_dir(CACHE)


def teks_ocr(berkas: Path) -> str:
    """OCR berkas dengan cache disk; mengembalikan teks."""
    return ocr.ocr_berkas_cache(berkas)


# Tipe dokumen yang dikenali dari NAMA BERKAS (bukan dibuang — ini sinyal).
# Catatan: `\b` gagal pada `_KTP` karena garis bawah dianggap karakter kata,
# jadi dipakai lookaround huruf saja.
POLA_TIPE = {
    "ktp": r"(?<![a-z])ktp(?![a-z])|kartu tanda penduduk",
    "paspor": r"passport|paspor",
    "visa": r"(?<![a-z])visa(?![a-z])",
    "transkrip": r"transcript|transkrip|nilai|gpa|accountsummary|unofficial",
    "invoice": r"invoice|(?<![a-z])inv(?![a-z])|billing|tagihan|bukti bayar",
    "ijazah": r"ijazah|diploma|degree",
    "kartu_mahasiswa": r"student\s*id|(?<![a-z])nim(?![a-z])",
    "surat": r"sponsor\s*letter|acceptance|pernyataan|rekomendasi|(?<![a-z])i-?20(?![a-z])",
}

GELAR = {
    "mr", "mrs", "ms", "dr", "drg", "ir", "prof", "s", "si", "sh", "se",
    "st", "mm", "mba", "msi", "ma", "msc", "bsc", "ba", "phd", "s1", "s2", "s3",
}


def token(nama: str) -> list[str]:
    """Token nama bermakna (tanpa gelar, tanpa tanda baca)."""
    return [
        t
        for t in re.sub(r"[^a-z\s]", " ", nama.lower()).split()
        if len(t) > 1 and t not in GELAR
    ]


def tipe_dari_nama(nama: str) -> set[str]:
    """Tipe dokumen menurut nama berkas."""
    rendah = nama.lower()
    return {t for t, pola in POLA_TIPE.items() if re.search(pola, rendah)}


def _jumlah(bukti: str) -> int:
    """Ambil angka dari bukti berformat 'nama di berkas:2/3'."""
    m = re.search(r":(\d+)/", bukti)
    return int(m.group(1)) if m else 0


def pindai_arsip() -> dict[str, list[Path]]:
    """Peta: token nama siswa (terurut) -> daftar berkas arsip siswa itu."""
    per_siswa: dict[str, list[Path]] = {}
    for berkas in ARSIP.rglob("*"):
        if not berkas.is_file():
            continue
        siswa = ""
        for bagian in reversed(berkas.relative_to(ARSIP).parts):
            if bagian.upper().startswith("BUP_"):
                siswa = bagian[4:]
                break
        if not siswa:
            continue
        kunci = " ".join(sorted(token(siswa)))
        per_siswa.setdefault(kunci, []).append(berkas)
    return per_siswa


def cari_siswa(per_siswa: dict[str, list[Path]], nama_siswa: str) -> str | None:
    """Cari kunci folder siswa yang paling cocok."""
    t = set(token(nama_siswa))
    if not t:
        return None
    kunci_persis = " ".join(sorted(t))
    if kunci_persis in per_siswa:
        return kunci_persis
    terbaik, skor_terbaik = None, 0.0
    for kunci in per_siswa:
        k = set(kunci.split())
        if not k:
            continue
        skor = len(t & k) / len(t | k)  # Jaccard
        if skor > skor_terbaik:
            terbaik, skor_terbaik = kunci, skor
    # Perlu tumpang tindih nyata: minimal 2 token sama.
    if terbaik and len(t & set(terbaik.split())) >= 2 and skor_terbaik >= 0.5:
        return terbaik
    return None


def nilai_kandidat(
    berkas: Path,
    nama_berkas_hilang: str,
    nama_siswa: str,
    token_siswa: set[str],
    tipe_diminta: set[str],
    tanpa_ocr: bool,
    ada_tipe_diminta: bool = True,
) -> dict:
    """Hitung bukti kecocokan satu kandidat."""
    bukti: list[str] = []
    skor = 0.0

    # 1) Tipe dokumen dari nama kandidat harus cocok.
    tipe_kandidat = tipe_dari_nama(berkas.name)
    tipe_sama = tipe_diminta & tipe_kandidat
    if tipe_diminta:
        if tipe_sama:
            skor += 3.0
            bukti.append(f"tipe cocok:{','.join(sorted(tipe_sama))}")
        elif ada_tipe_diminta:
            # Ada berkas bertipe benar di folder ini tapi yang ini bukan —
            # berarti kandidat yang salah.
            skor -= 2.0
            bukti.append(
                f"tipe beda (minta {','.join(sorted(tipe_diminta)) or '-'} "
                f"dapat {','.join(sorted(tipe_kandidat)) or '-'})"
            )
        else:
            # Tipe yang diminta tidak ada di folder siswa ini; jangan hukum,
            # cukup catat agar dokumennya dapat ditandai belum tersedia.
            bukti.append(f"tipe {','.join(sorted(tipe_diminta))} tidak ada di arsip")

    # 2) Token nama siswa muncul di nama berkas kandidat.
    tk_kandidat = set(token(berkas.name))
    token_sama = token_siswa & tk_kandidat
    if token_sama:
        rasio = len(token_sama) / max(1, len(token_siswa))
        skor += rasio * 2.0
        bukti.append(f"nama di berkas:{len(token_sama)}/{len(token_siswa)}")

    if tanpa_ocr:
        return {"skor": skor, "bukti": bukti, "teks": "", "gender": ""}

    # 3) OCR isi berkas — bukti terkuat.
    try:
        teks = teks_ocr(berkas)
    except Exception as e:  # noqa: BLE001
        return {"skor": skor, "bukti": bukti + [f"ocr gagal:{type(e).__name__}"], "teks": "", "gender": ""}

    if teks.strip():
        skor += 1.0
        bukti.append("ocr berhasil")
        # Nama pada dokumen muncul di nama siswa?
        nama_dok = set(token(ocr.bersihkan_nama(teks)))
        if nama_dok and nama_dok & token_siswa:
            skor += 3.0
            bukti.append(f"nama di dokumen:{len(nama_dok & token_siswa)}")
        # NIK pada nama berkas hilang vs NIK dokumen.
        nik_diminta = re.search(r"\b(\d{16})\b", nama_berkas_hilang)
        nik_dok = ocr.cari_nik(teks)
        if nik_diminta and nik_dok and nik_diminta.group(1) == nik_dok:
            skor += 5.0
            bukti.append("NIK sama")
        # Jenis dokumen menurut isi.
        jenis_isi = set(ocr.klasifikasi_jenis(teks))
        if tipe_diminta & jenis_isi:
            skor += 2.0
            bukti.append(f"isi cocok:{','.join(sorted(tipe_diminta & jenis_isi))}")

    gender = ocr.jenis_kelamin_mrz(teks) or ocr.jenis_kelamin_label(teks) or ""
    return {"skor": skor, "bukti": bukti, "teks": teks[:4000], "gender": gender}


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--salin", action="store_true", help="salin kandidat berkeyakinan tinggi")
    p.add_argument("--tanpa-ocr", action="store_true", help="hanya cocokkan nama berkas")
    p.add_argument("--batas", type=int, default=0, help="batasi jumlah baris (0 = semua)")
    p.add_argument("--ambang", type=float, default=5.0, help="skor minimum untuk disalin")
    arg = p.parse_args()

    per_siswa = pindai_arsip()
    print(f"berkas arsip: {sum(len(v) for v in per_siswa.values())} dalam {len(per_siswa)} folder siswa")

    with MASUK.open(encoding="utf-8-sig", newline="") as f:
        baris = list(csv.DictReader(f))
    if arg.batas:
        baris = baris[: arg.batas]

    keluaran = []
    n_salin = 0
    for i, b in enumerate(baris, 1):
        nama_berkas = b.get("berkas", "").strip()
        nama_siswa = b.get("siswa", "").strip()
        print(f"[{i}/{len(baris)}] {nama_berkas[:60]}")

        if nama_siswa.startswith("("):
            keluaran.append(
                {"berkas": nama_berkas, "siswa": nama_siswa, "status": "tanpa-nama-siswa",
                 "kandidat": "", "skor": "", "bukti": "", "gender": "", "disalin": ""}
            )
            continue

        kunci = cari_siswa(per_siswa, nama_siswa)
        if not kunci:
            keluaran.append(
                {"berkas": nama_berkas, "siswa": nama_siswa, "status": "siswa-tak-ditemukan",
                 "kandidat": "", "skor": "", "bukti": "", "gender": "", "disalin": ""}
            )
            continue

        token_siswa = set(kunci.split())
        tipe_diminta = tipe_dari_nama(nama_berkas)
        # Apakah ada berkas bertipe sama sekali di folder siswa ini?
        ada_tipe_diminta = any(
            tipe_diminta & tipe_dari_nama(k.name) for k in per_siswa[kunci]
        ) if tipe_diminta else True

        terbaik = None
        for kandidat in per_siswa[kunci]:
            hasil = nilai_kandidat(
                kandidat, nama_berkas, nama_siswa, token_siswa, tipe_diminta,
                arg.tanpa_ocr, ada_tipe_diminta,
            )
            if terbaik is None or hasil["skor"] > terbaik["skor"]:
                terbaik = {**hasil, "berkas": kandidat}

        if not terbaik:
            keluaran.append(
                {"berkas": nama_berkas, "siswa": nama_siswa, "status": "tanpa-kandidat",
                 "kandidat": "", "skor": "", "bukti": "", "gender": "", "disalin": ""}
            )
            continue

        # ATURAN KERAS: skor tinggi saja tidak cukup. Kandidat harus punya
        # bukti identitas — minimal 2 token nama siswa muncul, ATAU NIK sama.
        # Tanpa ini, berkas tipe sama milik orang lain bisa ikut lolos
        # (mis. invoice mahasiswa lain yang hanya 1 token namanya beririsan).
        bukti_kuat = ("NIK sama" in terbaik["bukti"]) or any(
            b.startswith("nama di berkas:") and _jumlah(b) >= 2 for b in terbaik["bukti"]
        )

        # Bila dokumen bertipe yang diminta TIDAK ADA di arsip siswa ini,
        # kandidat terbaik pasti berkas jenis lain. Menyalinnya akan
        # memulihkan isi yang salah, jadi dinyatakan belum tersedia —
        # bukan dipulihkan.
        if tipe_diminta and not ada_tipe_diminta:
            keluaran.append(
                {"berkas": nama_berkas, "siswa": nama_siswa,
                 "status": "dokumen-tak-ada-di-arsip",
                 "kandidat": "", "skor": f"{terbaik['skor']:.1f}",
                 "bukti": f"siswa ada, dokumen {','.join(sorted(tipe_diminta))} tidak ditemukan",
                 "gender": terbaik.get("gender", ""), "disalin": ""}
            )
            continue

        if terbaik["skor"] < arg.ambang or not bukti_kuat:
            keluaran.append(
                {"berkas": nama_berkas, "siswa": nama_siswa,
                 "status": "perlu-tinjauan" if terbaik["skor"] >= arg.ambang else "keyakinan-rendah",
                 "kandidat": str(terbaik["berkas"].relative_to(SERVER)),
                 "skor": f"{terbaik['skor']:.1f}", "bukti": "; ".join(terbaik["bukti"]),
                 "gender": terbaik.get("gender", ""), "disalin": ""}
            )
            continue

        disalin = ""
        if arg.salin:
            tujuan = TUJUAN / nama_berkas
            if not tujuan.exists():
                shutil.copy2(terbaik["berkas"], tujuan)
                disalin = "ya"
                n_salin += 1
            else:
                disalin = "sudah ada"

        keluaran.append(
            {"berkas": nama_berkas, "siswa": nama_siswa, "status": "yakin",
             "kandidat": str(terbaik["berkas"].relative_to(SERVER)),
             "skor": f"{terbaik['skor']:.1f}", "bukti": "; ".join(terbaik["bukti"]),
             "gender": terbaik.get("gender", ""), "disalin": disalin}
        )

    with LAPORAN.open("w", encoding="utf-8", newline="") as f:
        penulis = csv.DictWriter(
            f, fieldnames=["berkas", "siswa", "status", "kandidat", "skor", "bukti", "gender", "disalin"]
        )
        penulis.writeheader()
        penulis.writerows(keluaran)

    yakin = sum(1 for k in keluaran if k["status"] == "yakin")
    print("")
    print(f"yakin          : {yakin}/{len(keluaran)}")
    print(f"disalin        : {n_salin}")
    print(f"laporan        : {LAPORAN}")


if __name__ == "__main__":
    main()
