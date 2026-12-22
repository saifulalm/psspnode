"""
Alat bantu OCR untuk dokumen identitas (gratis, tanpa unduhan model).

Dua jalur:
  - PDF : pymupdf merender halaman -> gambar PNG -> mesin OCR Windows
  - Gambar (jpg/png) : langsung ke mesin OCR Windows

Mesin OCR Windows (Windows.Media.Ocr) tersedia bawaan di Windows 10/11.
Bahasa: id-ID bila terpasang, selain itu en-US.

Pemakaian modul ini:
    import ocr_identitas
    teks = ocr_identitas.ocr_berkas("C:/path/berkas.pdf")
"""
from __future__ import annotations

import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

SKRIP_OCR = Path(
    os.environ.get(
        "PSSP_OCR_SCRIPT",
        str(Path(__file__).resolve().parent / "ocr-windows.ps1"),
    )
)

# Kode provinsi yang sah pada dua digit pertama NIK (Permendagri).
# Dipakai `validasi_nik` untuk menolak angka acak yang kebetulan 16 digit.
KODE_PROVINSI = frozenset(
    {
        11, 12, 13, 14, 15, 16, 17, 18, 19, 21,
        31, 32, 33, 34, 35, 36,
        51, 52, 53,
        61, 62, 63, 64, 65,
        71, 72, 73, 74, 75, 76,
        81, 82,
        91, 92, 93, 94, 95, 96,
    }
)

# Kata kunci jenis dokumen, dipilah agar hasil OCR bisa menilai
# apakah berkas memang KTP / paspor / ijazah / transkrip.
KUNCI_JENIS = {
    "ktp": ["ktp", "kartu tanda entitle", "kartu tanda penduduk", "nik", "ktp elektronik"],
    "paspor": ["paspor", "passport", "paspc", "paspgr", "paspor no"],
    "visa": ["visa", "visa aktif", "visa approval"],
    "ijazah": ["ijazah", "diploma", "sarjana", "s1", "s2", "gelar", "degree"],
    "transkrip": ["transkrip", "transcript", "nilai", "gpa", "skor", "cum laude"],
    "kartu_mahasiswa": ["kartu mahasiswa", "student id", "nim", "nomor induk mahasiswa"],
    "surat": ["surat", "letter", "pernyataan", "rekomendasi", "sponsor"],
}


def _jalankan_ps1(gambar: Path, bahasa: str = "") -> str:
    """Panggil mesin OCR Windows pada satu berkas gambar."""
    if not SKRIP_OCR.exists():
        raise FileNotFoundError(f"Skrip OCR tidak ada: {SKRIP_OCR}")
    cmd = [
        "powershell.exe",
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        str(SKRIP_OCR),
        "-Gambar",
        str(gambar),
    ]
    if bahasa:
        cmd += ["-Bahasa", bahasa]
    hasil = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    if hasil.returncode != 0:
        raise RuntimeError(f"OCR gagal: {hasil.stderr.strip()[:300]}")
    return hasil.stdout


def _gambar_dari_pdf(pdf: Path, dpi: int = 200, maks_halaman: int = 2) -> list[Path]:
    """Render halaman PDF menjadi PNG, dibatasi `maks_halaman`."""
    import pymupdf  # noqa: PLC0415

    hasil: list[Path] = []
    with pymupdf.open(pdf) as dokumen:
        for nomor in range(min(maks_halaman, dokumen.page_count)):
            halaman = dokumen[nomor]
            pix = halaman.get_pixmap(dpi=dpi)
            sementara = Path(tempfile.gettempdir()) / f"pssp-ocr-{os.getpid()}-{nomor}.png"
            pix.save(str(sementara))
            hasil.append(sementara)
    return hasil


