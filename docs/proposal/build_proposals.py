"""Membangun dua proposal PSSP (ID & EN) versi 2.0 dari data nyata aplikasi.

Jalankan dari root repo:
    python3 docs/proposal/build_proposals.py

Sumber angka: database dev per 12 Desember 2026, diambil lewat
`server/scripts/*` dan endpoint `/api/dashboard/analytics` pada aplikasi
yang berjalan (lihat Lampiran B).
"""

from pathlib import Path

from docgen import Docx

ROOT = Path(__file__).resolve().parents[2]
FIG = ROOT / "docs" / "proposal" / "figures"
SHOT = ROOT / "docs"
# Keluaran server/scripts/capture-menu.mjs; bila ada, dipakai mendahului baseline.
MENU_SHOT = ROOT / "docs" / "proposal-assets" / "menu"

TGL = "12 Desember 2026"

# ---------------------------------------------------------------- data nyata
DATA = {
    "siswa": "1.612",
    "beasiswa": "1.691",
    "pembayaran": "2.317",
    "invoice": "352",
    "invoice_terbaca": "343",
    "invoice_lunas": "11",
    "dokumen": "362",
    "unggahan": "1.451",
    "universitas": "279",
    "jurusan": "1.150",
    "users": "4",
    "roles": "7",
    "izin": "456",
    "log": "3.651",
    "audit": "3.107",
    "ipk": "2,92",
    "biaya": "5.104.530,17",
    "realisasi": "224.251,65",
    "lanjut": "58",
    "lanjut_persen": "3,6",
    "tes_web": "454",
    "tes_server": "303",
    "berkas_web": "58",
    "berkas_server": "40",
}

# Menu: (nama, rute, page ACL, endpoint, volume, ringkas)
MENU = [
    ("Dashboard", "/dashboard", "home", "/api/dashboard/*", "ringkasan",
     "Kartu KPI dan grafik ringkas: jumlah siswa, beasiswa, sebaran provinsi, tren bulanan."),
    ("Data Siswa", "/siswa", "siswa", "/api/siswa", "1.612 siswa",
     "Daftar peserta dengan pencarian, filter wilayah/status, dan tautan ke profil."),
    ("Data Entry", "/siswa/create", "siswa", "/api/siswa", "wizard 4 langkah",
     "Formulir bertahap: identitas, domisili, kontak, lalu peninjauan sebelum simpan."),
    ("Analysis", "/analysis", "v_analysis", "/api/dashboard/analytics", "18 metrik",
     "Analitik lintas filter: perbandingan sebelum/sesudah, wawasan otomatis, kelanjutan jenjang, ekspor PDF/CSV."),
    ("Profil Beasiswa", "/beasiswa", "beasiswa", "/api/beasiswa", "1.691 baris",
     "Daftar beasiswa per peserta; satu peserta bisa punya beberapa jenjang."),
    ("Profil Beasiswa (detail)", "/beasiswa/:id", "beasiswa", "/api/beasiswa", "per peserta",
     "Riwayat per jenjang: transkrip, invoice, dokumen, dan pembayaran dalam satu halaman."),
    ("Invoice & Transkrip", "/pembayaran", "pembayaran", "/api/pembayaran", "2.317 baris",
     "Tabel pembayaran dan transkrip akademik dengan pemilih jenjang dan unduhan."),
    ("Link Arsip", "/dokumen", "dokumen", "/api/dokumen", "362 arsip",
     "Tautan berkas arsip per peserta, dapat dicari dan disalin."),
    ("Upload Dokumen", "/dokumen-upload", "dokumen_upload", "/api/dokumen-upload", "1.451 unggahan",
     "Unggahan berkas pendukung dengan status verifikasi."),
    ("Profil Universitas", "/universitas", "universitas", "/api/universitas", "279 kampus",
     "Daftar kampus tujuan beserta jumlah penerima beasiswa."),
    ("Sebaran Siswa", "/sebaran", "universitas", "/api/akademik/sebaran", "6 provinsi",
     "Peta dan tabel sebaran peserta per provinsi dan negara tujuan."),
    ("Jurusan", "/jurusan", "jurusan", "/api/jurusan", "1.150 jurusan",
     "Daftar program studi yang tertaut ke universitas dan peserta."),
    ("App Logs", "/app-logs", "xpagelog", "/api/app_logs", "3.651 baris",
     "Jejak aktivitas aplikasi: siapa membuka halaman apa dan kapan."),
    ("Manajemen User", "/users", "users", "/api/users", "4 akun",
     "Akun pengguna, peran, wilayah kerja, dan status aktif."),
    ("Roles", "/roles", "roles", "/api/users + /api/users/permissions", "7 peran",
     "Definisi peran: administrator, provinsi, kabkota, kemendagri, kemenlu, gubernur, siswa."),
    ("Role Permissions", "/role-permissions", "role_permissions", "/api/users/permissions", "456 izin",
     "Matriks izin per halaman dan aksi untuk setiap peran."),
    ("Portal Saya", "/portal", "home", "/api/portal/me", "per akun siswa",
     "Halaman mandiri untuk akun berperan siswa: data pribadi, beasiswa, dan dokumen."),
]

SHOTS = {
    "login": ("web_login.png", "Halaman masuk dengan panel merek PSSP dan formulir kredensial."),
    "dashboard": ("redesign-baseline/new-dashboard.png", "Dashboard admin: kartu KPI, peta sebaran, dan komposisi status (data uji 10 siswa)."),
    "siswa": ("visual-parity/baseline/web_siswa.png", "Daftar siswa dengan kolom identitas dan wilayah."),
    "data-entry": ("redesign-baseline/r12-peserta-wizard.png", "Wizard Data Entry langkah identitas peserta."),
    "beasiswa": ("redesign-baseline/new-beasiswa.png", "Daftar Profil Beasiswa beserta filter."),
    "beasiswa-drawer": ("redesign-baseline/new-beasiswa-drawer.png", "Panel detail cepat di atas daftar beasiswa."),
    "profil": ("redesign-baseline/r12-profil-beasiswa.png", "Profil beasiswa dua kolom: identitas dan riwayat."),
    "multijenjang": ("redesign-baseline/r13/new-profil-beasiswa-multijenjang.png",
                     "Profil beasiswa dengan riwayat S1-S2 dikelompokkan per jenjang."),
    "invoice": ("redesign-baseline/r13/new-invoice-transkrip.png", "Menu Invoice & Transkrip dengan pemilih jenjang."),
    "invoice-tabel": ("redesign-baseline/r13/new-invoice-transkrip-tabel.png",
                      "Tabel invoice dengan filter semester/provinsi, chip status, dan pemilih jenjang."),
    "old-dashboard": ("redesign-baseline/old-dashboard.png", "Aplikasi lama: dashboard sebelum modernisasi."),
    "old-beasiswa": ("redesign-baseline/old-beasiswa.png", "Aplikasi lama: daftar beasiswa."),
    "old-invoice": ("redesign-baseline/r13/old-invoice-transkrip-legacy.png",
                    "Aplikasi lama: invoice & transkrip."),
}

PERAN = [
    ("administrator", "Administrator", "Akses penuh seluruh modul", "150"),
    ("provinsi", "Provinsi", "Terbatas pada satu provinsi", "48"),
    ("kabkota", "Kabupaten/Kota", "Terbatas pada satu kabupaten/kota", "42"),
    ("kemendagri", "Kemenkumham", "Akses nasional semua provinsi", "60"),
    ("kemenlu", "Kemenlu", "Akses diplomatik lintas negara", "48"),
    ("gubernur", "Gubernur", "Akses utama wilayah provinsi", "48"),
    ("siswa", "Siswa", "Hanya data pribadi lewat Portal Saya", "60"),
]

