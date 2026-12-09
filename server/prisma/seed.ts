import bcrypt from 'bcryptjs';
import { prisma } from '../src/lib/prisma';

/**
 * Seed data PSSP.
 *
 * Tujuan: mengisi database `pssp_v2` dengan data contoh yang cukup untuk
 * memverifikasi UI, row-level scoping, dan seluruh endpoint API R1.
 *
 * Sifat: **idempotent** — menjalankan seed berkali-kali menghasilkan jumlah
 * baris yang sama. Implementasi memakai `upsert` (bukan truncate) supaya
 * data yang sudah ada tidak hilang.
 */

/** Password seed — nilai yang diketahui (reset dari hash lama). */
export const SEED_PASSWORDS = {
  administrator: 'Admin123!',
  siswa: 'Siswa123!',
  provinsi: 'Provinsi123!',
  kabkota: 'Kabkota123!',
} as const;

/** Daftar role sesuai `libs/ACL.php` (7 role). */
const ROLES = [
  { role_name: 'administrator', display_name: 'Administrator', description: 'Akses penuh seluruh modul' },
  { role_name: 'provinsi', display_name: 'Provinsi', description: 'Akses terbatas pada wilayah provinsi' },
  { role_name: 'kabkota', display_name: 'Kabupaten/Kota', description: 'Akses terbatas pada wilayah kabupaten/kota' },
  { role_name: 'kemendagri', display_name: 'Kemenkumham', description: 'Akses nasional (semua provinsi)' },
  { role_name: 'kemenlu', display_name: 'Kemenlu', description: 'Akses diplomatik' },
  { role_name: 'gubernur', display_name: 'Gubernur', description: 'Akses utama wilayah provinsi' },
  { role_name: 'siswa', display_name: 'Siswa', description: 'Akses data pribadi' },
] as const;

/** Daftar provinsi seed (kode, nama). */
const PROVINSI = [
  { kode: 1, nama: 'Papua' },
  { kode: 2, nama: 'Jawa Barat' },
  { kode: 3, nama: 'Maluku' },
] as const;

/** Daftar kabupaten/kota seed (kode, nama, kode provinsi). */
const KABKOTA = [
  { kode: '9101', nama: 'Jayapura', kode_provinsi: 1 },
  { kode: '3201', nama: 'Bandung', kode_provinsi: 2 },
  { kode: '9701', nama: 'Ambon', kode_provinsi: 3 },
] as const;

/** Semester & tahun akademik seed. */
const SEMESTER = ['Ganjil', 'Genap'] as const;
const TAHUN_AKADEMIK = ['2024/2025', '2025/2026'] as const;

/** Sumber data siswa seed — 10 siswa tersebar di 3 provinsi & 3 kabkota. */
const SISWA_SEED = [
  { nama: 'Andi Prasetyo', nik: '3171010101900001', jkelamin: 'Pria' as const, provinsi: 'Papua', kabkota: 'Jayapura', email: 'andi.prasetyo@pssp.ac.id' },
  { nama: 'Budi Santoso', nik: '3171010202900002', jkelamin: 'Pria' as const, provinsi: 'Papua', kabkota: 'Jayapura', email: 'budi.santoso@pssp.ac.id' },
  { nama: 'Citra Dewi', nik: '3273010303900003', jkelamin: 'Wanita' as const, provinsi: 'Jawa Barat', kabkota: 'Bandung', email: 'citra.dewi@pssp.ac.id' },
  { nama: 'Dimas Anggara', nik: '3273010404900004', jkelamin: 'Pria' as const, provinsi: 'Jawa Barat', kabkota: 'Bandung', email: 'dimas.anggara@pssp.ac.id' },
  { nama: 'Eka Putri', nik: '3273010505900005', jkelamin: 'Wanita' as const, provinsi: 'Jawa Barat', kabkota: 'Bandung', email: 'eka.putri@pssp.ac.id' },
  { nama: 'Fajar Nugroho', nik: '9701010606900006', jkelamin: 'Pria' as const, provinsi: 'Maluku', kabkota: 'Ambon', email: 'fajar.nugroho@pssp.ac.id' },
  { nama: 'Gita Lestari', nik: '9701010707900007', jkelamin: 'Wanita' as const, provinsi: 'Maluku', kabkota: 'Ambon', email: 'gita.lestari@pssp.ac.id' },
  { nama: 'Hendra Wijaya', nik: '9701010808900008', jkelamin: 'Pria' as const, provinsi: 'Maluku', kabkota: 'Ambon', email: 'hendra.wijaya@pssp.ac.id' },
  { nama: 'Indah Permata', nik: '3171010909900009', jkelamin: 'Wanita' as const, provinsi: 'Papua', kabkota: 'Jayapura', email: 'indah.permata@pssp.ac.id' },
  { nama: 'Joko Susilo', nik: '3171011010000010', jkelamin: 'Pria' as const, provinsi: 'Papua', kabkota: 'Jayapura', email: 'joko.susilo@pssp.ac.id' },
];

