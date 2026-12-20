# Portal dan Forum Siswa PSSP

## Cakupan

- `/login/siswa`: login email untuk role `siswa`; pakai autentikasi, sesi, dan limiter yang sudah ada. Cek role di server sebelum membuat sesi. `/login` dan alur petugas tidak berubah. Setelah sukses, buka `/portal`.
- `/portal/profil`: hanya telepon, alamat, provinsi, kabupaten/kota, jenis kelamin, dan tanggal lahir yang kosong dapat diisi. Kosong berarti `NULL` atau teks tanpa isi setelah trim. Kolom terisi tampil baca-saja. PATCH hanya menerima nilai nonkosong untuk daftar kolom ini dan menolak seluruh request jika kolom terkunci. Gunakan `Siswa.user_id` sebagai identitas pemilik; cegah penimpaan lewat pembaruan bersyarat atomik. Audit pembaruan dalam transaksi yang sama. Koreksi nilai tersimpan tetap lewat administrator.
- `/portal/forum`: satu ruang lintas provinsi. Siswa membaca, membuat topik, dan membalas satu tingkat. Administrator membaca dan menyembunyikan topik/balasan lewat soft delete dengan audit, tanpa hak menulis posting. Role lain ditolak. Topik tersembunyi beserta balasannya tidak dapat dibaca atau dibalas. Forum tanpa lampiran, pesan pribadi, dan notifikasi di versi awal.
- Kata sandi `password123` hanya untuk akun demo lokal yang eksplisit. Akun sungguhan tetap memakai tautan aktivasi sekali pakai. Tidak mengubah kata sandi akun lama.

## Pendekatan dan penyimpanan

- Pertahankan halaman login petugas tanpa tab tambahan. Halaman siswa menggunakan layanan login yang sama, dengan pembatasan role di server.
- Perluas API profil yang sudah ada, bukan membuka endpoint administrasi siswa untuk siswa. UI mengikuti daftar kolom kosong yang dikirim server, bukan memutuskan hak tulis sendiri.
- Pilih satu tabel PostgreSQL `forum_posting` dengan FK opsional `parent_id` ke topik dan FK penulis ke `users.id`. Simpan judul untuk topik, isi teks, waktu, dan waktu sembunyi. Cek satu tingkat di service. Dua tabel terpisah lebih eksplisit tetapi menambah jalur baca/tulis; file JSON tidak cocok untuk akses serentak dan audit. Batasi ukuran teks dan gunakan paginasi. Identitas forum hanya memuat nama tampilan, bukan NIK, email, atau data profil pribadi. Lindungi mutasi dengan sesi, CSRF, dan kontrol role di server.

## Kriteria penerimaan

- Login siswa berhasil dengan akun demo lokal; akun petugas ditolak pada jalur siswa dan tetap bisa masuk lewat jalur umum.
- Siswa A hanya dapat mengisi kolom kosong miliknya. Nilai terisi, isian kosong, dan percobaan menimpa nilai akibat dua simpan bersamaan ditolak. Tidak ada perubahan parsial bila request konflik.
- Dua siswa berbeda provinsi melihat topik yang sama dan bisa membalas. Administrator bisa menyembunyikan konten tetapi tidak bisa membuat topik atau membalas. Pengunjung tanpa sesi dan role lain ditolak. API forum tidak memuat data pribadi dari profil dan konten yang disembunyikan tidak muncul lagi.
- Verifikasi dengan tes integrasi di PostgreSQL uji, tes UI, lint, dan build. Tidak menjalankan migrasi atau seed terhadap basis data produksi saat verifikasi.
