# Portal dan Forum Siswa Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax.

**Goal:** Login siswa, pengisian profil kosong, dan satu forum lintas provinsi dengan moderasi.

**Architecture:** Pakai sesi Express dan portal yang ada. Validasi dan otorisasi di server; React menampilkan hak akses dan status dari API. PostgreSQL menyimpan profil dan posting; perubahan beserta audit berjalan dalam transaksi.

**Tech Stack:** Express, Prisma/PostgreSQL, React, MUI, Vitest/Supertest.

**Spec:** `docs/superpowers/specs/2026-12-19-portal-forum-siswa-design.md`

## Global Constraints

- Tidak mengubah login petugas, data akun lama, atau database produksi untuk pengujian.
- `password123` hanya untuk fixture demo lokal yang eksplisit; akun nyata tetap pakai aktivasi sekali pakai.
- Mutasi dilindungi sesi, role, CSRF, dan audit. Tidak menambah dependensi. Tidak commit tanpa permintaan pengguna.

## Review Focus

- Login siswa tidak boleh menerima nama yang kebetulan berbentuk email atau akun petugas.
- Profil tidak boleh mengambil alih tautan `user_id` milik akun lain.
- Simpan serentak tidak boleh menimpa kolom yang baru diisi atau menulis sebagian payload konflik.
- Topik tersembunyi tidak boleh menerima balasan baru; moderasi dan balasan serentak diuji.
- Nama tampilan dari fixture lama kadang berupa email; jangan tampilkan email sebagai nama forum.

### Task 1: Login siswa

**Files:** Ubah `server/src/routes/auth.routes.ts`, `server/src/controllers/auth.controller.ts`, `server/src/services/auth.service.ts`, `web/src/auth/AuthContext.tsx`, `web/src/App.tsx`; buat `web/src/features/auth/LoginSiswaPage.tsx` dan `server/scripts/seed-student-demo.mjs`.

- [ ] Tambah tes di `server/tests/integration/auth.test.ts`: `POST /api/auth/login/siswa` dengan email siswa valid menghasilkan 200 dan sesi; nama yang menyerupai email tanpa email yang cocok dan akun petugas menghasilkan 401 tanpa sesi baru. Jalur `/api/auth/login` tetap menerima petugas. Tambah tes bahwa seed demo menolak target selain DB lokal berakhiran `_test` atau `_demo` dan tidak mengubah akun yang sudah ada.
- [ ] Jalankan `npm run test -w server -- tests/integration/auth.test.ts`; pastikan kasus baru gagal sebelum implementasi.
- [ ] Tambah mode email-siswa pada layanan login, gunakan limiter dan pembentukan sesi yang sudah ada. Perluas `AuthContext.login` dengan opsi mode siswa. Form baru memakai label Email dan Kata Sandi, menampilkan kegagalan login, dan membuka `/portal` saat sukses. Seed demo opt-in dengan identitas fiktif `.test`; tolak lingkungan produksi dan konflik identitas.
- [ ] Ulangi tes auth dan tes UI `LoginSiswaPage.test.tsx`: submit memakai mode siswa, galat tampil, sukses menuju portal.

### Task 2: Profil hanya kolom kosong

**Files:** Ubah `server/src/{routes/portal.routes.ts,controllers/portal.controller.ts,services/portal.schema.ts,services/portal.service.ts}`, `web/src/features/portal/{ProfilSiswaPage.tsx,api.ts}`; buat `server/tests/integration/portal-profil.test.ts` dan `web/src/features/portal/ProfilSiswaPage.test.tsx`.

- [ ] Tes PATCH `/api/portal/profil`: siswa mengisi `alamat` kosong (200); payload menggabungkan telepon kosong dengan alamat terkunci (422, telepon tetap kosong); teks spasi saja, `null`, dan ID asing ditolak; CSRF hilang (403); dua PATCH ke kolom sama hanya satu berhasil; siswa lain tidak berubah. Tes pula email yang cocok dengan profil tertaut ke akun lain tidak mengubah tautan itu.
- [ ] Jalankan `npm run test -w server -- tests/integration/portal-profil.test.ts`; pastikan kasus baru gagal.
- [ ] Skema ketat hanya menerima enam kolom dengan nilai nonkosong. Gunakan `user_id` untuk pembaruan, dan amankan fallback legacy agar hanya dapat menautkan baris tanpa pemilik secara atomik bila cocok tunggal. PATCH memperbarui dengan kondisi nilai awal untuk semua kolom kiriman; nol baris berarti konflik (422). Simpan audit dalam transaksi yang sama. `bolehDiubah` hanya memuat kolom yang masih kosong. UI hanya mengirim kolom tersebut dan menampilkan sisanya baca-saja; muat ulang hak edit setelah konflik.
- [ ] Ulangi tes server dan UI. Tes UI memastikan payload tidak menyertakan kolom terisi dan kolom baru terkunci setelah sukses.

### Task 3: Forum lintas provinsi

**Files:** Ubah `server/prisma/schema.prisma`, `server/src/routes/index.ts`, `server/tests/helpers/db.ts`, `server/package.json`, `web/src/{App.tsx,layouts/AppShell.tsx,lib/rute.ts}`; buat `server/scripts/ensure-forum.mjs`, `server/src/{routes/forum.routes.ts,controllers/forum.controller.ts,services/forum.service.ts}`, `web/src/features/forum/{ForumPage.tsx,api.ts}` dan tes integrasi/UI.

- [ ] Tambah tes dua siswa lintas provinsi bisa melihat dan membalas topik sama; 401 tanpa sesi; role lain 403; admin boleh baca/hapus tetapi tidak membuat topik/balasan; siswa tidak boleh moderasi; mutasi tanpa CSRF ditolak. Uji posting tersembunyi, balasan ke balasan, moderasi serentak, paginasi, dan nama penulis berisi email. Jalankan tes integrasi dan pastikan gagal sebelum implementasi.
- [ ] Buat model `ForumPosting`: `id`, `parent_id` opsional, `user_id`, `judul` opsional, `isi`, `created_at`, `deleted_at`. FK ke posting induk dan `users`. Tambah indeks untuk daftar topik/balasan, DDL idempoten dengan dry-run, dan bersihkan tabel forum sebelum pengguna di helper reset. Regenerasi Prisma dan siapkan hanya DB uji dengan `npm run db:test:setup -w server`.
- [ ] API `/api/forum/topik`: GET daftar dengan cursor ID (20 topik); POST `{ judul, isi }`; GET `/:id` detail dengan cursor balasan (30 balasan); POST `/:id/balasan` `{ isi }`; DELETE `/posting/:id` untuk moderasi. ID string desimal, judul 1–160, isi 1–4000 karakter setelah trim. DTO hanya ID posting, judul, isi, nama tampilan (fallback `Siswa` bila sama dengan email atau mengandung alamat email), dan waktu. Kunci baris topik saat membuat balasan atau menyembunyikan topik agar operasi konsisten. Audit mutasi dalam transaksi.
- [ ] Hubungkan `/portal/forum` untuk siswa/admin melalui navigasi. UI memakai teks biasa, halaman daftar dan detail, formulir sesuai role, konfirmasi sembunyikan untuk admin, dan perpindahan halaman. Tes UI membedakan tombol siswa dan admin serta menampilkan status kosong/galat.
- [ ] Ulangi tes forum, lalu jalankan `npm run lint`, `npm run test`, `npm run build`. Uji alur browser lokal memakai DB uji/demo; jangan seed atau migrasikan DB aplikasi. Laporkan hasil nyata dan kendala.