/** Universitas seed. */
const UNIVERSITAS = [
  { nama: 'Universitas Cenderawasih', negara: 'Indonesia', status: 'Aktif' },
  { nama: 'Universitas Padjadjaran', negara: 'Indonesia', status: 'Aktif' },
  { nama: 'Universitas Pattimura', negara: 'Indonesia', status: 'Aktif' },
];

/** Jurusan seed (dihubungkan ke universitas lewat urutan). */
const JURUSAN = [
  { jurusan: 'Teknik Informatika', universitas: 'Universitas Cenderawasih' },
  { jurusan: 'Manajemen', universitas: 'Universitas Padjadjaran' },
  { spécialité: undefined, jurusan: 'Ilmu Ekonomi', universitas: 'Universitas Pattimura' },
];

/**
 * Daftar aksi yang dipakai tabel `role_permissions`.
 *
 * Tabel ini **tidak** dipakai untuk gating (paritas legacy — sumber kebenaran
 * RBAC adalah matriks hardcoded di `@pssp/shared`), tapi tetap diisi supaya
 * layar manajemen role permission punya isi.
 */
const ROLE_PERMISSION_ACTIONS = [
  'list',
  'view',
  'add',
  'edit',
  'delete',
  'printpreview',
] as const;

/**
 * Halaman yang boleh diakses tiap role pada tabel `role_permissions`.
 * Mengikuti matriks ACL legacy (`docs/legacy-acl-matrix.json`).
 */
const ROLE_PERMISSION_PAGES: Record<string, string[]> = {
  administrator: [
    'siswa',
    'beasiswa',
    'dokumen',
    'dokumen_upload',
    'dokumen_tipe',
    'universitas',
    'jurusan',
    'pembayaran',
    'indeks_akademik',
    'alumni',
    'users',
    'roles',
    'role_permissions',
    'audit_log',
    'm_provinsi',
    'm_kabkota',
    'm_kecamatan',
    'm_kelurahan',
    'm_country',
    'm_stateprovince',
    'm_semester',
    'm_tahun_akademik',
    'categories',
    'authors',
    'news',
  ],
  provinsi: ['siswa', 'beasiswa', 'dokumen', 'dokumen_upload', 'universitas', 'pembayaran', 'users', 'audit_log'],
  kabkota: ['siswa', 'beasiswa', 'dokumen', 'dokumen_upload', 'universitas', 'pembayaran', 'users'],
  kemendagri: ['siswa', 'beasiswa', 'dokumen', 'universitas', 'pembayaran', 'audit_log', 'users', 'indeks_akademik', 'alumni', 'role_permissions'],
  kemenlu: ['siswa', 'beasiswa', 'dokumen', 'universitas', 'pembayaran', 'users', 'audit_log', 'alumni'],
  gubernur: ['siswa', 'beasiswa', 'dokumen', 'universitas', 'pembayaran', 'users', 'audit_log', 'alumni'],
  siswa: ['siswa', 'beasiswa', 'dokumen', 'dokumen_upload', 'pembayaran', 'indeks_akademik', 'users', 'audit_log', 'alumni', 'universitas'],
};

