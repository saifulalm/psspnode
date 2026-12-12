/**
 * Perencana impor `dataset_PSSP` — fungsi murni, tanpa database.
 *
 * TUJUAN
 * Mengubah baris CSV + keadaan database yang sudah dibaca menjadi rencana
 * per baris: `{ aksi, alasan, target }`. Fungsi ini tidak menyentuh database
 * supaya seluruh aturan identitas dan target bisa diuji tanpa server.
 *
 * ATURAN INTI (lihat docs/superpowers/specs/2026-12-12-impor-staging-pssp-design.md)
 * - Setiap baris memperoleh satu hasil utama: `diproses`, `ditahan`, atau `dilewati`.
 * - Baris tanpa nama = `dilewati` dengan alasan `tanpa-nama`.
 * - NIK sah hanya bila 16 digit. NIK lain dianggap "tidak punya NIK".
 * - NIK dan nama sama -> proses, boleh memperbarui nilai nonkosong.
 * - NIK menunjuk orang lain (nama beda) -> tahan, alasan `nik-beda-nama`.
 * - Tanpa NIK, nama cocok satu siswa -> proses, hanya mengisi kolom kosong.
 * - Nama cocok lebih dari satu siswa -> tahan, alasan `nama-ambigu`.
 * - NIK dipakai baris lain di sumber yang sama -> tahan, alasan `nik-duplikat-sumber`.
 * - Target beasiswa: (siswa, jenjang mentah, universitas).
 * - Fallback "satu beasiswa dengan jenjang sama" -> tahan, alasan `fallback-jenjang`.
 * - Target dipakai lebih dari sekali -> tahan, alasan `target-berulang`.
 * - Kandidat pembuatan baru -> tahan, alasan `kandidat-baru`.
 * - Master kampus/jurusan belum ada -> tahan, alasan `master-belum-ada`.
 *
 * Catatan penting: `jenjangKanonik` TIDAK dipakai untuk pencocokan target.
 * Kanonik memetakan banyak jenjang ke "Lainnya" sehingga dua jenjang berbeda
 * bisa collide pada satu target — itu persis kelas kesalahan yang paling
 * berbahaya (beasiswa orang A tertimpa oleh orang B).
 */
import { parseAngka, parseTanggal } from './csv.mjs';
import { kunciNama } from './csv.mjs';
import { PETA_PSSP, petaIndeks } from './peta-kolom.mjs';

/**
 * Nilai `degree_en` per jenjang kanonik.
 *
 * Nilainya sengaja mengikuti nilai yang SUDAH ada di database, bukan dari
 * kolom `Degree (English)` di sumber. Alasannya dua:
 * - Sumber memakai tanda kutip tipografis (`Bachelor’s Degree`) sedangkan
 *   database memakai kutip ASCII (`Bachelor's Degree`). Menyalin nilai sumber
 *   membuat baris berubah terus-menerus tanpa ada perbaikan data.
 * - Sumber memuat salah ketik (`Llicense`, 3 baris) dan satu nilai tak
 *   bermakna (`Associate Degree` untuk 29 baris S2). Menyalinnya memindahkan
 *   kesalahan ke database.
 *
 * `jenjangKanonik` memetakan 13 nilai jenjang berbeda ke 8 kode baku, dan
 * seluruh 8 kode itu punya nilai `degree_en` di sini — jadi tidak ada baris
 * yang jatuh ke fallback.
 */
export const DEGREE_EN = {
  S1: "Bachelor's Degree",
  S2: "Master's Degree",
  S3: 'Doctoral Degree',
  D3: 'Diploma (D3)',
  D4: 'Applied Bachelor (D4)',
  Profesi: 'Professional Degree',
  Lisensi: 'License',
  'Associate Degree': 'Associate Degree',
};

const KANONIK = [
  [/^S1\b/, 'S1'],
  [/^S2\b/, 'S2'],
  [/^S3\b/, 'S3'],
  [/^D3\b/, 'D3'],
  [/^D4\b/, 'D4'],
  [/^Profesi/i, 'Profesi'],
  [/^Lisensi/i, 'Lisensi'],
  [/^Associate/i, 'Associate Degree'],
];