def ocr_berkas(berkas: str | Path, bahasa: str = "", maks_halaman: int = 6) -> str:
    """OCR satu berkas PDF/gambar; kembalikan teks hasil baca.

    Untuk PDF, halaman pertama sering hanya berisi petunjuk ("PERHATIAN" pada
    paspor), jadi beberapa halaman dipindai dan yang paling banyak memuat
    penanda identitas dipakai.
    """
    berkas = Path(berkas)
    if not berkas.exists():
        raise FileNotFoundError(berkas)

    if berkas.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff", ".webp"}:
        return _jalankan_ps1(berkas, bahasa)

    # PDF: coba text layer dulu (murah), pakai OCR hanya bila perlu.
    teks_layer = _teks_layer_pdf(berkas)
    if len(teks_layer) >= 200 and _cukup_jelas(teks_layer):
        return teks_layer

    potongan: list[str] = []
    try:
        for gambar in _gambar_dari_pdf(berkas, maks_halaman=maks_halaman):
            teks = _jalankan_ps1(gambar, bahasa)
            gambar.unlink(missing_ok=True)
            potongan.append(teks)
            # Halaman ini sudah memuat data identitas — tidak perlu lanjut.
            if _ada_penanda_identitas(teks):
                break
    finally:
        pass
    return "\n".join(potongan)


# Penanda bahwa sebuah halaman memuat data identitas, bukan sekadar petunjuk.
_PENANDA_IDENTITAS = (
    r"nama\s*lengkap",
    r"full\s*name",
    r"jenis\s*kelamin",
    r"kewarganegaraan",
    r"no\.?\s*paspor",
    r"paspor\s*no",
    r"\d{6}[MF]\d",  # MRZ baris kedua
    r"laki\s*-?\s*laki",
    r"perempuan",
)


def _ada_penanda_identitas(teks: str) -> bool:
    return any(re.search(p, teks, re.I) for p in _PENANDA_IDENTITAS)


def _teks_layer_pdf(pdf: Path) -> str:
    try:
        import pymupdf  # noqa: PLC0415
    except ImportError:
        return ""
    try:
        with pymupdf.open(pdf) as dokumen:
            return "\n".join(dokumen[i].get_text() for i in range(dokumen.page_count))
    except Exception:
        return ""


# ── Cache OCR ───────────────────────────────────────────────────────────
# OCR satu dokumen bisa puluhan detik. Hasilnya disimpan per berkas, dikunci
# oleh (path, ukuran, waktu ubah), sehingga menjalankan ulang skrip menjadi
# cepat. Cache disimpan di `server/reports/cache-ocr`.

_CACHE_DIR: Path | None = None
_CACHE_MEM: dict[str, str] = {}


def set_cache_dir(folder: str | Path) -> None:
    """Tentukan folder cache OCR."""
    global _CACHE_DIR  # noqa: PLW0603
    _CACHE_DIR = Path(folder)


def _kunci_cache(berkas: Path) -> str:
    """Kunci stabil (hash() bawaan Python diacak tiap proses)."""
    import hashlib  # noqa: PLC0415

    s = berkas.stat()
    cap = hashlib.sha1(str(berkas).encode("utf-8")).hexdigest()[:16]
    return f"{cap}_{s.st_size}_{int(s.st_mtime)}.txt"


def ocr_berkas_cache(berkas: str | Path, bahasa: str = "") -> str:
    """Seperti `ocr_berkas`, tetapi hasilnya di-cache ke disk."""
    berkas = Path(berkas)
    if _CACHE_DIR is None:
        return ocr_berkas(berkas, bahasa)

    kunci = _kunci_cache(berkas)
    if kunci in _CACHE_MEM:
        return _CACHE_MEM[kunci]
    jalur = _CACHE_DIR / kunci
    if jalur.exists():
        teks = jalur.read_text(encoding="utf-8")
    else:
        teks = ocr_berkas(berkas, bahasa)
        _CACHE_DIR.mkdir(parents=True, exist_ok=True)
        jalur.write_text(teks, encoding="utf-8")
    _CACHE_MEM[kunci] = teks
    return teks


_BERASAL = set("il1.,:;'`~!@#$%^&*()[]{}\\|/<>?=+ \n\t")