/** Daftarkan email unik per tabel `users`. */
const USERS_SEED = [
  {
    email: 'admin@pssp.ac.id',
    name: 'Administrator PSSP',
    roles: 'administrator',
    password: SEED_PASSWORDS.administrator,
    provinsi: null,
    kabkota: null,
  },
  {
    email: 'siswa@pssp.ac.id',
    name: 'Siswa Demo',
    roles: 'siswa',
    password: SEED_PASSWORDS.siswa,
    provinsi: 'Papua',
    kabkota: 'Jayapura',
  },
  {
    email: 'provinsi@pssp.ac.id',
    name: 'Operator Provinsi Papua',
    roles: 'provinsi',
    password: SEED_PASSWORDS.provinsi,
    provinsi: 'Papua',
    kabkota: 'Jayapura',
  },
  {
    email: 'kabkota@pssp.ac.id',
    name: 'Operator Kabupaten Jayapura',
    roles: 'kabkota',
    password: SEED_PASSWORDS.kabkota,
    provinsi: 'Papua',
    kabkota: 'Jayapura',
  },
] as const;

/** Status siswa untuk baris beasiswa seed (diversifikasi). */
const STATUS_SISWA = ['Aktif', 'Aktif', 'Wisuda', 'Aktif', 'Tidak Aktif'] as const;

/**
 * Jalankan seed.
 *
 * Fungsi ini aman dipanggil berkali-kali: seluruh operasi memakai `upsert`.
 */