/** Jenjang kanonik; dipakai hanya untuk mengisi `degree_en`. */
export function jenjangKanonik(jenjang) {
  const teks = String(jenjang ?? '').trim();
  if (!teks) return 'Lainnya';
  for (const [pola, kode] of KANONIK) if (pola.test(teks)) return kode;
  return 'Lainnya';
}

/** Nilai string rapi, atau null bila kosong. */
export function teks(nilai) {
  const s = String(nilai ?? '').replace(/\s+/g, ' ').trim();
  return s ? s : null;
}

/** Angka, atau null bila kosong/tidak terurai. */
export function angka(nilai) {
  const n = parseAngka(nilai);
  return n === null ? null : n;
}

/** Angka bulat, atau null. */
export function bulat(nilai) {
  const n = angka(nilai);
  return n === null ? null : Math.round(n);
}

/** Buang nilai kosong supaya impor ulang tidak menghapus data lama. */
export function tanpaKosong(objek) {
  const keluar = {};
  for (const [k, v] of Object.entries(objek)) {
    if (v !== null && v !== undefined && v !== '') keluar[k] = v;
  }
  return keluar;
}

/** NIK sah hanya bila 16 digit. Nilai lain berarti "tidak punya NIK". */
export function nikSah(nilai) {
  const s = String(nilai ?? '').trim();
  return /^\d{16}$/.test(s) ? s : null;
}

/**
 * NIK yang dipakai untuk MENCOCOKKAN baris sumber ke siswa di database.
 *
 * Penanda `-` (dan nilai kosong) TIDAK dikembalikan sebagai kunci. Penanda
 * bukan identitas — ia hanya berarti "tidak ada NIK". Di database ada siswa
 * yang NIK-nya persis `-` (id 168), dan sumber memuat 11 baris bertanda `-`.
 * Kalau penanda ikut dipakai sebagai kunci, 11 baris itu semuanya menunjuk
 * satu orang yang sama dan 10 di antaranya salah ditahan sebagai
 * "NIK berbeda nama" — pertentangan palsu yang menutupi yang asli.
 *
 * Bandingkan `nikSah`, yang menentukan boleh-tidaknya nilai NIK ditulis ke
 * database (hanya 16 digit).
 */
export function nikPencocok(nilai) {
  const s = String(nilai ?? '').trim();
  return s && s !== '-' ? s : null;
}

/**
 * Petakan baris CSV menjadi objek nilai per kolom kunci.
 *
 * `pakaiPosisi` dimatikan untuk jalur impor ini: pemetaan harus lewat nama
 * header supaya label berulang di blok dokumen tidak pernah mengambil alih.
 */
export function nilaiBaris(baris, indeks) {
  const ambil = (kunci) => (indeks[kunci] === undefined ? '' : String(baris[indeks[kunci]] ?? '').trim());
  const hasil = {};
  for (const e of PETA_PSSP) hasil[e.kunci] = ambil(e.kunci);
  return hasil;
}

/**
 * Susun patch data siswa dari nilai baris.
 *
 * `siswaLama` dipakai untuk deciding "hanya isi kolom kosong" pada baris yang
 * identitasnya hanya didukung nama.
 */
export function patchSiswa(nilai, siswaLama = null, timpa = false) {
  const jk = teks(nilai.jenisKelamin);
  const patch = tanpaKosong({
    nik: nikSah(nilai.nik),
    email: teks(nilai.email),
    jkelamin: jk === 'Wanita' ? 'Wanita' : jk === 'Pria' ? 'Pria' : null,
    tanggallahir: parseTanggal(nilai.tanggalLahir),
    provinsi: teks(nilai.provinsi),
    kabkota: teks(nilai.asalDaerah),
  });
  if (!timpa && siswaLama) {
    const keluar = {};
    for (const [k, v] of Object.entries(patch)) {
      const lama = siswaLama[k];
      const kosong = lama === null || lama === undefined || String(lama).trim() === '';
      if (kosong) keluar[k] = v;
    }
    return keluar;
  }
  return patch;
}