def _cukup_jelas(teks: str) -> bool:
    """Heuristik: text layer PDF scan biasanya sampah (huruf acak)."""
    huruf = [c for c in teks if c.isalpha()]
    if len(huruf) < 40:
        return False
    konsonan = sum(1 for c in huruf if c.isupper() or c.islower())
    if konsonan / len(huruf) < 0.8:
        return False
    # Banyak kata pendek acak beruntun = hasil OCR sebelumnya yang jelek.
    kata = re.findall(r"[A-Za-z]{1,3}", teks)
    if len(kata) > 20 and len(kata) / max(1, len(teks.split())) > 0.75:
        return False
    return True


def klasifikasi_jenis(teks: str) -> list[str]:
    """Jenis dokumen yang terdeteksi dari teks OCR."""
    rendah = teks.lower()
    terdeteksi: list[str] = []
    for jenis, kunci in KUNCI_JENIS.items():
        if any(k in rendah for k in kunci):
            terdeteksi.append(jenis)
    return terdeteksi


def validasi_nik(nik: str) -> tuple[bool, str]:
    """Periksa kewajaran NIK 16 digit sebelum dipercaya.

    NIK = PPKKCC-DDMMYY-SSSS: dua digit pertama kode provinsi, lalu
    tanggal-bulan-tahun lahir. Perempuan ditandai tanggal + 40. Tanpa
    pemeriksaan ini, rangkaian 16 digit acak dari OCR (nomor rekening, nomor
    invoice) ikut lolos sebagai NIK.
    """
    if not nik or not re.fullmatch(r"\d{16}", nik):
        return False, "bukan 16 digit"
    if int(nik[:2]) not in KODE_PROVINSI:
        return False, "kode provinsi tak dikenal"
    hari = int(nik[6:8])
    if hari > 40:
        hari -= 40
    if not 1 <= hari <= 31:
        return False, "tanggal tak wajar"
    if not 1 <= int(nik[8:10]) <= 12:
        return False, "bulan tak wajar"
    return True, ""


def gender_dari_nik(nik: str) -> str:
    """Perempuan bila tanggal lahir di NIK ditambah 40 (konvensi Dukcapil)."""
    if not nik or not re.fullmatch(r"\d{16}", nik):
        return ""
    return "Wanita" if int(nik[6:8]) > 40 else "Pria"


def cari_nik(teks: str) -> str | None:
    """Ambil NIK 16 digit dari teks OCR.

    OCR sering menyisipkan spasi atau salah baca satu digit, jadi tiga cara
    dicoba: 16 digit berurutan, digit di sekitar label NIK, lalu baris ber-NIK.
    Setiap calon diperiksa `validasi_nik` supaya angka acak dari dokumen lain
    tidak dianggap NIK.
    """
    calon: list[str] = []

    # 1) 16 digit berurutan.
    calon += re.findall(r"(?<!\d)(\d{16})(?!\d)", teks.replace(" ", ""))

    # 2) Cari di sekitar label NIK, lalu buang semua non-digit.
    for m in re.finditer(r"\bNIK\b[^\d]{0,40}([\d\s]{10,25})", teks, re.I):
        calon.append(re.sub(r"\D", "", m.group(1)))

    # 3) Fallback: ambil digit dari baris yang menyebut NIK.
    for baris in teks.splitlines():
        if re.search(r"\bNIK\b", baris, re.I):
            calon.append(re.sub(r"\D", "", baris))

    for kandidat in calon:
        if len(kandidat) == 16 and validasi_nik(kandidat)[0]:
            return kandidat
    return None


def nama_mrz(teks: str) -> str:
    """Nama dari baris MRZ paspor.

    Baris pertama MRZ berformat `P<IDN<NAMA<<GIVEN<<<...`; `<` berperan
    sebagai pemisah kata. Ini sumber nama paling andal karena MRZ memakai
    huruf kapital tanpa noise.
    """
    for baris in teks.splitlines():
        bersih = baris.strip().replace(" ", "").upper()
        m = re.match(r"^P[<A-Z]{3}([A-Z<]{5,})", bersih)
        if not m:
            continue
        isi = m.group(1)
        # Buang padding di ujung.
        isi = isi.rstrip("<")
        if len(isi) < 4:
            continue
        bagian = [b for b in isi.split("<<") if b]
        nama = " ".join(b.replace("<", " ").strip() for b in bagian)
        nama = " ".join(nama.split())
        # MRZ tidak memuat gelar/digit; buang sisa aneh.
        nama = re.sub(r"[^A-Z\s]", "", nama)
        if len(nama) >= 4:
            return nama.title()
    return ""


