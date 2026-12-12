import { describe, it, expect } from 'vitest';
import { PETA_PSSP, PETA_SISWA, normalKepalaHeader, petaIndeks } from '../../scripts/lib/peta-kolom.mjs';
import { patchUntuk, rencanakanSiswa } from '../../scripts/lib/impor-siswa.mjs';

describe('normalKepalaHeader', () => {
  it('menyamakan huruf besar, tanda baca, dan spasi ganda', () => {
    expect(normalKepalaHeader('  No. Telp  ')).toBe('no telp');
    expect(normalKepalaHeader('Kab/Kota')).toBe('kab kota');
  });
});

describe('petaIndeks', () => {
  it('memetakan kolom lewat nama walau urutannya berubah', () => {
    const header = ['Universitas', 'Nama Siswa', 'Jenjang Pendidikan', 'NIK', 'Jurusan'];
    const { indeks } = petaIndeks(header, PETA_PSSP);
    expect(indeks.nama).toBe(1);
    expect(indeks.universitas).toBe(0);
    expect(indeks.jenjang).toBe(2);
    expect(indeks.jurusan).toBe(4);
    expect(indeks.nik).toBe(3);
  });

  it('menerima alias kolom', () => {
    const header = ['Nama Siswa', 'NIK', 'Jenjang Pendidikan', 'Universitas', 'Jurusan', 'No. Telp', 'Kab/Kota'];
    const { indeks } = petaIndeks(header, PETA_SISWA);
    expect(indeks.notelp).toBe(5);
    expect(indeks.kabkota).toBe(6);
  });

  it('memakai posisi cadangan lalu mencatatnya', () => {
    const header = ['Nama Siswa', 'NIK', 'Jenjang Pendidikan', 'Universitas', 'Jurusan'];
    const { indeks, dariPosisi } = petaIndeks(header, PETA_PSSP);
    expect(indeks.ipk).toBe(22);
    expect(dariPosisi).toContain('IPK');
  });

  it('melempar galat bila kolom wajib tidak ada', () => {
    const peta = [{ kunci: 'nama', kolom: 'Nama Siswa', wajib: true }];
    expect(() => petaIndeks(['Nama'], peta)).toThrow(/Nama Siswa/);
  });
});

describe('rencanakanSiswa', () => {
  const header = [
    'siswa_id', 'Nama Siswa', 'NIK', 'Jenis Kelamin', 'Tanggal Lahir', 'Email Pribadi',
    'Email Akademik', 'Nomor Telepon', 'Asal Daerah', 'Provinsi', 'Alamat',
  ];
  const baris = [
    ['151', 'Godelva Trumbay', '9106012011010001', 'Wanita', '2003-04-17', 'godelva@example.ac.id',
      'S1', '+62 812-3456-7890', 'Kabupaten Jayapura', 'Papua', 'Jl. Sentani  No. 4'],
    ['152', 'Tanpa Alamat', '', '', '', 'bukan-email', 'S2', '12', '', '', ''],
  ];

  it('menghasilkan patch lengkap dan melewati kolom jenjang yang salah label', () => {
    const { rencana, statistik } = rencanakanSiswa(header, baris);
    const p = rencana[0].patch;
    expect(p.kabkota).toBe('Kabupaten Jayapura');
    expect(p.notelp).toBe('+62 812-3456-7890');
    expect(p.alamat).toBe('Jl. Sentani No. 4');
    expect(p.jkelamin).toBe('Wanita');
    expect(p.email).toBe('godelva@example.ac.id');
    expect(p).not.toHaveProperty('email_akademik');
    expect(statistik.get('alamat').terisi).toBe(1);
  });

  it('menolak email/telepon tidak valid dan menghitung kekosongan', () => {
    const { rencana, statistik } = rencanakanSiswa(header, baris);
    expect(rencana[1].patch).not.toHaveProperty('email');
    expect(rencana[1].patch).not.toHaveProperty('notelp');
    expect(statistik.get('email').tidakValid).toBe(1);
    expect(statistik.get('alamat').kosong).toBe(1);
    expect(rencana[1].kunciId).toBe('152');
  });

  it('melewati baris tanpa kunci sama sekali', () => {
    const { rencana } = rencanakanSiswa(header, [['', '', '', '', '', '', '', '', '', '', '']]);
    expect(rencana).toHaveLength(0);
  });
});

describe('patchUntuk', () => {
  it('hanya mengisi kolom yang masih kosong', () => {
    const lama = { kabkota: '', notelp: null, alamat: 'Jl. Lama' };
    const patch = { kabkota: 'Kota Jayapura', notelp: '0812', alamat: 'Jl. Baru' };
    expect(patchUntuk(lama, patch)).toEqual({ kabkota: 'Kota Jayapura', notelp: '0812' });
  });

  it('menimpa bila diminta', () => {
    expect(patchUntuk({ alamat: 'Jl. Lama' }, { alamat: 'Jl. Baru' }, true)).toEqual({ alamat: 'Jl. Baru' });
  });
});