/**
 * Susun patch data beasiswa dari nilai baris.
 *
 * `degree_en` SELALU diturunkan dari jenjang kanonik, tidak pernah disalin dari
 * kolom `Degree (English)` di sumber. Sumber memakai tanda kutip tipografis dan
 * memuat salah ketik; menyalinnya berarti database menyimpan nilai yang
 * berbeda dari seluruh baris lain dan corrup. Lihat `DEGREE_EN`.
 */
export function patchBeasiswa(nilai, jenjang) {
  const tepat = teks(nilai.tepatWaktu);
  return tanpaKosong({
    nama_siswa: teks(nilai.nama),
    nik: nikSah(nilai.nik),
    jenis_kelamin: nilai.jenisKelamin === 'Wanita' ? 'Wanita' : nilai.jenisKelamin === 'Pria' ? 'Pria' : null,
    provinsi: teks(nilai.provinsi),
    asal_daerah: teks(nilai.asalDaerah),
    negara: teks(nilai.negara),
    negara_bagian: teks(nilai.negaraBagian),
    universitas: teks(nilai.universitas),
    jurusan: teks(nilai.jurusan),
    jenjang_pendidikan: jenjang,
    degree_en: DEGREE_EN[jenjangKanonik(jenjang)] ?? null,
    jurusan_indo: teks(nilai.jurusanIndo),
    status_siswa: teks(nilai.statusSiswa),
    ipk: angka(nilai.ipk),
    ip_semester_terakhir: angka(nilai.ipSemester),
    informasi_periode_ipk: teks(nilai.periodeTranskrip),
    rekomendasi: teks(nilai.rekomendasi),
    tahun_dimulai_beasiswa: bulat(nilai.tahunMulai),
    tahun_akhir_beasiswa: bulat(nilai.tahunAkakhir),
    estimasi_kelulusan: bulat(nilai.estimasiKelulusan),
    kelulusan_tepat_waktu: tepat ? (/^y(a)?$/i.test(tepat) ? 'Ya' : /^t/i.test(tepat) ? 'Tidak' : null) : null,
    status_beasiswa: teks(nilai.statusBeasiswa),
    tanggal_release_transkrip: parseTanggal(nilai.tanggalTranskrip),
    mata_uang: teks(nilai.mataUang),
    biaya_hidup: angka(nilai.biayaHidup),
    biaya_pendidikan: angka(nilai.biayaPendidikan),
    norek_siswa: teks(nilai.norekSiswa),
    norek_universitas: teks(nilai.norekUniversitas),
    website_universitas: teks(nilai.website),
    email_akademik: teks(nilai.emailAkademik),
    program_beasiswa: teks(nilai.programBeasiswa),
    catatan_status_siswa: teks(nilai.catatanStatus),
    tanggal_lulus: parseTanggal(nilai.tanggalLulus),
    hasil_evaluasi: teks(nilai.hasilEvaluasi),
    invoice_terakhir: teks(nilai.invoice),
    total_sks_ditempuh: bulat(nilai.sksDitempuh),
    total_sks_lulus: bulat(nilai.sksLulus),
    status_akademik: teks(nilai.statusAkademik),
    final_transcript: teks(nilai.finalTranscript),
    ijazah_diploma: teks(nilai.ijazah),
    panduan_kurikulum: teks(nilai.panduanKurikulum),
    invoice_terbaru: teks(nilai.invoiceTerbaru),
  });
}

/**
 * Keadaan database yang dibutuhkan perencana.
 *
 * `siswa`: [{ id, nama, nik, email, ...kolom siswa }] tanpa yang terhapus.
 * `beasiswa`: [{ id, siswa_id, jenjang_pendidikan, universitas }] tanpa yang terhapus.
 * `universitas`: nama-nama kampus yang sudah ada.
 * `jurusan`: [{ nama_universitas, jurusan }] pasangan yang sudah ada.
 *
 * PENTING: baris siswa dengan NIK placeholder (`-`) DIKECILKAN dari peta NIK.
 * Di database ada siswa yang NIK-nya persis `-` (id 168), dan sumber memuat 11
 * baris dengan NIK `-`. Kalau placeholder ikut dipetakan, SEMUA 11 baris itu
 * menunjuk satu orang yang sama, dan 10 di antaranya jadi "NIK berbeda nama".
 * Penanda bukan identitas — ia hanya berarti "tidak ada NIK".
 */