def bersihkan_nama(teks: str) -> str:
    """Ambil nama lengkap dari teks OCR.

    Tiga sumber dicoba berurutan: baris MRZ (paling andal), label
    'NAMA LENGKAP'/'FULL NAME' di baris yang sama, lalu baris berikutnya.
    """
    mrz = nama_mrz(teks)
    if mrz:
        return mrz

    baris = teks.splitlines()
    for i, b in enumerate(baris):
        if re.search(r"nama\s*lengkap|full\s*name", b, re.I):
            sisa = re.split(r"nama\s*lengkap|full\s*name", b, flags=re.I)[-1]
            sisa = re.sub(r"[^A-Za-z\s'.-]", " ", sisa).strip()
            if len(sisa) >= 3:
                return " ".join(sisa.split())
            # Nilai ada di baris berikutnya.
            for lanjut in baris[i + 1 : i + 3]:
                kandidat = re.sub(r"[^A-Za-z\s'.-]", " ", lanjut).strip()
                # Lewati baris yang isinya label lain.
                if len(kandidat) >= 3 and not re.match(
                    r"^(golongan|darah|jenis|kelamin|alamat|agama|status|pekerjaan|nik|no)\b",
                    kandidat,
                    re.I,
                ):
                    return " ".join(kandidat.split())
    return ""


def jenis_kelamin_mrz(teks: str) -> str | None:
    """Jenis kelamin dari baris MRZ paspor (M = pria, F = wanita).

    MRZ baris kedua berformat: ...YYMMDD[MF]<...
    """
    for baris in teks.splitlines():
        bersih = baris.replace(" ", "")
        m = re.search(r"\d{6}([MF])\d", bersih)
        if m:
            return "Laki-laki" if m.group(1) == "M" else "Perempuan"
    return None


def jenis_kelamin_label(teks: str) -> str | None:
    """Jenis kelamin dari label KTP/akta ('LAKI-LAKI' / 'PEREMPUAN').

    Toleran terhadap salah-baca OCR: 'LAKI-LAKI' bisa terbaca 'LAKI LAKI',
    'LAK1-LAK1', atau 'IAKI-LAKE' (huruf I menggantikan L pada scan buram).
    """
    # Perempuan lebih ditulis 'PEREMPUAN'/'WANITA'; huruf yang mirip angka
    # (1/l, 0/o) dinormalkan dulu.
    t = teks.lower().replace("1", "l").replace("0", "o").replace("|", "l")
    if re.search(r"perempu|perempuan|wanita|female", t):
        return "Perempuan"
    # 'IAKI-LAKE' dan 'IAKI-LAKI' berasal dari LAKI-LAKI pada scan buram;
    # posisi L terbaca I. Huruf konsonan tengah (k/c) dan vokal akhir (i/e)
    # ikut dilonggarkan karena keduanya sering tertukar.
    if re.search(r"[il]a[klc][il]\s*-?\s*la[klc][ie]|pria|male", t):
        return "Laki-laki"
    return None


def nomor_paspor(teks: str) -> str | None:
    """Nomor paspor dari MRZ (2 huruf + 7 angka pada baris pertama)."""
    for baris in teks.splitlines():
        bersih = baris.replace(" ", "")
        m = re.search(r"([A-Z]{2}\d{7})", bersih)
        if m:
            return m.group(1)
    return None


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Pemakaian: python ocr_identitas.py <berkas> [...]", file=sys.stderr)
        raise SystemExit(1)
    for arg in sys.argv[1:]:
        teks = ocr_berkas(arg)
        print("=" * 70)
        print(arg)
        print("-" * 70)
        print(teks)
        print("jenis :", klasifikasi_jenis(teks))
        print("nik   :", cari_nik(teks))
        print("nama  :", bersihkan_nama(teks))
        print("paspor:", nomor_paspor(teks))
        print("gender:", jenis_kelamin_mrz(teks) or jenis_kelamin_label(teks))
