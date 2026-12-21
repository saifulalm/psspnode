# Rencana kerja: login, akses per siswa, profil, dan forum

1. Cocokkan tabel dan relasi `siswa`, `users`, `beasiswa`, `pembayaran`, dokumen, dan forum dengan katalog PostgreSQL melalui transaksi baca-saja. Pastikan database uji terpisah sebelum menjalankan pengujian mutasi.
2. Gunakan tampilan login petugas untuk jalur siswa tanpa mengubah perilaku `/login`. Uji email siswa non-PSSP dan penolakan akun petugas di jalur siswa.
3. Tambahkan pengaturan akses per `siswa_id`, bukan per role. Tampilkan indikator kelengkapan profil yang sudah ada di panel administrator. Centang tersimpan mengalahkan default. Jangan gunakan izin sebagai pengganti pembatasan kepemilikan data. Terapkan pemeriksaan pada API modul dan payload ringkasan portal, lalu pakai hasilnya untuk menu dan kartu. Uji dua siswa dengan centang berbeda, penolakan API ketika dimatikan, perubahan hanya oleh administrator, dan audit.
4. Uji pengisian profil dengan muat ulang; pastikan siswa hanya dapat mengisi kolom kosong miliknya dan penolakan penimpaan tetap berlaku.
5. Lanjutkan perubahan forum yang sudah ada tanpa menimpa pekerjaan lokal. Tambah pencarian topik serta pengaturan judul, deskripsi, kategori, dan moderasi. Uji pengaturan dari admin, tampilan siswa, dan penolakan mutasi oleh siswa.
6. Jalankan lint, tes dan build, lalu cek login, perbedaan menu, simpan profil dan forum lewat browser dengan fixture uji. Jangan ubah kredensial lama atau migrasikan database produksi selama verifikasi.