export function prepareState(siswa, beasiswa, universitas, jurusan) {
  const byNik = new Map();
  const byNama = new Map();
  for (const s of siswa) {
    // NIK placeholder tidak pernah dipakai sebagai kunci pencocokan.
    if (s.nik && s.nik !== '-') {
      const daftar = byNik.get(s.nik) ?? [];
      daftar.push(s);
      byNik.set(s.nik, daftar);
    }
    const kunci = kunciNama(s.nama);
    if (kunci) {
      const daftar = byNama.get(kunci) ?? [];
      daftar.push(s);
      byNama.set(kunci, daftar);
    }
  }
  const beasiswaBySiswa = new Map();
  for (const b of beasiswa) {
    const daftar = beasiswaBySiswa.get(String(b.siswa_id)) ?? [];
    daftar.push(b);
    beasiswaBySiswa.set(String(b.siswa_id), daftar);
  }
  const namaUniv = new Set(universitas.map((u) => String(u).toLowerCase()));
  const pasanganJurusan = new Set(jurusan.map((j) => `${String(j.nama_universitas).toLowerCase()}|${String(j.jurusan).toLowerCase()}`));

  // Peta pemilik nilai UNIQUE (`siswa.nik` & `siswa.email` punya index unik).
  // Dipakai untuk mendeteksi bentrok sebelum menulis: menulis email milik
  // siswa lain membuat seluruh transaksi gagal dengan error constraint.
  const pemilikNik = new Map();
  const pemilikEmail = new Map();
  for (const s of siswa) {
    if (s.nik && s.nik !== '-') pemilikNik.set(String(s.nik).trim(), String(s.id));
    if (s.email) pemilikEmail.set(String(s.email).trim().toLowerCase(), String(s.id));
  }

  return { byNik, byNama, beasiswaBySiswa, namaUniv, pasanganJurusan, pemilikNik, pemilikEmail };
}

/**
 * Susun rencana impor untuk seluruh baris.
 *
 * @param {object} opsi
 * @param {string[]} opsi.header header CSV
 * @param {string[][]} opsi.baris baris data (tanpa header)
 * @param {object} opsi.state hasil `prepareState`
 * @param {Set<string>} [opsi.nikTerpakai] NIK yang sudah terpakai (diisi di sini)
 * @returns {{rencana: object[], ringkas: object}}
 */