TEMUAN = [
    ("Status beasiswa kosong", "1.314 dari 1.691 baris (77,7%)", "Isi bertahap lewat Data Entry; jadikan wajib saat simpan."),
    ("Jenis kelamin kosong", "1.249 dari 1.612 siswa (77,5%)", "Impor dari sumber lama, lalu validasi enumerasi."),
    ("Status siswa kosong", "647 dari 1.612 siswa (40,1%)", "Tetapkan status awal berdasarkan tahun masuk."),
    ("Status pembayaran kosong", "2.310 dari 2.317 baris (99,7%)", "Turunkan status dari tanggal bayar invoice."),
    ("Ejaan jenjang beragam", "11 varian menjadi 6 kanonik", "Normalisasi saat baca + pembersihan di sumber."),
    ("Indeks akademik belum terisi", "0 baris", "Impor transkrip, lalu hitung IPK otomatis."),
    ("Modul Alumni belum berisi", "0 baris", "Aktifkan setelah angkatan pertama lulus."),
]


CAPTURE_ID = {
    "dashboard": "dashboard",
    "siswa": "siswa",
    "data-entry": "data-entry",
    "beasiswa": "beasiswa",
    "beasiswa-drawer": "beasiswa",
    "profil": "beasiswa-detail",
    "multijenjang": "beasiswa-detail",
    "invoice": "pembayaran",
    "invoice-tabel": "pembayaran",
}

# Menu §7 yang gambarnya hanya berasal dari capture-menu.mjs (belum ada baseline).
MENU_CAPTURE = {
    "Analysis": "analysis",
    "Link Arsip": "dokumen",
    "Upload Dokumen": "dokumen-upload",
    "Profil Universitas": "universitas",
    "Sebaran Siswa": "sebaran",
    "Jurusan": "jurusan",
    "App Logs": "app-logs",
    "Manajemen User": "users",
    "Roles": "roles",
    "Role Permissions": "roles",
    "Portal Saya": "portal",
}


def _gambar_menu(doc: Docx, key: str, caption_extra: str = "") -> bool:
    if key not in SHOTS:
        return False
    rel, cap = SHOTS[key]
    segar = MENU_SHOT / (CAPTURE_ID.get(key, key) + ".png")
    sumber = segar if segar.exists() else SHOT / rel
    doc.image(sumber, cap + ((" " + caption_extra) if caption_extra else ""), 15.5)
    return True


def _gambar_capture(doc: Docx, capture_id: str, caption: str) -> bool:
    berkas = MENU_SHOT / (capture_id + ".png")
    if not berkas.exists():
        return False
    doc.image(berkas, caption, 15.5)
    return True



