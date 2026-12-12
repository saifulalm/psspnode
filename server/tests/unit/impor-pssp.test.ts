import { describe, it, expect } from 'vitest';
import {
  jenjangKanonik,
  nikSah,
  patchBeasiswa,
  patchSiswa,
  prepareState,
  rencanakanPspp,
  tanpaKosong,
} from '../../scripts/lib/impor-pssp.mjs';

/**
 * Header CSV minimal: hanya kolom yang dipakai perencana.
 * Kolom `Universitas` dan `Jurusan` wajib ada supaya baris tidak tertahan
 * karena master belum ada.
 */
const HEADER = [
  'Nama Siswa',
  'NIK',
  'Jenjang Pendidikan',
  'Universitas',
  'Jurusan',
  'Provinsi',
  'Email Pribadi',
  'Jenis Kelamin',
  'Tanggal Lahir',
  'IPK',
  'IP Semester Terakhir',
  'Tanggal Kelulusan',
];

/** Susun baris CSV dari objek nilai (kunci = label header). */
function baris(nilai: Record<string, string>): string[] {
  return HEADER.map((h) => nilai[h] ?? '');
}

const UNIV = 'Universitas Satu';
const JURUSAN = 'Teknik Informatika';

/** State database minimal: satu siswa, daftar beasiswa, master sudah ada. */
function stateDasar(
  siswa: Array<Record<string, unknown>>,
  beasiswa: Array<Record<string, unknown>> = [],
) {
  return prepareState(
    siswa as never[],
    beasiswa as never[],
    [UNIV],
    [{ nama_universitas: UNIV, jurusan: JURUSAN }] as never[],
  );
}

const SISWA_A = {
  id: 1,
  nama: 'Budi Santoso',
  nik: '1111111111111111',
  email: 'budi@contoh.id',
  provinsi: 'Papua',
  jkelamin: 'Pria',
};

/** Baris contoh yang cocok penuh: NIK, nama, jenjang, kampus, jurusan. */
function barisBudi(overrides: Record<string, string> = {}): string[] {
  return baris({
    'Nama Siswa': 'Budi Santoso',
    NIK: '1111111111111111',
    'Jenjang Pendidikan': 'S1',
    Universitas: UNIV,
    Jurusan: JURUSAN,
    ...overrides,
  });
}

describe('nikSah', () => {
  it('hanya menerima 16 digit', () => {
    expect(nikSah('1111111111111111')).toBe('1111111111111111');
    expect(nikSah('-')).toBeNull();
    expect(nikSah('12345')).toBeNull();
    expect(nikSah('11111111111111111')).toBeNull();
    expect(nikSah('')).toBeNull();
  });
});

describe('jenjangKanonik', () => {
  it('memetakan jenjang ke kode baku', () => {
    expect(jenjangKanonik('S1')).toBe('S1');
    expect(jenjangKanonik('S2/PPDS')).toBe('S2');
    expect(jenjangKanonik('D4 Profesi Ners')).toBe('D4');
    expect(jenjangKanonik('PROFESI')).toBe('Profesi');
    expect(jenjangKanonik('')).toBe('Lainnya');
  });
});

describe('tanpaKosong', () => {
  it('membuang nilai kosong', () => {
    expect(tanpaKosong({ a: 1, b: null, c: '', d: undefined })).toEqual({ a: 1 });
  });
});

describe('patchSiswa', () => {
  it('hanya mengisi kolom yang masih kosong bila identitasnya lemah', () => {
    const patch = patchSiswa(
      { nik: '1111111111111111', email: 'baru@contoh.id', provinsi: 'Papua' },
      { nik: '1111111111111111', email: 'lama@contoh.id', provinsi: null },
      false,
    );
    expect(patch.email).toBeUndefined();
    expect(patch.provinsi).toBe('Papua');
  });

  it('menimpa nilai bila identitasnya kuat', () => {
    const patch = patchSiswa(
      { nik: '1111111111111111', email: 'baru@contoh.id' },
      { nik: '1111111111111111', email: 'lama@contoh.id' },
      true,
    );
    expect(patch.email).toBe('baru@contoh.id');
  });

  it('membuang NIK yang tidak sah', () => {
    expect(patchSiswa({ nik: '-' }, null, true).nik).toBeUndefined();
  });
});