export function rencanakanPspp({ header, baris, state, nikTerpakai = new Set() }) {
  const { indeks } = petaIndeks(header, PETA_PSSP, { pakaiPosisi: false });
  const rencana = [];
  const dipakai = new Set(nikTerpakai);

  // Kumpulkan target lebih dulu supaya bisa detecting target yang berulang.
  const prelim = [];

  for (const [i, r] of baris.entries()) {
    const noBaris = i + 1;
    const nilai = nilaiBaris(r, indeks);
    const nama = teks(nilai.nama);
    if (!nama) {
      rencana.push({ baris: noBaris, aksi: 'dilewati', alasan: 'tanpa-nama', target: null, patchSiswa: {}, patchBeasiswa: {} });
      continue;
    }

    const nikMentah = String(nilai.nik ?? '').trim();
    // NIK untuk PENCOCOKAN dan NIK untuk MENULIS sengaja dipisahkan:
    // - Menulis: hanya sah bila 16 digit. Penanda `-` tak pernah masuk database.
    // - Mencocokkan: penanda `-` juga BUKAN identitas, jadi tak pernah dipakai
    //   sebagai kunci. Kalau ikut dipakai, 11 baris sumber bertanda `-` akan
    //   menunjuk satu siswa yang sama (yaitu siswa dengan NIK `-` di database)
    //   dan 10 di antaranya salah ditahan sebagai "NIK berbeda nama".
    const nikTulis = nikSah(nikMentah);
    const nikKunci = nikPencocok(nikMentah);

    // --- Pemilihan siswa ---
    let siswa = null;
    let alasanTahan = null;
    let bukti = null;

    if (nikKunci) {
      if (dipakai.has(nikKunci)) {
        alasanTahan = 'nik-duplikat-sumber';
      } else {
        const kandidat = state.byNik.get(nikKunci) ?? [];
        if (kandidat.length === 1) {
          siswa = kandidat[0];
          bukti = 'nik';
          if (kunciNama(siswa.nama) !== kunciNama(nama)) {
            alasanTahan = 'nik-beda-nama';
          }
        } else if (kandidat.length > 1) {
          alasanTahan = 'nik-ambigu';
        }
        // NIK tidak ditemukan di database (atau ambigu) -> biarkan jatuh ke
        // pencocokan nama di bawah. Importer yang berjalan sekarang juga
        // begitu: `findUnique` NIK yang null lalu `findFirst` nama.
      }
    }

    if (!siswa && !alasanTahan) {
      const kandidat = state.byNama.get(kunciNama(nama)) ?? [];
      if (kandidat.length === 1) {
        siswa = kandidat[0];
        bukti = 'nama';
        // NIK sumber yang tidak sama dengan NIK siswa terpilih -> jangan menimpa.
        // Penanda `-` diabaikan di sini karena tidak membawa informasi identitas.
        if (nikMentah && nikMentah !== '-' && siswa.nik && siswa.nik !== nikMentah) {
          alasanTahan = 'nik-tidak-cocok';
        }
      } else if (kandidat.length > 1) {
        alasanTahan = 'nama-ambigu';
      } else {
        alasanTahan = 'siswa-tidak-ditemukan';
      }
    }

    if (!siswa || alasanTahan) {
      rencana.push({
        baris: noBaris,
        aksi: 'ditahan',
        alasan: alasanTahan ?? 'tidak-diproses',
        bukti,
        siswaId: siswa ? String(siswa.id) : null,
        target: null,
        patchSiswa: {},
        patchBeasiswa: {},
      });
      continue;
    }

    // Hanya NIK 16 digit yang unik dan boleh dipakai sebagai penanda pemakaian.
    // Penanda `-` bukan identitas: 11 baris sumber memakainya, dan kalau
    // penanda itu ikut dihitung, baris-baris itu saling memblokir dan
    // pertentangan nama yang sebenarnya penting jadi tidak terlihat.
    if (nikTulis) dipakai.add(nikTulis);

    // --- Master kampus dan jurusan ---
    const namaUniv = teks(nilai.universitas);
    const namaJurusan = teks(nilai.jurusan);
    if (namaUniv && !state.namaUniv.has(namaUniv.toLowerCase())) {
      rencana.push({ baris: noBaris, aksi: 'ditahan', alasan: 'master-belum-ada', bukti, siswaId: String(siswa.id), target: null, patchSiswa: {}, patchBeasiswa: {} });
      continue;
    }
    if (namaUniv && namaJurusan) {
      const pasangan = `${namaUniv.toLowerCase()}|${namaJurusan.toLowerCase()}`;
      if (!state.pasanganJurusan.has(pasangan)) {
        rencana.push({ baris: noBaris, aksi: 'ditahan', alasan: 'master-belum-ada', bukti, siswaId: String(siswa.id), target: null, patchSiswa: {}, patchBeasiswa: {} });
        continue;
      }
    }

    prelim.push({ baris: noBaris, nilai, nama, siswa, bukti, namaUniv, namaJurusan, nikTulis });
  }

  // --- Target beasiswa: (siswa, jenjang mentah, universitas) ---
  // Perbandingan jenjang TIDAK peka huruf besar-kecil. Sumber memakai
  // `PROFESI` sementara database memakai `Profesi` untuk jenjang yang sama —
  // tanpa normalisasi itu baris tersebut kehilangan targetnya dan salah
  // dilaporkan sebagai "kandidat baru" padahal sudah ada.
  //
  // `jenjangKanonik` tetap TIDAK dipakai untuk pencocokan: ia memetakan
  // banyak jenjang berbeda ke "Lainnya" sehingga dua jenjang berbeda bisa
  // collide pada satu target.
  const targetDipakai = new Map();
  for (const item of prelim) {
    const jenjang = teks(item.nilai.jenjang);
    const jenjangBanding = (jenjang ?? '').toLowerCase();
    const milik = state.beasiswaBySiswa.get(String(item.siswa.id)) ?? [];
    const samaKampus = milik.filter(
      (b) => String(b.universitas ?? '').toLowerCase() === String(item.namaUniv ?? '').toLowerCase(),
    );
    const samaLapisan = samaKampus.find(
      (b) => (b.jenjang_pendidikan ?? '').toLowerCase() === jenjangBanding,
    );
    // Fallback: beasiswa siswa di kampus yang SAMA tapi jenjangnya berbeda.
    // Ini ambiguitas sungguhan — sumber dan database berbeda label jenjang
    // untuk baris yang mungkin sama — jadi baris ditahan untuk keputusan
    // pemilik, bukan ditulis berdasarkan tebakan.
    const jenjangBeda = samaKampus.find(
      (b) => (b.jenjang_pendidikan ?? '').toLowerCase() !== jenjangBanding,
    );
    const satuBaris = milik.length === 1 && (milik[0].jenjang_pendidikan ?? '').toLowerCase() === jenjangBanding
      ? milik[0]
      : null;
    const target = samaLapisan ?? satuBaris;
    item.jenjang = jenjang;
    item.target = target;
    item.fallback = Boolean(satuBaris && !samaLapisan);
    item.jenjangBeda = Boolean(!target && jenjangBeda);
    if (target) {
      const kunciTarget = String(target.id);
      targetDipakai.set(kunciTarget, (targetDipakai.get(kunciTarget) ?? 0) + 1);
    }
  }

  for (const item of prelim) {
    const { baris: noBaris, nilai, nama, siswa, bukti, jenjang, nikTulis } = item;
    let alasanTahan = null;
    if (!jenjang) alasanTahan = 'tanpa-jenjang';
    else if (item.fallback) alasanTahan = 'fallback-jenjang';
    else if (item.jenjangBeda) alasanTahan = 'jenjang-berbeda-kampus-sama';
    else if (!item.target) alasanTahan = 'kandidat-baru';
    else if ((targetDipakai.get(String(item.target.id)) ?? 0) > 1) alasanTahan = 'target-berulang';

    if (alasanTahan) {
      // Target tetap dicatat supaya laporan bisa menunjukkan baris-baris mana
      // yang menulis ke beasiswa yang sama.
      rencana.push({
        baris: noBaris,
        aksi: 'ditahan',
        alasan: alasanTahan,
        bukti,
        siswaId: String(siswa.id),
        target: item.target ? { id: String(item.target.id), jenis: 'update' } : null,
        patchSiswa: {},
        patchBeasiswa: {},
      });
      continue;
    }

    // Baris dengan bukti nama hanya boleh mengisi kolom yang masih kosong.
    const timpa = bukti === 'nik';
    const patchSiswaBaris = patchSiswa({ ...nilai, nik: nikTulis }, siswa, timpa);
    const patchBeasiswaBaris = patchBeasiswa({ ...nilai, nik: nikTulis }, jenjang);

    // --- Bentrok nilai UNIQUE ---
    // `siswa.nik` dan `siswa.email` punya index unik di PostgreSQL. Menulis
    // nilai yang sudah dimiliki siswa LAIN membuat seluruh transaksi gagal
    // dengan error constraint — bukan hanya baris itu, tapi semua 1.642 baris.
    // Karena itu bentrok dideteksi di perencana dan barisnya ditahan.
    //
    // Aturan hold:
    // - NIK: hanya boleh ditulis bila 16 digit DAN tidak dimiliki siswa lain.
    // - Email: hanya boleh ditulis bila tidak dimiliki siswa lain. Email milik
    //   siswa itu sendiri tetap boleh ditulis (memperbarui nilai yang sama).
    const idSiswa = String(siswa.id);
    const emailBaru = patchSiswaBaris.email ? String(patchSiswaBaris.email).trim().toLowerCase() : null;
    const nikBaru = patchSiswaBaris.nik ? String(patchSiswaBaris.nik).trim() : null;

    const pemilikNikBaru = nikBaru ? state.pemilikNik.get(nikBaru) : undefined;
    if (pemilikNikBaru !== undefined && pemilikNikBaru !== idSiswa) {
      rencana.push({
        baris: noBaris,
        aksi: 'ditahan',
        alasan: 'nik-bentrok-unik',
        bukti,
        siswaId: idSiswa,
        target: item.target ? { id: String(item.target.id), jenis: 'update' } : null,
        patchSiswa: {},
        patchBeasiswa: {},
      });
      continue;
    }
    const pemilikEmailBaru = emailBaru ? state.pemilikEmail.get(emailBaru) : undefined;
    if (pemilikEmailBaru !== undefined && pemilikEmailBaru !== idSiswa) {
      rencana.push({
        baris: noBaris,
        aksi: 'ditahan',
        alasan: 'email-bentrok-unik',
        bukti,
        siswaId: idSiswa,
        target: item.target ? { id: String(item.target.id), jenis: 'update' } : null,
        patchSiswa: {},
        patchBeasiswa: {},
      });
      continue;
    }

    rencana.push({
      baris: noBaris,
      aksi: 'diproses',
      alasan: null,
      bukti,
      siswaId: idSiswa,
      target: { id: String(item.target.id), jenis: 'update' },
      patchSiswa: patchSiswaBaris,
      patchBeasiswa: patchBeasiswaBaris,
    });
  }

  // --- Konflik tulis pada kolom siswa ---
  // Satu siswa boleh punya beberapa baris sumber (mis. jenjang S1 + S2).
  // Kalau dua baris itu menulis kolom yang SAMA dengan nilai BERBEDA, hanya
  // satu yang bisa menang — dan "yang terakhir menang" berarti urutan file
  // menentukan isi database. Itu persis kelas kesalahan yang paling
  // berbahaya, jadi SEMUA baris yang bertabrakan ditahan dan dilaporkan.
  //
  // Konflik dihitung setelah patch selesai, jadi hanya kolom yang benar-benar
  // akan ditulis yang dibandingkan.
  const tulisPerKolom = new Map();
  for (const item of rencana) {
    if (item.aksi !== 'diproses') continue;
    for (const [kolom, nilai] of Object.entries(item.patchSiswa ?? {})) {
      const kunci = `${item.siswaId}|${kolom}`;
      if (!tulisPerKolom.has(kunci)) tulisPerKolom.set(kunci, []);
      tulisPerKolom.get(kunci).push({ baris: item.baris, nilai: String(nilai) });
    }
  }
  const barisKonflik = new Set();
  for (const [, daftar] of tulisPerKolom) {
    if (daftar.length < 2) continue;
    if (new Set(daftar.map((d) => d.nilai)).size > 1) {
      for (const d of daftar) barisKonflik.add(d.baris);
    }
  }
  if (barisKonflik.size) {
    for (const item of rencana) {
      if (item.aksi !== 'diproses') continue;
      if (!barisKonflik.has(item.baris)) continue;
      item.aksi = 'ditahan';
      item.alasan = 'konflik-tulis-siswa';
      item.patchSiswa = {};
      // Patch beasiswa tetap aman — kolom beasiswa tidak bertabrakan (target
      // beasiswa unik per baris). Jadi data beasiswa baris ini tetap ditulis.
    }
  }

  rencana.sort((a, b) => a.baris - b.baris);
  const ringkas = {
    total: rencana.length,
    diproses: rencana.filter((r) => r.aksi === 'diproses').length,
    ditahan: rencana.filter((r) => r.aksi === 'ditahan').length,
    dilewati: rencana.filter((r) => r.aksi === 'dilewati').length,
    alasan: rencana.reduce((acc, r) => {
      if (r.alasan) acc[r.alasan] = (acc[r.alasan] ?? 0) + 1;
      return acc;
    }, {}),
  };
  return { rencana, ringkas };
}