export async function seedDatabase(): Promise<void> {
  // 1. Kamus wilayah & akademis.
  for (const item of PROVINSI) {
    await prisma.mProvinsi.upsert({
      where: { kode: item.kode },
      update: { nama: item.nama },
      create: { kode: item.kode, nama: item.nama },
    });
  }

  for (const item of KABKOTA) {
    await prisma.mKabkota.upsert({
      where: { kode: item.kode },
      update: { nama: item.nama, kode_provinsi: item.kode_provinsi },
      create: { kode: item.kode, nama: item.nama, kode_provinsi: item.kode_provinsi },
    });
  }

  for (const semester of SEMESTER) {
    const ada = await prisma.mSemester.findFirst({ where: { semester } });
    if (!ada) await prisma.mSemester.create({ data: { semester } });
  }

  for (const tahun of TAHUN_AKADEMIK) {
    const ada = await prisma.mTahunAkademik.findFirst({ where: { tahun_akademik: tahun } });
    if (!ada) await prisma.mTahunAkademik.create({ data: { tahun_akademik: tahun } });
  }

  // 2. Role & role permissions.
  // Tabel `roles` tidak punya UNIQUE pada `role_name`, jadi upsert tidak bisa
  // dipakai — cari dulu, buat bila belum ada.
  for (const role of ROLES) {
    const ada = await prisma.roles.findFirst({ where: { role_name: role.role_name } });
    if (ada) {
      await prisma.roles.update({
        where: { id: ada.id },
        data: { display_name: role.display_name, description: role.description },
      });
    } else {
      await prisma.roles.create({
        data: {
          role_name: role.role_name,
          display_name: role.display_name,
          description: role.description,
        },
      });
    }
  }

  const roleRows = await prisma.roles.findMany();
  for (const role of roleRows) {
    const pages = ROLE_PERMISSION_PAGES[role.role_name] ?? [];
    for (const page of pages) {
      for (const action of ROLE_PERMISSION_ACTIONS) {
        const ada = await prisma.rolePermission.findFirst({
          where: { role_id: role.id, page_name: page, action_name: action },
        });
        if (!ada) {
          await prisma.rolePermission.create({
            data: { role_id: role.id, page_name: page, action_name: action },
          });
        }
      }
    }
  }

  // 3. Users.
  // Tabel `users` punya UNIQUE pada `email` (DDL legacy), jadi `upsert`
  // bisa dipakai — tapi tetap cari dulu per email agar aman bila schema
  // belum punya constraint (mis. DB lama tanpa `db push`).
  for (const user of USERS_SEED) {
    const hashed = await bcrypt.hash(user.password, 10);
    const ada = await prisma.users.findFirst({ where: { email: user.email } });

    if (ada) {
      await prisma.users.update({
        where: { id: ada.id },
        data: {
          name: user.name,
          roles: user.roles,
          password: hashed,
          provinsi: user.provinsi,
          kabkota: user.kabkota,
          account_status: 'active',
          email_status: 'verified',
          deleted_at: null,
        },
      });
    } else {
      await prisma.users.create({
        data: {
          name: user.name,
          email: user.email,
          roles: user.roles,
          password: hashed,
          provinsi: user.provinsi,
          kabkota: user.kabkota,
          account_status: 'active',
          email_status: 'verified',
        },
      });
    }
  }

  // 4. Universitas & jurusan.
  const universitasIds = new Map<string, bigint>();
  for (const item of UNIVERSITAS) {
    const nama = item.nama;
    let row = await prisma.universitas.findFirst({ where: { nama_universitas: nama } });
    if (!row) {
      row = await prisma.universitas.create({
        data: {
          nama_universitas: nama,
          negara: item.negara,
          status_universitas: item.status,
        },
      });
    }
    universitasIds.set(nama, row.id);
  }

  for (const item of JURUSAN) {
    const universitasId = universitasIds.get(item.universitas);
    if (!universitasId) continue;
    const ada = await prisma.jurusan.findFirst({
      where: { jurusan: item.jurusan, universitas_id: universitasId },
    });
    if (!ada) {
      await prisma.jurusan.create({
        data: { jurusan: item.jurusan, universitas_id: universitasId },
      });
    }
  }

  // 5. Siswa & beasiswa.
  for (let index = 0; index < SISWA_SEED.length; index += 1) {
    const item = SISWA_SEED[index];
    const email = item.email;

    let siswa = await prisma.siswa.findFirst({ where: { email } });
    if (!siswa) {
      siswa = await prisma.siswa.create({
        data: {
          nama: item.nama,
          nik: item.nik,
          jkelamin: item.jkelamin,
          email,
          provinsi: item.provinsi,
          kabkota: item.kabkota,
          notelp: `0812${String(10000000 + index).slice(-8)}`,
          alamat: `Jl. Contoh No. ${index + 1}`,
          dientry_oleh: 'seed',
          created_at: new Date(),
          updated_at: new Date(),
        },
      });
    }

    const sudahAda = await prisma.beasiswa.findFirst({
      where: { siswa_id: siswa.id, deleted_at: null },
    });
    if (!sudahAda) {
      const universitas = UNIVERSITAS[index % UNIVERSITAS.length];
      const jurusan = JURUSAN[index % JURUSAN.length];
      await prisma.beasiswa.create({
        data: {
          siswa_id: siswa.id,
          nama_siswa: item.nama,
          nik: item.nik,
          jenis_kelamin: item.jkelamin,
          provinsi: item.provinsi,
          negara: 'Indonesia',
          universitas: universitas.nama,
          jurusan: jurusan.jurusan,
          jenjang_pendidikan: 'S1',
          status_siswa: STATUS_SISWA[index % STATUS_SISWA.length],
          status_beasiswa: 'Aktif',
          status_universitas: 'Aktif',
          ipk: 3 + ((index % 10) / 10),
          ip_semester_terakhir: 3 + ((index % 10) / 10),
          tahun_dimulai_beasiswa: 2024,
          tahun_akhir_beasiswa: 2028,
          estimasi_kelulusan: 2028,
          kelulusan_tepat_waktu: index % 2 === 0 ? 'Ya' : 'Tidak',
          mata_uang: 'IDR',
          biaya_hidup: 12000000 + index * 100000,
          realisasi_biayahidup: 11000000 + index * 100000,
          biaya_pendidikan: 25000000 + index * 200000,
          realisasi_biayapendidikan: 24000000 + index * 200000,
          tunggakan: 0,
          email_akademik: email,
          dientry_oleh: 'seed',
          created_at: new Date(),
          updated_at: new Date(),
        },
      });
    }

    // Peserta pertama dibuat DUA jenjang (S1 lalu S2) — supaya tampilan
    // multi-jenjang (R13) punya data nyata untuk didemokan & diuji.
    // Tabel `beasiswa` punya FK `siswa_id` TANPA constraint UNIQUE, jadi
    // satu siswa memang boleh punya banyak baris.
    if (index === 0) {
      const sudahAdaS2 = await prisma.beasiswa.findFirst({
        where: { siswa_id: siswa.id, jenjang_pendidikan: 'S2', deleted_at: null },
      });
      if (!sudahAdaS2) {
        await prisma.beasiswa.create({
          data: {
            siswa_id: siswa.id,
            nama_siswa: item.nama,
            nik: item.nik,
            jenis_kelamin: item.jkelamin,
            provinsi: item.provinsi,
            negara: 'Australia',
            negara_bagian: 'Victoria',
            universitas: 'Universitas Melbourne',
            jurusan: 'Ilmu Komputer',
            jenjang_pendidikan: 'S2',
            status_siswa: 'Aktif',
            status_beasiswa: 'Aktif',
            status_universitas: 'Aktif',
            ipk: 3.85,
            ip_semester_terakhir: 3.9,
            tahun_dimulai_beasiswa: 2025,
            tahun_akhir_beasiswa: 2027,
            estimasi_kelulusan: 2027,
            kelulusan_tepat_waktu: 'Ya',
            mata_uang: 'AUD',
            biaya_hidup: 18000000,
            realisasi_biayahidup: 17500000,
            biaya_pendidikan: 32000000,
            realisasi_biayapendidikan: 31500000,
            tunggakan: 0,
            email_akademik: email,
            dientry_oleh: 'seed',
            created_at: new Date(),
            updated_at: new Date(),
          },
        });
      }
    }

    // Seed baris `pembayaran` (Invoice & Transkrip) — tabelnya sudah ada
    // di `pssp_v2` tapi sebelumnya kosong, sehingga halaman baru tak
    // punya data untuk didemokan.
    const sudahAdaPembayaran = await prisma.pembayaran.findFirst({
      where: { siswa_id: siswa.id, deleted_at: null },
    });
    if (!sudahAdaPembayaran) {
      const statusPembayaran = [
        'Belum Dibayar',
        'Siap Dibayar',
        'Sudah Dibayar',
      ][index % 3];

      await prisma.pembayaran.create({
        data: {
          siswa_id: siswa.id,
          tahun_akademik: 2024 + (index % 2),
          semester: SEMESTER[index % SEMESTER.length],
          nama_siswa: item.nama,
          provinsi: item.provinsi,
          transcript_link: `uploads/files/transkrip-${index + 1}.pdf`,
          tanggal_rilis_transcript: new Date(2025, 2, 1 + index),
          invoice_link: `uploads/files/invoice-${index + 1}.pdf`,
          tanggal_rilis_invoice: new Date(2025, 1, 1 + index),
          total_invoice: 12500000 + index * 750000,
          keterangan_invoice: `Tagihan semester ${SEMESTER[index % SEMESTER.length]}`,
          tanggal_pembayaran:
            statusPembayaran === 'Sudah Dibayar' ? new Date(2025, 3, 1 + index) : null,
          bukti_pembayaran:
            statusPembayaran === 'Sudah Dibayar' ? `uploads/files/bukti-${index + 1}.pdf` : null,
          status_pembayaran: statusPembayaran,
          aktif_record: true,
          dientry_oleh: 'seed',
          created_at: new Date(),
          updated_at: new Date(),
        },
      });
    }
  }
}

/** Jalankan seed saat file dieksekusi langsung (`npm run db:seed`). */
const adalahSkrip = process.argv[1]?.replace(/\\/g, '/').endsWith('/prisma/seed.ts');

if (adalahSkrip) {
  seedDatabase()
    .then(async () => {
      const [siswa, beasiswa, users, roles, rolePermissions] = await Promise.all([
        prisma.siswa.count(),
        prisma.beasiswa.count(),
        prisma.users.count(),
        prisma.roles.count(),
        prisma.rolePermission.count(),
      ]);

      console.log('Seed selesai:');
      console.log(`  siswa            = ${siswa}`);
      console.log(`  beasiswa         = ${beasiswa}`);
      console.log(`  users            = ${users}`);
      console.log(`  roles            = ${roles}`);
      console.log(`  role_permissions = ${rolePermissions}`);
      console.log('\nKredensial login:');
      for (const user of USERS_SEED) {
        console.log(`  ${user.email} / ${user.password}`);
      }
      await prisma.$disconnect();
    })
    .catch(async (error: unknown) => {
      console.error('Seed gagal:', error);
      await prisma.$disconnect();
      process.exit(1);
    });
}