describe('patchBeasiswa', () => {
  it('memetakan nilai mentah ke kolom tabel beasiswa', () => {
    const patch = patchBeasiswa(
      {
        nama: 'Siswa Satu',
        ipk: '3,58',
        ipSemester: '3.75',
        tanggalLulus: '13 Juli 2003',
        tepatWaktu: 'Ya',
        jenisKelamin: 'Wanita',
      },
      'S1',
    );
    expect(patch.nama_siswa).toBe('Siswa Satu');
    expect(patch.ipk).toBe(3.58);
    expect(patch.ip_semester_terakhir).toBe(3.75);
    expect(patch.jenjang_pendidikan).toBe('S1');
    expect(patch.degree_en).toBe("Bachelor's Degree");
    expect(patch.tanggal_lulus?.toISOString().startsWith('2003-07-13')).toBe(true);
    expect(patch.kelulusan_tepat_waktu).toBe('Ya');
    expect(patch.jenis_kelamin).toBe('Wanita');
  });

  it('membuang nilai yang tidak terurai', () => {
    const patch = patchBeasiswa({ ipk: 'abc', tanggalLulus: 'Tidak Lulus' }, 'S1');
    expect(patch.ipk).toBeUndefined();
    expect(patch.tanggal_lulus).toBeUndefined();
  });
});

describe('prepareState', () => {
  it('mengelompokkan siswa by NIK dan by nama ternormalisasi', () => {
    const state = prepareState(
      [
        { id: 1, nama: 'Budi Santoso', nik: '1111111111111111' },
        { id: 2, nama: 'Siti Aminah', nik: '2222222222222222' },
      ] as never[],
      [] as never[],
      [] as never[],
      [] as never[],
    );
    expect(state.byNik.get('1111111111111111')).toHaveLength(1);
    expect(state.byNama.get('budi santoso')).toHaveLength(1);
    expect(state.byNama.get('siti aminah')).toHaveLength(1);
  });

  it('tidak memetakan NIK placeholder "-" sebagai kunci pencocokan', () => {
    // Di database ada siswa dengan NIK persis "-" dan sumber memuat 11 baris
    // bertanda "-". Kalau placeholder dipetakan, semua baris itu menunjuk satu
    // orang yang sama.
    const state = prepareState(
      [{ id: 168, nama: 'Yusuf A. Rumbindi', nik: '-' }] as never[],
      [] as never[],
      [] as never[],
      [] as never[],
    );
    expect(state.byNik.has('-')).toBe(false);
    expect(state.pemilikNik.has('-')).toBe(false);
  });

  it('menyimpan peta pemilik nilai UNIQUE (nik & email)', () => {
    const state = prepareState(
      [{ id: 1, nama: 'Budi', nik: '1111111111111111', email: 'budi@contoh.id' }] as never[],
      [] as never[],
      [] as never[],
      [] as never[],
    );
    expect(state.pemilikNik.get('1111111111111111')).toBe('1');
    expect(state.pemilikEmail.get('budi@contoh.id')).toBe('1');
  });
});