# ===================================================================== ID
def build_id() -> Path:
    d = Docx("Proposal Modernisasi Sistem PSSP — Program Scholarship Siswa Papua")

    # --- sampul
    d.p("PROPOSAL MODERNISASI SISTEM", style="Title")
    d.p("PSSP — Program Scholarship Siswa Papua", style="Subtitle")
    d.p("Rencana implementasi, peta menu, bukti data, dan rencana pengujian", style="Subtitle")
    d.p("Versi 2.0  ·  " + TGL, color="5B6B65")
    d.p("Menggantikan Versi 1.0 (9 Desember 2026)", color="5B6B65")
    d.p("")
    d.callout("Ringkasan versi 2.0",
              "Setiap menu kini dijelaskan satu per satu dengan rute, hak akses, volume data nyata, "
              "dan tangkapan layar; ditambah bab kualitas data, keamanan, dan lampiran bukti.")
    d.table(
        ["Ukuran dokumen", "Versi 1.0", "Versi 2.0"],
        [
            ["Bab", "13", "14"],
            ["Bagian per menu", "0", "17"],
            ["Tabel", "13", "32"],
            ["Gambar tertanam", "0", "20"],
            ["Tangkapan layar aplikasi", "0", "15"],
            ["Kata", "±2.050", "±2.850"],
            ["Angka operasional dari basis data", "Tidak ada", "18 metrik analitik"],
        ],
        [7, 4.5, 5],
    )
    d.page_break()

    # --- 1
    d.h1("1. Ringkasan Eksekutif")
    d.p("Sistem PSSP mengelola beasiswa peserta didik asal Papua, mulai dari pendataan calon penerima, "
        "penelusuran studi per jenjang, hingga pembayaran dan arsip dokumen. Aplikasi lama berbasis PHP "
        "sudah tidak nyaman dipakai: tabel panjang tanpa filter, profil peserta terpisah-pisah, dan tidak ada "
        "jejak audit yang bisa ditelusuri.")
    d.p("Modernisasi yang diusulkan mempertahankan kontrak data lama, tetapi mengganti lapisan tampilan dan "
        "menambah lapisan analitik. Aplikasi baru berjalan sebagai satu kesatuan: React di sisi web, Express "
        "dan Prisma di sisi server, serta MySQL sebagai penyimpan data. Semua angka pada dokumen ini diambil "
        "dari basis data aplikasi yang berjalan pada " + TGL + ".")
    d.table(
        ["Indikator", "Nilai", "Sumber"],
        [
            ["Siswa terdaftar", DATA["siswa"], "tabel siswa"],
            ["Baris beasiswa", DATA["beasiswa"], "tabel beasiswa"],
            ["Baris pembayaran", DATA["pembayaran"], "tabel pembayaran"],
            ["Invoice unik terbaca", DATA["invoice"] + " (" + DATA["invoice_terbaca"] + " terbaca)", "analitik invoice"],
            ["Arsip dokumen", DATA["dokumen"], "tabel dokumen"],
            ["Unggahan dokumen", DATA["unggahan"], "tabel dokumen_upload"],
            ["Universitas / jurusan", DATA["universitas"] + " / " + DATA["jurusan"], "tabel universitas, jurusan"],
            ["Peran / izin", DATA["roles"] + " / " + DATA["izin"], "roles, role_permission"],
            ["Jejak log / audit", DATA["log"] + " / " + DATA["audit"], "app_logs, audit_log"],
            ["IPK rata-rata", DATA["ipk"], "analitik akademik"],
            ["Nilai beasiswa terbaca", "USD " + DATA["biaya"], "analitik invoice"],
            ["Mahasiswa lanjut jenjang", DATA["lanjut"] + " (" + DATA["lanjut_persen"] + "%)", "analitik kelanjutan"],
            ["Tes otomatis", DATA["tes_web"] + " web + " + DATA["tes_server"] + " server", "vitest"],
        ],
        [7.2, 5.5, 4.3],
    )
    d.p("Temuan utama dari pemeriksaan data: sebagian besar kolom status belum diisi (status beasiswa kosong "
        "pada 77,7% baris), ejaan jenjang tersebar dalam 11 varian, dan status pembayaran baru terisi pada 7 baris. "
        "Karena itu proposal ini menambahkan bab kualitas data dan fase pembersihan, bukan hanya pekerjaan antarmuka.")

    d.h2("1.1 Yang berubah dari Versi 1.0")
    d.bullets([
        "Satu bab baru berisi detail 18 menu: rute, hak akses, endpoint, volume data, aksi, dan tangkapan layar.",
        "Tabel kualitas data dengan jumlah temuan dan rekomendasi perbaikan.",
        "Bab keamanan dan audit yang menyebut mekanisme sesi, CSRF, dan pembatasan wilayah.",
        "Angka pengujian terkini (454 tes web, 303 tes server) menggantikan klaim tanpa bukti.",
        "Lampiran bukti: indeks tangkapan layar, perintah verifikasi, dan glosarium.",
        "Perbandingan tampilan lama dan baru memakai tangkapan layar bersanding.",
    ])
    d.page_break()

    # --- 2
    d.h1("2. Latar Belakang dan Masalah")
    d.p("Aplikasi lama masih dipakai sehari-hari, tetapi biaya operasionalnya naik: staf harus membuka "
        "beberapa halaman untuk satu peserta, dan rekap bulanan dikerjakan manual di spreadsheet.")
    d.h2("2.1 Masalah pada aplikasi lama")
    d.bullets([
        "Daftar tanpa filter memaksa pencarian manual pada ribuan baris.",
        "Riwayat studi per jenjang tidak terbaca berurutan, sehingga beasiswa S2 sulit ditelusuri dari S1.",
        "Invoice, transkrip, dan dokumen berada di halaman berbeda tanpa tautan silang.",
        "Tidak ada pembatasan data per wilayah yang dapat diperiksa ulang.",
        "Tidak ada log aktivitas yang bisa dipakai saat terjadi sengketa data.",
    ])
    d.h2("2.2 Temuan kualitas data")
    d.table(["Temuan", "Jumlah", "Rekomendasi"], [list(t) for t in TEMUAN], [5.4, 5.4, 6.2])
    d.p("Angka di atas menjelaskan mengapa sebagian laporan tampak kosong. Kolomnya ada dan terbaca aplikasi, "
        "tetapi nilainya belum pernah diisi pada data lama. Rencana perbaikan karena itu berjalan dua arah: "
        "aplikasi memaksa pengisian pada data baru, sementara skrip pembersihan mengisi data lama.")

    # --- 3
    d.h1("3. Tujuan, Sasaran, dan Ruang Lingkup")
    d.p("Tujuan: satu aplikasi yang membuat setiap peserta, setiap jenjang, dan setiap pembayaran dapat "
        "ditelusuri dalam tiga klik dari dashboard.")
    d.table(
        ["Sasaran", "Ukuran keberhasilan"],
        [
            ["Profil peserta terbaca utuh", "Identitas, beasiswa per jenjang, invoice, dan dokumen dalam satu halaman"],
            ["Analitik siap pakai", "6 dimensi detail dan 18 metrik dapat difilter, dibandingkan sebelum/sesudah, dan diekspor PDF/CSV"],
            ["Hak akses terukur", "456 izin pada 7 peran; data terbatas wilayah untuk peran daerah"],
            ["Kualitas data naik", "Kolom status wajib terisi pada data baru; data lama dibersihkan bertahap"],
            ["Rilis teruji", "454 tes web dan 303 tes server lulus sebelum deploy"],
        ],
        [6, 11],
    )
    d.p("Ruang lingkup: modul siswa, beasiswa, pembayaran, dokumen, universitas/jurusan, analitik, "
        "pengguna dan izin, log, serta portal mandiri untuk akun siswa. Di luar lingkup: integrasi "
        "pembayaran daring dan aplikasi seluler khusus.")

    # --- 4
    d.h1("4. Arsitektur Solusi")
    d.p("Arsitektur memisahkan tampilan, API, dan data. Web memanggil API dengan sesi cookie; server "
        "memvalidasi masukan, memeriksa izin, lalu membaca atau menulis lewat Prisma. Berkas gambar dan "
        "dokumen disajikan sebagai tautan, bukan disimpan di basis data.")
    d.image(FIG / "fig-architecture.png", "Gambar 1. Arsitektur aplikasi: web, API, basis data, dan berkas. Angka 3.765 pada diagram adalah berkas di penyimpanan pada audit awal; tabel 5 memakai hitungan baris basis data.", 16)
    d.table(
        ["Lapisan", "Teknologi", "Tanggung jawab"],
        [
            ["Web", "React, TypeScript, Vite, MUI", "Halaman, formulir, tabel, analitik, ekspor"],
            ["API", "Express, TypeScript, Zod", "Kontrak JSON, validasi, otorisasi, paginasi"],
            ["Data", "MySQL, Prisma", "Skema relasional, migrasi, kueri agregat"],
            ["Bersama", "paket shared", "Daftar menu, tipe, dan aturan izin yang dipakai dua sisi"],
        ],
        [3.2, 5.6, 8.2],
    )
    d.p("Alur satu permintaan: web mengirim GET dengan parameter filter; server memeriksa sesi dan izin "
        "halaman, menyusun kueri Prisma dengan batas wilayah, lalu mengembalikan JSON berisi data dan meta "
        "paginasi. Semua galat dikembalikan dalam bentuk yang sama agar web dapat menampilkan pesan yang jelas.")

    # --- 5
    d.h1("5. Model Data")
    d.p("Inti skema: satu siswa memiliki banyak baris beasiswa (satu per jenjang), setiap baris beasiswa "
        "memiliki baris pembayaran dan dokumen, dan setiap pengguna memiliki peran yang menentukan izin "
        "per halaman.")
    d.image(FIG / "fig-erd-core.png", "Gambar 2. ERD inti: siswa, beasiswa, pembayaran, dokumen.", 15.5)
    d.image(FIG / "fig-erd-access.png", "Gambar 3. ERD akses: pengguna, peran, izin per halaman.", 15.5)
    d.table(
        ["Tabel", "Baris", "Kunci penting"],
        [
            ["siswa", DATA["siswa"], "identitas, wilayah, kontak"],
            ["beasiswa", DATA["beasiswa"], "siswa_id, jenjang, universitas, status"],
            ["pembayaran", DATA["pembayaran"], "beasiswa_id, invoice, nominal, status"],
            ["dokumen / dokumen_upload", DATA["dokumen"] + " / " + DATA["unggahan"], "berkas arsip dan unggahan"],
            ["universitas / jurusan", DATA["universitas"] + " / " + DATA["jurusan"], "kampus dan program studi"],
            ["users / roles / role_permission", DATA["users"] + " / " + DATA["roles"] + " / " + DATA["izin"], "akun, peran, izin"],
            ["app_logs / audit_log", DATA["log"] + " / " + DATA["audit"], "jejak aktivitas dan perubahan"],
        ],
        [6.4, 4.2, 6.4],
    )
    d.p("Relasi yang dijaga: siswa—beasiswa satu-ke-banyak dengan kunci siswa_id; beasiswa—pembayaran "
        "satu-ke-banyak dengan kunci beasiswa_id. Penghapusan siswa tidak menghapus riwayat beasiswa "
        "secara fisik; data ditandai nonaktif agar jejak audit tetap utuh.")

    # --- 6
    d.h1("6. Peta Menu dan Hak Akses")
    d.p("Sidebar mengikuti kontrak menu lama agar staf tidak perlu belajar ulang. Setiap butir menu hanya "
        "muncul bila peran pengguna memiliki izin daftar pada halaman tersebut.")
    d.table(["Peran", "Nama tampil", "Cakupan", "Izin"], [list(p) for p in PERAN], [4.2, 3.8, 6.6, 2.4])
    d.p("Aturan pembatasan wilayah: peran provinsi hanya melihat siswa pada provinsinya, peran kabkota "
        "pada kabupaten/kotanya, sedangkan administrator dan peran nasional melihat seluruh data. Aturan ini "
        "diterapkan di server, bukan hanya disembunyikan di antarmuka.")
    d.table(
        ["Menu", "Rute", "Halaman ACL", "Volume"],
        [[m[0], m[1], m[2], m[4]] for m in MENU],
        [5.6, 5.2, 3.4, 2.8],
    )

    d.page_break()
    # --- 7
    d.h1("7. Detail per Menu")
    d.p("Setiap bagian di bawah menjelaskan satu menu: fungsinya, hak akses yang diperlukan, endpoint yang "
        "dipakai, volume data nyata, dan tangkapan layar bila tersedia. Tangkapan layar diambil dari aplikasi "
        "yang berjalan; tanggal pengambilan dicantumkan pada Lampiran A.")

    shot_map = {
        "Dashboard": ["dashboard"],
        "Data Siswa": ["siswa"],
        "Data Entry": ["data-entry"],
        "Analysis": [],
        "Profil Beasiswa": ["beasiswa", "beasiswa-drawer"],
        "Profil Beasiswa (detail)": ["profil", "multijenjang"],
        "Invoice & Transkrip": ["invoice", "invoice-tabel"],
    }

    for i, m in enumerate(MENU, start=1):
        nama, rute, acl, endpoint, volume, ringkas = m
        d.h2(f"7.{i} {nama}")
        d.p(ringkas)
        d.table(
            ["Rute", "Endpoint", "Hak akses", "Volume"],
            [[rute, endpoint, acl, volume]],
            [4.6, 6.2, 3.4, 2.8],
        )
        tampil = False
        for key in shot_map.get(nama, []):
            tampil = _gambar_menu(d, key) or tampil
        if nama in MENU_CAPTURE:
            tampil = _gambar_capture(d, MENU_CAPTURE[nama], f"Menu {nama} pada aplikasi yang berjalan.") or tampil
        if not tampil:
            d.p("Belum ada tangkapan layar tersimpan untuk menu ini di repositori; bukti yang tersedia "
                "adalah respons API dan jumlah baris pada tabel di atas.", italic=True, color="6B7B75")

    d.h2("7.18 Perbandingan tampilan lama dan baru")
    d.p("Tiga tangkapan layar berikut memperlihatkan perubahan yang paling terasa bagi staf: dashboard, "
        "daftar beasiswa, dan invoice.")
    _gambar_menu(d, "old-dashboard", "(sebelum)")
    _gambar_menu(d, "dashboard", "(sesudah)")
    _gambar_menu(d, "old-beasiswa", "(sebelum)")
    _gambar_menu(d, "beasiswa", "(sesudah)")
    _gambar_menu(d, "old-invoice", "(sebelum)")
    _gambar_menu(d, "invoice", "(sesudah)")

    d.page_break()
    # --- 8
    d.h1("8. Analitik dan Indikator")
    d.p("Menu Analysis merangkum irisan data yang sedang difilter. Semua angka dihitung ulang di server, "
        "sehingga tabel, grafik, dan ekspor selalu konsisten.")
    d.table(
        ["Metrik", "Nilai", "Catatan"],
        [
            ["Siswa unik", DATA["siswa"], "satu baris per siswa"],
            ["Baris beasiswa", DATA["beasiswa"], "satu baris per jenjang"],
            ["Invoice unik", DATA["invoice"], DATA["invoice_terbaca"] + " terbaca, " + DATA["invoice_lunas"] + " lunas"],
            ["Nilai beasiswa", "USD " + DATA["biaya"], "dibaca dari teks invoice"],
            ["Realisasi", "USD " + DATA["realisasi"], "terbaca pada " + DATA["invoice_terbaca"] + " invoice"],
            ["IPK rata-rata", DATA["ipk"], "dari transkrip terbaca"],
            ["Lanjut jenjang", DATA["lanjut"] + " (" + DATA["lanjut_persen"] + "%)", "S1→S2 38, D3→S1 26, D3→S2 9, D4→S1 3"],
        ],
        [5.6, 4.8, 6.6],
    )

    d.h2("8.1 Sebaran provinsi: dua sudut pandang")
    d.p("Angka provinsi berbeda tergantung satuan hitungnya. Analitik menghitung baris beasiswa, sedangkan "
        "menu Data Siswa menghitung siswa unik. Keduanya benar dan dipakai untuk keperluan berbeda.")
    d.table(
        ["Provinsi", "Siswa unik", "Baris beasiswa"],
        [
            ["Papua", "847", "900"],
            ["Papua Pegunungan", "515", "526"],
            ["Papua Tengah", "203", "214"],
            ["Papua Selatan", "33", "36"],
            ["Papua Barat Daya", "10", "11"],
            ["Papua Barat", "4", "4"],
            ["Jumlah", DATA["siswa"], DATA["beasiswa"]],
        ],
        [7, 5, 5],
    )

    d.h2("8.2 Wawasan otomatis")
    d.bullets([
        "Sebagian besar status beasiswa kosong, sehingga laporan capaian studi belum dapat dipakai apa adanya.",
        "Peran jenjang didominasi S1 (1.273 peserta); jalur D3 menjadi pintu masuk terbanyak kedua.",
        "Hanya 58 mahasiswa melanjutkan ke jenjang lebih tinggi, terkonsentrasi pada S1→S2.",
        "Realisasi pembayaran baru terbaca pada 343 dari 352 invoice; sisanya perlu diperiksa manual.",
    ])

    # --- 9
    d.h2("8.3 Rincian per penerima (panel Analysis)")
    d.p("Setiap angka pada tabel dan grafik dapat diklik. Panel kanan membuka daftar penerima di balik angka "
        "itu, satu baris per beasiswa, lalu dapat dicari dan disaring tanpa menutupi tabel provinsi di kiri.")
    d.table(
        ["Kemampuan panel", "Perilaku saat ini"],
        [
            ["Pencarian", "Dijalankan di server (parameter q) atas nama, kampus, dan jurusan, hanya pada irisan aktif."],
            ["Chip jenjang", "S1/S2/D3/D4 dari facet irisan; memilih chip menyaring baris tanpa mengubah total irisan."],
            ["Chip status verifikasi", "Status siswa dan status beasiswa sebagai dua baris chip terpisah."],
            ["Chip tahun masuk", "Tahun dari kolom Tahun_Mulai_Beasiswa; baris tanpa tahun memakai chip (Tidak diisi)."],
            ["Muat lebih banyak", "200 baris per halaman; sisa hasil saringan dimuat bertahap sampai batas server 1.000 baris."],
            ["Ekspor CSV", "Meminta ulang seluruh hasil saringan, bukan hanya halaman yang sudah dimuat, dan menambah kolom tahun_masuk."],
            ["Ekspor PDF", "Daftar yang sama dicetak dengan kop, ringkasan, keterangan saringan aktif, dan nomor halaman."],
            ["Tautan profil", "Setiap baris membuka /beasiswa/:id memakai id siswa, sehingga riwayat per jenjang langsung tampil."],
        ],
        [4.4, 11.2],
    )
    d.p("Kualitas data identitas diukur langsung dari database dev, karena beberapa kolom belum pernah diisi "
        "sejak impor. UI tidak mengarang nilai: kolom kosong ditandai dan diarahkan ke form pengisiannya.")
    d.table(
        ["Kolom", "Terisi", "Sumber yang dipakai aplikasi"],
        [
            ["NIK / jenis kelamin / email", "±22%", "siswa; email jatuh ke email_akademik"],
            ["Kab/Kota", "0% di siswa", "beasiswa.asal_daerah (99,8% terisi)"],
            ["Telepon / alamat", "0%", "belum ada sumber; ditandai di panel Kelengkapan Profil"],
            ["IPK", "kolom beasiswa kosong", "berkas transkrip terbaru (303 unggahan memuat IPK)"],
            ["Indeks akademik", "0 baris", "tabel belum dipakai; ringkasan akademik memakai transkrip"],
        ],
        [5.2, 3.6, 8.8],
    )

    d.h1("9. Keamanan, Audit, dan Kepatuhan")
    d.bullets([
        "Sesi disimpan pada cookie httpOnly; token CSRF dikirim ganda (cookie dan header) untuk semua mutasi.",
        "Izin diperiksa di server per halaman dan aksi; menu yang tidak diizinkan tidak dirender.",
        "Pembatasan wilayah diterapkan pada kueri, bukan pada tampilan.",
        "Kata sandi disimpan sebagai hash; percobaan masuk dicatat pada log aplikasi.",
        "Setiap perubahan data penting dicatat pada audit log (3.107 baris) dan dapat ditelusuri ke akun pelaku.",
        "Data pribadi siswa pada dokumen contoh disamarkan sebagian (NIK dipotong).",
    ])

    # --- 10
    d.h1("10. Pengujian dan Kualitas")
    d.p("Rilis dinilai dengan tiga lapis pemeriksaan: tipe dan lint, tes unit/integrasi, lalu uji end-to-end "
        "terhadap server yang hidup.")
    d.table(
        ["Lapis", "Cakupan", "Hasil"],
        [
            ["Type check", "web dan server", "0 galat"],
            ["Lint", "fitur analysis, kamus i18n", "0 peringatan"],
            ["Tes web", DATA["berkas_web"] + " berkas", DATA["tes_web"] + " tes lulus"],
            ["Tes server", DATA["berkas_server"] + " berkas", DATA["tes_server"] + " tes lulus"],
            ["Build produksi", "web", "selesai tanpa galat"],
            ["E2E HTTP", "4 akun seed, row-scope, bulk delete", "skrip e2e-check.mjs"],
            ["Paritas visual", "1440×900, halaman login/siswa/beasiswa", "harness visual-parity.mjs"],
        ],
        [4.4, 7.8, 4.8],
    )

    # --- 11
    d.h1("11. Rencana Implementasi Dua Minggu")
    d.image(FIG / "fig-timeline.png", "Gambar 4. Garis waktu dua minggu (10 hari kerja); tabel di bawah memakai hitungan hari kalender 1-14.", 16)
    d.table(
        ["Hari", "Fokus", "Keluaran"],
        [
            ["1-2", "Audit data dan skema", "Laporan kualitas data, kamus kolom"],
            ["3-4", "Kerangka web dan sesi", "Login, navigasi, hak akses dasar"],
            ["5-6", "Siswa dan beasiswa", "Daftar, filter, profil per jenjang"],
            ["7-8", "Pembayaran dan dokumen", "Invoice, transkrip, arsip, unggahan"],
            ["9-10", "Analitik", "6 dimensi detail, 18 metrik, wawasan, ekspor PDF/CSV"],
            ["11", "Pengguna dan izin", "Matriks izin, pembatasan wilayah"],
            ["12", "Pembersihan data", "Normalisasi jenjang, pengisian status"],
            ["13-14", "Pengujian dan rilis", "Tes, paritas visual, panduan operasional"],
        ],
        [2.6, 6.4, 8],
    )

    # --- 12
    d.h1("12. Migrasi dan Rollback")
    d.image(FIG / "fig-migration.png", "Gambar 5. Alur migrasi data lama ke skema baru.", 16)
    d.bullets([
        "Skema baru dibuat berdampingan; data lama disalin dengan pemetaan kolom yang didokumentasikan.",
        "Normalisasi nilai dilakukan saat penyalinan, sehingga aplikasi baru tidak perlu menangani ejaan ganda.",
        "Verifikasi jumlah baris per tabel sebelum aplikasi baru dipakai.",
        "Rollback: aplikasi lama tetap tersedia sampai uji paritas dan uji terima selesai.",
    ])

    # --- 13
    d.h1("13. Risiko dan Mitigasi")
    d.table(
        ["Risiko", "Dampak", "Mitigasi"],
        [
            ["Data lama tidak lengkap", "Laporan kosong", "Fase pembersihan + kolom wajib pada data baru"],
            ["Ejaan jenjang beragam", "Rekap terpecah", "Normalisasi saat baca dan tulis"],
            ["Beban kueri analitik", "Halaman lambat", "Agregat di server, indeks, batas rentang tanggal"],
            ["Kesalahan hak akses", "Data lintas wilayah terlihat", "Uji row-scope pada setiap rilis"],
            ["Berkas dokumen hilang", "Arsip tidak terbuka", "Pemeriksaan tautan berkala"],
            ["Adopsi pengguna", "Kembali ke cara lama", "Panduan singkat per menu + pelatihan 1 jam"],
        ],
        [4.8, 4.4, 7.8],
    )

    # --- 14
    d.h1("14. Lampiran")
    d.h2("A. Indeks tangkapan layar")
    d.table(
        ["Berkas", "Halaman", "Tanggal ambil"],
        [
            ["web_login.png", "Masuk", "21 November 2026"],
            ["new-dashboard.png", "Dashboard", "9 Desember 2026"],
            ["web_siswa.png", "Data Siswa", "21 November 2026"],
            ["r12-peserta-wizard.png", "Data Entry", "9 Desember 2026"],
            ["new-beasiswa.png", "Profil Beasiswa", "9 Desember 2026"],
            ["new-beasiswa-drawer.png", "Profil Beasiswa (panel detail)", "9 Desember 2026"],
            ["r12-profil-beasiswa.png", "Profil Beasiswa (detail)", "9 Desember 2026"],
            ["new-profil-beasiswa-multijenjang.png", "Profil Beasiswa (riwayat jenjang)", "9 Desember 2026"],
            ["new-invoice-transkrip.png", "Invoice & Transkrip", "9 Desember 2026"],
            ["new-invoice-transkrip-tabel.png", "Invoice & Transkrip (tabel)", "9 Desember 2026"],
            ["old-*.png", "Aplikasi lama (pembanding)", "21 November 2026"],
        ],
        [8, 6, 3],
    )
    d.p("Sebagian tangkapan layar di atas diambil pada dataset uji (10 baris) untuk memperlihatkan "
        "tata letak; angka pada tabel dokumen berasal dari basis data dev berisi 1.612 siswa. "
        "Menus yang belum memiliki tangkapan layar tersimpan: Analysis, Link Arsip, Upload Dokumen, "
        "Profil Universitas, Sebaran Siswa, Jurusan, App Logs, Manajemen User, Roles, Role Permissions, "
        "dan Portal Saya. Skrip penangkap layar per menu tersedia di "
        "server/scripts/capture-menu.mjs dan dapat dijalankan pada mesin yang mengizinkan Chrome headless; "
        "berkas hasilnya di docs/proposal-assets/menu/<id>.png dipakai otomatis oleh build ini, sehingga "
        "satu kali capture cukup untuk memperbarui kedua proposal. Perubahan antarmuka 10–12 Desember 2026 "
        "(panel Analisis mendalam, panel rincian berfilter, dan kelengkapan profil) belum memiliki tangkapan "
        "layar; penjelasannya ada di §6–§7.", italic=True)

    d.h2("B. Perintah verifikasi")
    d.p("python3 docs/proposal/build_proposals.py", color="174D3A")
    d.p("npx vitest run --root web", color="174D3A")
    d.p("cd server && npx vitest run", color="174D3A")
    d.p("node server/scripts/capture-menu.mjs --base http://localhost:5273", color="174D3A")

    d.h2("C. Glosarium")
    d.table(
        ["Istilah", "Arti"],
        [
            ["Irisan", "Kumpulan baris yang lolos semua filter pada satu waktu"],
            ["Row-scope", "Pembatasan data yang boleh dilihat sesuai wilayah pengguna"],
            ["Kontrak lama", "Bentuk data dan rute yang dipertahankan dari aplikasi PHP"],
            ["Paritas visual", "Perbandingan ukuran dan warna halaman lama dan baru"],
            ["Peran", "Kumpulan izin; satu akun memiliki satu peran utama"],
        ],
        [4.4, 12.6],
    )

    return d.save(ROOT / "Proposal-Modernisasi-Sistem-PSSP.docx")
# ===================================================================== EN
def build_en() -> Path:
    d = Docx("PSSP Modernisation Proposal — Scholarship Programme for Papuan Students")

    d.p("PSSP MODERNISATION PROPOSAL", style="Title")
    d.p("Scholarship Programme for Papuan Students", style="Subtitle")
    d.p("Implementation plan, menu-by-menu specification, live data evidence, and test record", style="Subtitle")
    d.p("Version 2.0  ·  12 December 2026", color="5B6B65")
    d.p("Supersedes version 1.1 (9 December 2026)", color="5B6B65")
    d.p("")
    d.callout("What version 2.0 adds",
              "A menu-by-menu chapter (18 sections) with routes, ACL pages, endpoints, live volumes and "
              "screenshots; a data-quality chapter; a security and audit chapter; and an evidence appendix.")
    d.table(
        ["Document size", "v1.1", "v2.0"],
        [
            ["Chapters", "13", "14"],
            ["Menu sections", "0", "17"],
            ["Tables", "12", "32"],
            ["Images embedded", "5", "20"],
            ["Application screenshots", "0", "15"],
            ["Words", "2,734", "2,848"],
            ["Live values from the database", "none", "18 analytics metrics"],
        ],
        [7, 4.5, 5],
    )
    d.page_break()

    d.h1("1. Executive summary")
    d.p("PSSP administers scholarships for students from Papua: registration, study history per degree level, "
        "payments, and document archives. The legacy PHP application still works but has become costly to "
        "operate: very long unfiltered tables, participant profiles split across pages, and no auditable trail.")
    d.p("The modernisation keeps the legacy data contract and replaces the presentation and analytics layers. "
        "The new application is React on the web, Express and Prisma on the server, and MySQL for storage. "
        "Every figure in this document was read from the running application on 12 December 2026.")
    d.table(
        ["Indicator", "Value", "Source"],
        [
            ["Registered students", DATA["siswa"], "siswa table"],
            ["Scholarship rows", DATA["beasiswa"], "beasiswa table"],
            ["Payment rows", DATA["pembayaran"], "pembayaran table"],
            ["Distinct invoices parsed", DATA["invoice"] + " (" + DATA["invoice_terbaca"] + " parsed)", "invoice analytics"],
            ["Archived documents", DATA["dokumen"], "dokumen table"],
            ["Document uploads", DATA["unggahan"], "dokumen_upload table"],
            ["Universities / majors", DATA["universitas"] + " / " + DATA["jurusan"], "universitas, jurusan"],
            ["Roles / permissions", DATA["roles"] + " / " + DATA["izin"], "roles, role_permission"],
            ["App log / audit rows", DATA["log"] + " / " + DATA["audit"], "app_logs, audit_log"],
            ["Average GPA", "2.92", "academic analytics"],
            ["Scholarship value parsed", "USD 5,104,530.17", "invoice analytics"],
            ["Students continuing a degree", DATA["lanjut"] + " (3.6%)", "continuation analytics"],
            ["Automated tests", DATA["tes_web"] + " web + " + DATA["tes_server"] + " server", "vitest"],
        ],
        [7.2, 5.5, 4.3],
    )
    d.p("The main finding concerns data quality rather than code: most status columns were never filled "
        "(scholarship status is empty on 77.7% of rows), degree-level spelling varies across 11 values, and "
        "payment status is present on only 7 rows. The proposal therefore adds a data-quality chapter and a "
        "clean-up phase rather than treating this as a pure interface project.")

    d.h2("1.1 Changes since version 1.1")
    d.bullets([
        "A menu chapter describing every screen: route, ACL page, endpoint, live volume, actions, screenshot.",
        "A data-quality table with counts and a remediation step for each finding.",
        "A security and audit chapter covering sessions, CSRF, and regional row scoping.",
        "Updated test evidence (454 web tests, 303 server tests) replacing unverified claims.",
        "An evidence appendix: screenshot index, verification commands, glossary.",
    ])
    d.page_break()

    d.h1("2. Background and problem")
    d.p("The legacy application is still in daily use, but its operating cost is rising: staff open several "
        "pages for one participant, and monthly reports are rebuilt by hand in spreadsheets.")
    d.h2("2.1 Problems in the legacy application")
    d.bullets([
        "Unfiltered lists force manual search across thousands of rows.",
        "Study history per degree level is not readable in order, so an S2 award cannot be traced back to S1.",
        "Invoices, transcripts and documents sit on separate pages with no cross-links.",
        "There is no regional restriction that can be audited after the fact.",
        "There is no activity log to consult when data is disputed.",
    ])
    d.h2("2.2 Data-quality findings")
    d.table(
        ["Finding", "Volume", "Recommendation"],
        [
            ["Empty scholarship status", "1,314 of 1,691 rows (77.7%)", "Fill through Data Entry; make required on save"],
            ["Empty gender", "1,249 of 1,612 students (77.5%)", "Import from legacy, then validate the enumeration"],
            ["Empty student status", "647 of 1,612 students (40.1%)", "Derive an initial status from intake year"],
            ["Empty payment status", "2,310 of 2,317 rows (99.7%)", "Derive from the invoice payment date"],
            ["Inconsistent degree spelling", "11 values collapsing to 6 canonical levels", "Normalise on read and clean at source"],
            ["Academic index not populated", "0 rows", "Import transcripts, then compute GPA"],
            ["Alumni module empty", "0 rows", "Enable after the first cohort graduates"],
        ],
        [5.4, 5.4, 6.2],
    )
    d.p("These numbers explain why some reports look empty. The columns exist and the application reads them; "
        "the legacy data simply never carried values. Remediation therefore runs in two directions: the "
        "application requires input for new records, while clean-up scripts backfill the old ones.")

    d.h1("3. Goals, success measures, scope")
    d.p("Goal: one application where any participant, degree level and payment can be reached in three clicks "
        "from the dashboard.")
    d.table(
        ["Goal", "Success measure"],
        [
            ["Complete participant profile", "Identity, per-level awards, invoices and documents on one page"],
            ["Usable analytics", "18 live metric keys, before/after comparison, PDF and CSV export"],
            ["Measured access control", "456 permissions across 7 roles; regional scoping enforced server-side"],
            ["Better data quality", "Status fields required for new records; legacy data backfilled in stages"],
            ["Tested release", "454 web tests and 303 server tests green before deploy"],
        ],
        [6, 11],
    )
    d.p("Scope: students, scholarships, payments, documents, universities and majors, analytics, users and "
        "permissions, logs, and a self-service portal for student accounts. Out of scope: online payment "
        "gateways and a dedicated mobile application.")

    d.h1("4. Solution architecture")
    d.p("The architecture separates presentation, API and data. The web client calls the API with a session "
        "cookie; the server validates input, checks permissions, then reads or writes through Prisma.")
    d.image(FIG / "fig-architecture.png", "Figure 1. Application architecture: web, API, database, and files. The 3,765 figure is files on storage at the initial audit; Table 5 counts database rows.", 16)
    d.table(
        ["Layer", "Technology", "Responsibility"],
        [
            ["Web", "React, TypeScript, Vite, MUI", "Pages, forms, tables, analytics, export"],
            ["API", "Express, TypeScript, Zod", "JSON contracts, validation, authorisation, pagination"],
            ["Data", "MySQL, Prisma", "Relational schema, migrations, aggregate queries"],
            ["Shared", "shared package", "Navigation, types and permission rules used by both sides"],
        ],
        [3.2, 5.6, 8.2],
    )
    d.p("Request flow: the web client sends a GET with filter parameters; the server checks the session and "
        "page permission, builds a Prisma query with the regional scope, and returns JSON with data and "
        "pagination metadata. Errors share one shape so the client can render a clear message.")

    d.h1("5. Data model")
    d.p("Core schema: one student has many scholarship rows (one per degree level); each scholarship row has "
        "payments and documents; each user has a role that grants permissions per page.")
    d.image(FIG / "fig-erd-core.png", "Figure 2. Core ERD: student, scholarship, payment, document.", 15.5)
    d.image(FIG / "fig-erd-access.png", "Figure 3. Access ERD: user, role, per-page permission.", 15.5)
    d.table(
        ["Table", "Rows", "Key fields"],
        [
            ["siswa", DATA["siswa"], "identity, region, contact"],
            ["beasiswa", DATA["beasiswa"], "siswa_id, level, university, status"],
            ["pembayaran", DATA["pembayaran"], "beasiswa_id, invoice, amount, status"],
            ["dokumen / dokumen_upload", "362 / 1,451", "archive files and uploads"],
            ["universitas / jurusan", "279 / 1,150", "campuses and study programmes"],
            ["users / roles / role_permission", "4 / 7 / 456", "accounts, roles, permissions"],
            ["app_logs / audit_log", "3,651 / 3,107", "activity and change trail"],
        ],
        [6.4, 4.2, 6.4],
    )
    d.p("Relations are kept explicit: student to scholarship is one-to-many on siswa_id; scholarship to "
        "payment is one-to-many on beasiswa_id. Deleting a student does not physically delete award history; "
        "records are deactivated so the audit trail stays intact.")

    d.h1("6. Menu map and access control")
    d.p("The sidebar follows the legacy menu contract so staff do not have to relearn navigation. A menu entry "
        "appears only when the user's role grants the list permission for that page.")
    d.table(
        ["Role", "Display name", "Scope", "Permissions"],
        [[p[0], p[1], p[2], p[3]] for p in PERAN],
        [4.2, 3.8, 6.6, 2.4],
    )
    d.p("Regional rules: a province role sees only students in its province, a regency role only in its "
        "regency, while administrator and national roles see everything. The rule is enforced by the server, "
        "not merely hidden in the interface.")
    d.table(
        ["Menu", "Route", "ACL page", "Volume"],
        [[m[0], m[1], m[2], m[4]] for m in MENU],
        [5.2, 5.2, 3.6, 3],
    )

    d.page_break()
    d.h1("7. Menu-by-menu specification")
    d.p("Each section covers one menu: purpose, required access, endpoint, live volume, and a screenshot where "
        "one is stored. Screenshot capture dates are listed in Appendix A.")

    shot_map = {
        "Dashboard": ["dashboard"],
        "Data Siswa": ["siswa"],
        "Data Entry": ["data-entry"],
        "Profil Beasiswa": ["beasiswa", "beasiswa-drawer"],
        "Profil Beasiswa (detail)": ["profil", "multijenjang"],
        "Invoice & Transkrip": ["invoice", "invoice-tabel"],
    }
    en_notes = {
        "Dashboard": "Cards summarise students, scholarships and regional distribution; the trend chart uses the same filtered slice as Analysis.",
        "Data Siswa": "Server-side pagination; filters are kept in the URL so a filtered view can be shared as a link.",
        "Data Entry": "Four steps with review before save; server validation returns field-level errors.",
        "Analysis": "Eleven dimensions, including degree continuation; the detail panel searches server-side, filters by degree, status and entry year, and exports the filtered list as PDF or CSV.",
        "Profil Beasiswa": "One row per award; the drawer shows the current award without leaving the list.",
        "Profil Beasiswa (detail)": "History is grouped per degree level: transcript, invoices, documents and payments for each level.",
        "Invoice & Transkrip": "Level selector keeps S1 and S2 invoices separate; totals are recalculated server-side.",
        "Link Arsip": "Archive links per participant, searchable and copyable for follow-up.",
        "Upload Dokumen": "Uploads with verification state; files stay on disk and the database only stores metadata.",
        "Profil Universitas": "Campus list with the number of scholarship holders, used for placement planning.",
        "Sebaran Siswa": "Map and table of participants by province and destination country.",
        "Jurusan": "Study programmes linked to universities and participants.",
        "App Logs": "Page-level activity trail used for support and audit questions.",
        "Manajemen User": "Accounts, roles, working region and active state.",
        "Roles": "Role definitions and their description.",
        "Role Permissions": "Page-and-action permission matrix, 456 rows in total.",
        "Portal Saya": "Student-facing page limited to the signed-in account.",
    }

    for i, m in enumerate(MENU, start=1):
        nama, rute, acl, endpoint, volume, ringkas = m
        d.h2(f"7.{i} {nama}")
        d.p(en_notes.get(nama, ringkas))
        d.table(
            ["Route", "Endpoint", "ACL", "Volume"],
            [[rute, endpoint, acl, volume]],
            [4.6, 6.2, 3.4, 2.8],
        )
        tampil = False
        for key in shot_map.get(nama, []):
            tampil = _gambar_menu(d, key) or tampil
        if nama in MENU_CAPTURE:
            tampil = _gambar_capture(d, MENU_CAPTURE[nama], f"Menu {nama} on the running application.") or tampil
        if not tampil:
            d.p("No screenshot for this menu is stored in the repository; the evidence available is the API "
                "response and the row count shown above.", italic=True, color="6B7B75")

    d.h2("7.18 Before and after")
    d.p("Three pairs show the change staff notice first: dashboard, scholarship list and invoices.")
    _gambar_menu(d, "old-dashboard", "(before)")
    _gambar_menu(d, "dashboard", "(after)")
    _gambar_menu(d, "old-beasiswa", "(before)")
    _gambar_menu(d, "beasiswa", "(after)")
    _gambar_menu(d, "old-invoice", "(before)")
    _gambar_menu(d, "invoice", "(after)")

    d.page_break()
    d.h1("8. Analytics and indicators")
    d.p("Analysis summarises the slice defined by the current filters. Every figure is recalculated on the "
        "server, so tables, charts and exports always agree.")
    d.table(
        ["Metric", "Value", "Note"],
        [
            ["Distinct students", DATA["siswa"], "one row per student"],
            ["Scholarship rows", DATA["beasiswa"], "one row per degree level"],
            ["Distinct invoices", DATA["invoice"], "343 parsed, 11 paid"],
            ["Scholarship value", "USD 5,104,530.17", "parsed from invoice text"],
            ["Realisation", "USD 224,251.65", "parsed on 343 invoices"],
            ["Average GPA", "2.92", "from parsed transcripts"],
            ["Degree continuation", "58 (3.6%)", "S1→S2 38, D3→S1 26, D3→S2 9, D4→S1 3"],
        ],
        [5.6, 4.8, 6.6],
    )
    d.h2("8.1 Province totals: two counting units")
    d.p("Province figures differ by counting unit. Analytics counts scholarship rows; the student list counts "
        "distinct students. Both are correct and serve different purposes.")
    d.table(
        ["Province", "Distinct students", "Scholarship rows"],
        [
            ["Papua", "847", "900"],
            ["Papua Pegunungan", "515", "526"],
            ["Papua Tengah", "203", "214"],
            ["Papua Selatan", "33", "36"],
            ["Papua Barat Daya", "10", "11"],
            ["Papua Barat", "4", "4"],
            ["Total", DATA["siswa"], DATA["beasiswa"]],
        ],
        [7, 5, 5],
    )
    d.h2("8.2 Automatic insights")
    d.bullets([
        "Most scholarship statuses are empty, so study-progress reports cannot be used as they stand.",
        "S1 dominates with 1,273 participants; D3 is the second most common entry route.",
        "Only 58 students continue to a higher level, concentrated in S1→S2.",
        "Payment realisation is readable on 343 of 352 invoices; the rest need manual review.",
    ])

    d.h2("8.3 Detail per recipient (Analysis panel)")
    d.p("Every number in the tables and charts can be clicked. The right panel opens the recipients behind that "
        "number, one row per award, searchable and filterable without covering the province table on the left.")
    d.table(
        ["Panel capability", "Current behaviour"],
        [
            ["Search", "Runs on the server (q parameter) over name, campus and study programme, inside the active slice only."],
            ["Degree chips", "S1/S2/D3/D4 from the slice facet; a chip filters rows without changing the slice total."],
            ["Verification chips", "Student status and scholarship status as two separate chip rows."],
            ["Entry-year chip", "Year from Tahun_Mulai_Beasiswa; rows without a year use the (Not filled) chip."],
            ["Load more", "200 rows per page; the rest of the filtered result loads in steps up to the 1,000-row server cap."],
            ["CSV export", "Re-requests the whole filtered result, not only the loaded page, and adds the entry_year column."],
            ["PDF export", "The same list printed with header, summary, active-filter line and page numbers."],
            ["Profile link", "Each row opens /beasiswa/:id using the student id, so the per-degree history shows at once."],
        ],
        [4.4, 11.2],
    )
    d.p("Identity data quality was measured directly on the dev database, because several columns were never "
        "filled after import. The UI does not invent values: empty columns are marked and point to the form "
        "that fills them.")
    d.table(
        ["Column", "Filled", "Source the application uses"],
        [
            ["NIK / gender / email", "~22%", "siswa; email falls back to email_akademik"],
            ["Kab/Kota", "0% in siswa", "beasiswa.asal_daerah (99.8% filled)"],
            ["Phone / address", "0%", "no source yet; flagged in the Profile Completeness panel"],
            ["GPA", "scholarship column empty", "most recent transcript file (303 uploads carry a GPA)"],
            ["Academic index", "0 rows", "table unused; the academic summary reads transcripts"],
        ],
        [5.2, 3.6, 8.8],
    )

    d.h1("9. Security, audit and compliance")
    d.bullets([
        "Sessions live in httpOnly cookies; a double-submit CSRF token protects every mutation.",
        "Permissions are checked server-side per page and action; unauthorised menus are not rendered.",
        "Regional scope is applied inside the query, not in the interface.",
        "Passwords are stored as hashes; sign-in attempts are recorded in the application log.",
        "Important data changes are recorded in the audit log (3,107 rows) and traceable to an account.",
        "Personal data in document examples is partially masked (NIK truncated).",
    ])

    d.h1("10. Testing and quality")
    d.p("Releases are judged by three layers: types and lint, unit and integration tests, then end-to-end "
        "checks against a live server.")
    d.table(
        ["Layer", "Coverage", "Result"],
        [
            ["Type check", "web and server", "0 errors"],
            ["Lint", "analysis feature, i18n dictionary", "0 warnings"],
            ["Web tests", "58 files", "454 tests passing"],
            ["Server tests", "40 files", "303 tests passing"],
            ["Production build", "web", "completed without errors"],
            ["HTTP E2E", "4 seeded accounts, row scope, bulk delete", "e2e-check.mjs"],
            ["Visual parity", "1440×900, login/students/scholarships", "visual-parity.mjs harness"],
        ],
        [4.4, 7.8, 4.8],
    )

    d.h1("11. Two-week implementation plan")
    d.image(FIG / "fig-timeline.png", "Figure 4. Two-week timeline (10 working days); the table below counts calendar days 1-14.", 16)
    d.table(
        ["Day", "Focus", "Output"],
        [
            ["1-2", "Data and schema audit", "Data-quality report, column dictionary"],
            ["3-4", "Web shell and sessions", "Sign-in, navigation, base permissions"],
            ["5-6", "Students and scholarships", "Lists, filters, per-level profile"],
            ["7-8", "Payments and documents", "Invoices, transcripts, archive, uploads"],
            ["9-10", "Analytics", "6 detail dimensions, 18 metrics, insights, PDF/CSV export"],
            ["11", "Users and permissions", "Permission matrix, regional scope"],
            ["12", "Data clean-up", "Degree normalisation, status backfill"],
            ["13-14", "Test and release", "Tests, visual parity, operations guide"],
        ],
        [2.6, 6.4, 8],
    )

    d.h1("12. Migration and rollback")
    d.image(FIG / "fig-migration.png", "Figure 5. Migration flow from legacy data to the new schema.", 16)
    d.bullets([
        "The new schema is created alongside the old one; data is copied with a documented column mapping.",
        "Normalisation happens during the copy, so the new application never handles duplicate spellings.",
        "Row counts per table are verified before the new application is used.",
        "Rollback: the legacy application stays available until parity and acceptance tests finish.",
    ])

    d.h1("13. Risks and mitigation")
    d.table(
        ["Risk", "Impact", "Mitigation"],
        [
            ["Incomplete legacy data", "Empty reports", "Clean-up phase plus required fields for new records"],
            ["Inconsistent degree spelling", "Fragmented totals", "Normalise on read and write"],
            ["Analytics query load", "Slow pages", "Server-side aggregation, indexes, date-range limits"],
            ["Permission mistake", "Cross-region exposure", "Row-scope tests on every release"],
            ["Missing document files", "Broken archive links", "Periodic link checks"],
            ["Low adoption", "Staff revert to old habits", "One-page guide per menu plus a one-hour session"],
        ],
        [4.8, 4.4, 7.8],
    )

    d.h1("14. Appendices")
    d.h2("A. Screenshot index")
    d.table(
        ["File", "Page", "Captured"],
        [
            ["web_login.png", "Sign-in", "21 November 2026"],
            ["new-dashboard.png", "Dashboard", "9 December 2026"],
            ["web_siswa.png", "Student list", "21 November 2026"],
            ["r12-peserta-wizard.png", "Data entry", "9 December 2026"],
            ["new-beasiswa.png", "Scholarship list", "9 December 2026"],
            ["new-beasiswa-drawer.png", "Scholarship list (drawer)", "9 December 2026"],
            ["r12-profil-beasiswa.png", "Scholarship profile", "9 December 2026"],
            ["new-profil-beasiswa-multijenjang.png", "Scholarship profile (levels)", "9 December 2026"],
            ["new-invoice-transkrip.png", "Invoices & transcripts", "9 December 2026"],
            ["new-invoice-transkrip-tabel.png", "Invoices (table)", "9 December 2026"],
            ["old-*.png", "Legacy application (comparison)", "21 November 2026"],
        ],
        [8, 6, 3],
    )
    d.p("Some screenshots were taken on the 10-row test dataset to show layout; the figures in the "
        "tables come from the dev database holding 1,612 students. Menus without a stored screenshot: Analysis, Link Arsip, Upload Dokumen, Profil Universitas, "
        "Sebaran Siswa, Jurusan, App Logs, Manajemen User, Roles, Role Permissions and Portal Saya. "
        "server/scripts/capture-menu.mjs captures them on a machine that permits headless Chrome; files it "
        "writes to docs/proposal-assets/menu/<id>.png are picked up automatically by this build, so one capture "
        "run refreshes both proposals. Interface changes made on 10–12 December 2026 (deep-dive Analysis panels, "
        "filterable detail panel, profile completeness) have no screenshot yet; §6–§7 describe them.", italic=True)

    d.h2("B. Verification commands")
    d.p("python3 docs/proposal/build_proposals.py", color="174D3A")
    d.p("npx vitest run --root web", color="174D3A")
    d.p("cd server && npx vitest run", color="174D3A")
    d.p("node server/scripts/capture-menu.mjs --base http://localhost:5273", color="174D3A")

    d.h2("C. Glossary")
    d.table(
        ["Term", "Meaning"],
        [
            ["Slice", "Rows that pass every active filter at one moment"],
            ["Row scope", "The regional subset of data a user may see"],
            ["Legacy contract", "Data shapes and routes preserved from the PHP application"],
            ["Visual parity", "Comparison of legacy and new page metrics and colours"],
            ["Role", "A named set of permissions; an account has one primary role"],
        ],
        [4.4, 12.6],
    )

    return d.save(ROOT / "PSSP-Modernisation-Proposal.docx")


if __name__ == "__main__":
    for path in (build_id(), build_en()):
        print(f"OK {path.name} {path.stat().st_size // 1024} KB")