describe('rencanakanPspp — identitas dan ID', () => {
  it('menyertakan siswaId pada baris yang diproses', () => {
    const { rencana } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi()],
      state: stateDasar([SISWA_A], [
        { id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: UNIV },
      ]),
    });
    expect(rencana[0].siswaId).toBe('1');
    // id beasiswa harus tetap terpisah dari id siswa
    expect(rencana[0].target.id).toBe('10');
  });

  it('menahan baris yang NIK-nya dimiliki siswa lain', () => {
    // NIK sumber milik Siti, tapi namanya Budi. NIK selalu dicek lebih dulu,
    // jadi baris ini tertahan sebagai "NIK berbeda nama" — pertentangan
    // identitas, bukan bentrok index unik.
    const { rencana, ringkas } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi({ NIK: '9999999999999999' })],
      state: stateDasar(
        [
          SISWA_A,
          { id: 2, nama: 'Siti Aminah', nik: '9999999999999999', email: 'siti@contoh.id' },
        ],
        [{ id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: UNIV }],
      ),
    });
    expect(rencana[0].aksi).toBe('ditahan');
    expect(rencana[0].alasan).toBe('nik-beda-nama');
    expect(ringkas.diproses).toBe(0);
  });

  it('menahan baris yang menulis email milik siswa lain', () => {
    // Baris ini cocok ke Budi lewat nama (NIK penanda "-"), email sumber milik
    // Siti, dan kolom email Budi di database masih kosong — jadi email itu
    // memang akan ditulis. Menulisnya melanggar index unik
    // `siswa_email_key` dan menggagalkan SELURUH transaksi impor, bukan cuma
    // baris ini.
    const { rencana, ringkas } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi({ NIK: '-', 'Email Pribadi': 'siti@contoh.id' })],
      state: stateDasar(
        [
          { ...SISWA_A, email: null },
          { id: 2, nama: 'Siti Aminah', nik: '2222222222222222', email: 'siti@contoh.id' },
        ],
        [{ id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: UNIV }],
      ),
    });
    expect(rencana[0].aksi).toBe('ditahan');
    expect(rencana[0].alasan).toBe('email-bentrok-unik');
    expect(ringkas.diproses).toBe(0);
  });

  it('tidak menahan email yang memang milik siswa itu sendiri', () => {
    // Identitas kuat (NIK cocok + nama sama) → boleh memperbarui nilai
    // nonkosong, termasuk email miliknya sendiri.
    const { rencana } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi({ 'Email Pribadi': 'budi@contoh.id' })],
      state: stateDasar([SISWA_A], [
        { id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: UNIV },
      ]),
    });
    expect(rencana[0].aksi).toBe('diproses');
    expect(rencana[0].patchSiswa.email).toBe('budi@contoh.id');
  });

  it('memproses baris bertanda "-" lewat nama tanpa salah tahan', () => {
    // Penanda "-" bukan identitas. Baris ini harus dicocokkan lewat nama.
    const { rencana } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi({ NIK: '-' })],
      state: stateDasar([SISWA_A], [
        { id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: UNIV },
      ]),
    });
    expect(rencana[0].aksi).toBe('diproses');
    expect(rencana[0].bukti).toBe('nama');
  });
});

describe('rencanakanPspp', () => {
  it('melewati baris tanpa nama dengan alasan tanpa-nama', () => {
    const { rencana, ringkas } = rencanakanPspp({
      header: HEADER,
      baris: [baris({ NIK: '1111111111111111' })],
      state: stateDasar([SISWA_A]),
    });
    expect(rencana[0].aksi).toBe('dilewati');
    expect(rencana[0].alasan).toBe('tanpa-nama');
    expect(ringkas.dilewati).toBe(1);
  });

  it('memproses baris yang NIK dan namanya sama', () => {
    const { rencana, ringkas } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi()],
      state: stateDasar([SISWA_A], [
        { id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: UNIV },
      ]),
    });
    expect(rencana[0].aksi).toBe('diproses');
    expect(rencana[0].bukti).toBe('nik');
    expect(rencana[0].target).toEqual({ id: '10', jenis: 'update' });
    expect(ringkas.diproses).toBe(1);
  });

  it('menahan baris yang NIK-nya menunjuk nama lain', () => {
    const { rencana } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi({ 'Nama Siswa': 'Siti Aminah' })],
      state: stateDasar([SISWA_A]),
    });
    expect(rencana[0].aksi).toBe('ditahan');
    expect(rencana[0].alasan).toBe('nik-beda-nama');
  });

  it('memproses baris tanpa NIK lewat nama dan hanya mengisi kolom kosong', () => {
    const { rencana } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi({ NIK: '-', 'Email Pribadi': 'baru@contoh.id' })],
      state: stateDasar([SISWA_A], [
        { id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: UNIV },
      ]),
    });
    expect(rencana[0].aksi).toBe('diproses');
    expect(rencana[0].bukti).toBe('nama');
    // email sudah ada di DB -> tidak boleh ditimpa
    expect(rencana[0].patchSiswa.email).toBeUndefined();
  });

  it('menahan baris yang namanya cocok lebih dari satu siswa', () => {
    const { rencana } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi({ NIK: '' })],
      state: stateDasar([
        { id: 1, nama: 'Budi Santoso', nik: '1111111111111111' },
        { id: 2, nama: 'budi  santoso!', nik: '2222222222222222' },
      ]),
    });
    expect(rencana[0].aksi).toBe('ditahan');
    expect(rencana[0].alasan).toBe('nama-ambigu');
  });

  it('menahan baris kedua yang memakai NIK yang sama', () => {
    const { rencana } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi(), barisBudi()],
      state: stateDasar([SISWA_A], [
        { id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: UNIV },
      ]),
    });
    expect(rencana[0].aksi).toBe('diproses');
    expect(rencana[1].aksi).toBe('ditahan');
    expect(rencana[1].alasan).toBe('nik-duplikat-sumber');
  });

  it('menahan semua baris yang memakai target beasiswa yang sama', () => {
    const { rencana } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi(), barisBudi({ NIK: '-' })],
      state: stateDasar([SISWA_A], [
        { id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: UNIV },
      ]),
    });
    expect(rencana[0].alasan).toBe('target-berulang');
    expect(rencana[1].alasan).toBe('target-berulang');
  });

  it('menahan baris yang memakai fallback jenjang', () => {
    const { rencana } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi()],
      // satu-satunya beasiswa siswa punya jenjang S1 tapi kampus berbeda,
      // sehingga hanya bisa ditemukan lewat fallback "satu beasiswa jenjang sama"
      state: stateDasar([SISWA_A], [
        { id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: 'Kampus Lain' },
      ]),
    });
    expect(rencana[0].aksi).toBe('ditahan');
    expect(rencana[0].alasan).toBe('fallback-jenjang');
  });

  it('menahan kandidat pembuatan baru', () => {
    const { rencana } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi()],
      state: stateDasar([SISWA_A]),
    });
    expect(rencana[0].aksi).toBe('ditahan');
    expect(rencana[0].alasan).toBe('kandidat-baru');
  });

  it('menahan baris yang kampusnya belum ada di master', () => {
    const { rencana } = rencanakanPspp({
      header: HEADER,
      baris: [barisBudi({ Universitas: 'Kampus Baru' })],
      state: stateDasar([SISWA_A], [
        { id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: UNIV },
      ]),
    });
    expect(rencana[0].aksi).toBe('ditahan');
    expect(rencana[0].alasan).toBe('master-belum-ada');
  });

  it('menjumlahkan hasil per baris tanpa sisa', () => {
    const { rencana, ringkas } = rencanakanPspp({
      header: HEADER,
      baris: [
        baris({ NIK: '1111111111111111' }),
        barisBudi({ 'Nama Siswa': 'Siti Aminah' }),
        barisBudi(),
      ],
      state: stateDasar([SISWA_A], [
        { id: 10, siswa_id: 1, jenjang_pendidikan: 'S1', universitas: UNIV },
      ]),
    });
    expect(ringkas.total).toBe(3);
    expect(ringkas.diproses + ringkas.ditahan + ringkas.dilewati).toBe(3);
    expect(
      rencana.every(
        (r) => r.aksi === 'diproses' || r.aksi === 'ditahan' || r.aksi === 'dilewati',
      ),
    ).toBe(true);
  });
});

