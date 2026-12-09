import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { JENIS_KELAMIN, STATUS_BEASISWA, STATUS_SISWA } from '@pssp/shared';
import { ModernFormModal } from '../../components/modern/ModernFormModal';
import { ModernField } from '../../components/modern/ModernField';
import { ModernFileUpload } from '../../components/modern/ModernFileUpload';
import { ModernStepper, type StepperStep } from '../../components/modern/ModernStepper';
import { MODERN, MODERN_ANIM, MODERN_GRADIENT, MODERN_MOTION, MODERN_SHADOW } from '../../theme/modernTokens';
import { siswaFormSchema, type SiswaFormValues } from './siswa.schema';
import {
  KOSONG_BEASISWA,
  KOSONG_BEASISWA_KEDUA,
  beasiswaFormLengkapSchema,
  type BeasiswaFormLengkapValues,
} from '../beasiswa/beasiswa.schema';

/**
 * Modal form Peserta Beasiswa — wizard 3 langkah (redesign R12).
 *
 * Menggantikan modal legacy satu-layar (`FormModal` + `HorizontalField`).
 * Struktur mengikuti wizard legacy `app/views/partials/siswa/add.php`:
 * - Langkah 1 "Data Peserta" — biodata (identitas & lokasi),
 * - Langkah 2 "Data Beasiswa" - data akademik dan skema beasiswa,
 * - Langkah 3 "Tinjau & Simpan" — ringkasan kartu + tombol simpan.
 *
 * Kenapa langkah 1 & 2 dipisah: 37 field `beasiswa` + 10 field `siswa` =
 * 47 field. Dalam satu modal, form setinggi layar HP mustahil dinavigasi
 * tanpa menggulir panjang. Dipisah, tiap langkah muat dalam satu layar.
 *
 * PERILAKU TIDAK BERUBAH:
 * - validasi tetap zod (`siswa.schema.ts` + `beasiswa.schema.ts`),
 * - field wajib tetap ditandai bintang merah,
 * - radio "Pria"/"Wanita" tetap dipakai (parity legacy),
 * - onSubmit menerima gabungan nilai peserta + beasiswa.
 */

/** Props SiswaFormModal. */
export interface SiswaFormModalProps {
  /** Modal terbuka? */
  open: boolean;
  /**
   * Data yang diedit — `null` berarti mode create.
   *
   * `beasiswa` berisi nilai langkah "Data Beasiswa" — dipakai saat
   * mengedit peserta yang sudah punya barunorma beasiswa.
   */
  initialValues?: (Partial<SiswaFormValues> & {
    id?: number;
    beasiswa?: Partial<BeasiswaFormLengkapValues>;
  }) | null;
  /** Submit sedang berjalan. */
  busy?: boolean;
  /** Pesan galat dari server (opsional). */
  error?: string;
  /**
   * Form disubmit.
   *
   * Nilai yang dikirim = nilai peserta + nilai beasiswa (kelompok 1) +
   * kelompok jenjang kedua (prefiks `kedua_`) + berkas foto bila ada.
   */
  onSubmit: (values: PesertaFormValues) => void;
  /** Modal ditutup. */
  onClose: () => void;
}

/**
 * Nilai gabungan yang dikirim ke pemanggil.
 *
 * `nama_siswa` diisi dari `nama` peserta supaya baris `beasiswa` punya
 * snapshot nama yang bisa dicari tanpa join.
 *
 * R13 menambah dua hal:
 * - `__fotoFile` — berkas foto yang dipilih pengguna. TIDAK dikirim lewat
 *   JSON; pemanggil mengunggahkannya lewat `POST /api/uploads/siswa/:id/photo`
 *   SETELAH baris `siswa` dibuat (butuh id yang belum ada saat create).
 * - kelompok field `kedua_*` — jenjang kedua (S1 → S2) untuk peserta yang
 *   sama. Lihat `beasiswa.schema.ts`.
 */
export type PesertaFormValues = SiswaFormValues &
  BeasiswaFormLengkapValues & {
    /** Berkas foto profil yang dipilih (jika ada). */
    __fotoFile?: File | null;
    /** Kelompok jenjang kedua — prefiks `kedua_`. */
    [key: `kedua_${string}`]: string | undefined;
  };

/** Nilai default form peserta. */
const DEFAULT_SISWA: SiswaFormValues = {
  nama: '',
  nik: '',
  jkelamin: undefined,
  email: '',
  notelp: '',
  provinsi: '',
  kabkota: '',
  alamat: '',
  profilephoto: '',
  dientry_oleh: '',
};

/** Langkah-langkah wizard. */
const LANGKAH: StepperStep[] = [
  { label: 'Data Peserta', hint: 'Identitas & lokasi', icon: 'person' },
  { label: 'Data Beasiswa', hint: 'Akademik & beasiswa', icon: 'school' },
  { label: 'Tinjau & Simpan', hint: 'Periksa sebelum disimpan', icon: 'done_all' },
];

/**
 * Modal wizard peserta beasiswa.
 *
 * @param props Props modal.
 */
export function SiswaFormModal({
  open,
  initialValues,
  busy = false,
  error,
  onSubmit,
  onClose,
}: SiswaFormModalProps) {
  // Langkah aktif: 0 = Data Peserta, 1 = Data Beasiswa, 2 = Tinjau.
  const [langkah, setLangkah] = useState(0);

  const {
    control,
    handleSubmit,
    reset,
    getValues,
    formState: { errors },
  } = useForm<SiswaFormValues>({
    resolver: zodResolver(siswaFormSchema),
    defaultValues: DEFAULT_SISWA,
    mode: 'onBlur',
  });

  // Form terpisah untuk data beasiswa — validasinya tidak boleh menggagalkan
  // langkah 1, dan sebaliknya.
  //
  // R13: skemanya `beasiswaFormLengkapSchema` — menambah kelompok field
  // `kedua_*` (jenjang kedua S1 → S2) untuk peserta yang sama.
  const {
    control: controlBeasiswa,
    trigger: triggerBeasiswa,
    getValues: getValuesBeasiswa,
    reset: resetBeasiswa,
    setValue: setValueBeasiswa,
    formState: { errors: errorsBeasiswa },
  } = useForm<BeasiswaFormLengkapValues>({
    resolver: zodResolver(beasiswaFormLengkapSchema),
    defaultValues: { ...KOSONG_BEASISWA, ...KOSONG_BEASISWA_KEDUA },
    mode: 'onBlur',
  });

  /**
   * Berkas foto profil yang dipilih pengguna (R13).
   *
   * Disimpan di state LOKAL (bukan di form RHF) karena `File` tak bisa
   * diserialisasi ke JSON — pemanggil yang mengunggahkannya lewat
   * `POST /api/uploads/siswa/:id/photo` setelah baris `siswa` dibuat.
   */
  const [fotoFile, setFotoFile] = useState<File | null>(null);

  /**
   * Mode jenjang ganda aktif? (R13)
   *
   * Saat aktif, langkah "Data Beasiswa" menampilkan blok kedua dengan
   * kelompok field `kedua_*`.
   */
  const [jenjangGanda, setJenjangGanda] = useState(false);

  // Reset form setiap kali modal dibuka dengan data baru.
  useEffect(() => {
    if (open) {
      reset({ ...DEFAULT_SISWA, ...(initialValues ?? {}) });
      resetBeasiswa({
        ...KOSONG_BEASISWA,
        ...KOSONG_BEASISWA_KEDUA,
        ...(initialValues?.beasiswa ?? {}),
      });
      setLangkah(0);
      // Berkas foto & mode jenjang ganda direset — modal yang dibuka
      // ulang tak boleh mewarisi pilihan dari pemakaian sebelumnya.
      setFotoFile(null);
      setJenjangGanda(false);
    }
  }, [open, initialValues, reset, resetBeasiswa]);

  const judul = useMemo(
    () =>
      initialValues?.id
        ? 'Form Edit Peserta Beasiswa'
        : 'Form Tambah Peserta Beasiswa',
    [initialValues],
  );

  /**
   * Pindah ke langkah berikutnya.
   *
   * Validasi langkah BERJALAN sebelum pindah — pengguna tidak boleh
   * melewati langkah yang belum lengkap (bukan seperti wizard legacy yang
   * mengizinkan free navigation).
   */
  /**
   * Pindah ke langkah berikutnya — validasi HANYA untuk langkah yang
   * sedang aktif.
   *
   * Penting: validasi langkah 1 hanya memeriksa biodata. Kalau seluruh
   * form beasiswa ikut divalidasi, pengguna tak bisa pernah masuk ke
   * langkah 2 (field beasiswa memang belum diisi saat itu).
   */
  const lanjut = handleSubmit(async (nilaiPeserta) => {
    if (langkah === 0) {
      // Nama peserta otomatis menjadi nama siswa pada tabel `beasiswa`
      // (snapshot). Tanpa ini, langkah 2 akan menolak form karena
      // `nama_siswa` kosong — padahal pengguna tak pernah diminta
      // mengisinya.
      setValueBeasiswa('nama_siswa', nilaiPeserta.nama);
      setLangkah(1);
      return;
    }

    // Langkah 1 → 2: baru sekarang data beasiswa divalidasi.
    const valid = await triggerBeasiswa();
    if (valid) {
      setLangkah(2);
    }
  });

  /** Kembali ke langkah sebelumnya. */
  function kembali() {
    setLangkah((sekarang) => Math.max(sekarang - 1, 0));
  }

  /**
   * Pindah ke langkah "Tinjau & Simpan".
   *
   * Di titik ini seluruh data beasiswa divalidasi — field wajib yang
   * kosong akan ditunjuk di layar (tidak pindah langkah).
   */
  const tinjau = async () => {
    // `trigger` memvalidasi seluruh form beasiswa dan mengembalikan true
    // bila valid. Alternatif `handleSubmit` (RHF) mengembalikan boolean
    // sinkron, bukan Promise — awaited-nya tidak berguna.
    const valid = await triggerBeasiswa();
    if (valid) {
      setLangkah(2);
    }
  };

  /**
   * Pengguna memilih berkas foto (R13).
   *
   * Berkas disimpan di state lokal; kolom `profilephoto` dikosongkan
   * supaya form tak mengirim URL lama bersamaan dengan berkas baru.
   *
   * @param file Berkas yang dipilih.
   */
  function pilihFoto(file: File) {
    setFotoFile(file);
    reset({ ...getValues(), profilephoto: '' });
  }

  /**
   * Pengguna menghapus foto (R13).
   *
   * Menghapus pilihan berkas SEBELUMNYA yang sudah tersimpan di server
   * (path relatif) maupun berkas yang baru dipilih.
   */
  function hapusFoto() {
    setFotoFile(null);
    reset({ ...getValues(), profilephoto: '' });
  }

  /**
   * Submit gabungan.
   *
   * Nilai peserta & beasiswa digabung; `nama_siswa` disalin dari `nama`
   * supaya tabel `beasiswa` punya snapshot nama.
   *
   * Bila validasi gagal, pengguna dikembalikan ke langkah yang memuat
   * field bermasalah — bukan dibiarkan menebak di mana errornya.
   */
  const submitGabungan = handleSubmit(async (nilaiPeserta) => {
    // Snapshot kolom yang bisa diisi otomatis dari data peserta.
    if (!nilaiPeserta.nama.trim()) {
      setLangkah(0);
      return;
    }
    setValueBeasiswa('nama_siswa', nilaiPeserta.nama);
    if (!nilaiPeserta.provinsi.trim()) {
      setValueBeasiswa('provinsi', '');
    }

    const valid = await triggerBeasiswa();
    if (!valid) {
      // Ada field beasiswa yang bermasalah → arahkan ke langkah 2 supaya
      // pesan error langsung terlihat di dekat field-nya.
      setLangkah(1);
      return;
    }

    const nilaiBeasiswa = getValuesBeasiswa();
    onSubmit({
      ...nilaiPeserta,
      ...nilaiBeasiswa,
      nama_siswa: nilaiBeasiswa.nama_siswa || nilaiPeserta.nama,
      provinsi: nilaiBeasiswa.provinsi || nilaiPeserta.provinsi,
      nik: nilaiBeasiswa.nik || nilaiPeserta.nik,
      jenis_kelamin: nilaiBeasiswa.jenis_kelamin || nilaiPeserta.jkelamin,
      // Berkas foto(selected) dibawa ke pemanggil — diunggah lewat endpoint
      // upload SETELAH baris `siswa` dibuat (butuh id yang belum ada).
      __fotoFile: fotoFile,
      // Kalau ada berkas foto, kolom `profilephoto` tak perlu lagi berisi
      // URL — path relatifnya akan diisi server setelah upload.
      profilephoto: fotoFile ? '' : nilaiPeserta.profilephoto,
    } as PesertaFormValues);
  });

  return (
    <ModernFormModal
      open={open}
      title={judul}
      subtitle="Lengkapi data peserta penerima beasiswa secara bertahap"
      busy={busy}
      error={error}
      onSubmit={submitGabungan}
      onClose={onClose}
      maxWidth="md"
      footerExtra={
        <Typography
          component="span"
          sx={{ fontSize: '0.75rem', color: MODERN.textMuted, display: { xs: 'none', sm: 'block' } }}
        >
          Langkah {langkah + 1} dari {LANGKAH.length}
        </Typography>
      }
      secondaryAction={
        langkah > 0 ? (
          <Button
            type="button"
            onClick={kembali}
            disabled={busy}
            color="inherit"
            startIcon={
              <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
                arrow_back
              </span>
            }
            sx={{
              color: MODERN.textMuted,
              borderRadius: `${MODERN.radius.control}px`,
            }}
          >
            Kembali
          </Button>
        ) : null
      }
    >
      <ModernStepper steps={LANGKAH} active={langkah} onStepClick={setLangkah} />

      {error ? (
        <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
          {error}
        </Alert>
      ) : null}

      <Box
        key={langkah}
        sx={{
          animation: `${MODERN_ANIM.fadeUp} ${MODERN_MOTION.base} ${MODERN_MOTION.easeOut} both`,
        }}
      >
        {langkah === 0 ? (
          <PanelPeserta
            control={control}
            errors={errors}
            nilaiProfilephoto={getValues('profilephoto') ?? ''}
            namaFotoTerpilih={fotoFile?.name ?? null}
            busy={busy}
            onPilihFoto={pilihFoto}
            onHapusFoto={hapusFoto}
            onLanjut={lanjut}
          />
        ) : null}

        {langkah === 1 ? (
          <PanelBeasiswa
            control={controlBeasiswa}
            errors={errorsBeasiswa}
            jenjangGanda={jenjangGanda}
            onToggleJenjangGanda={setJenjangGanda}
            onTinjau={tinjau}
          />
        ) : null}

        {langkah === 2 ? (
          <PanelTinjau
            control={control}
            controlBeasiswa={controlBeasiswa}
            jenjangGanda={jenjangGanda}
            onKembali={kembali}
          />
        ) : null}
      </Box>
    </ModernFormModal>
  );
}


/* ========================================================================
 * PANEL 1 — Data Peserta
 * ===================================================================== */

/** Props PanelPeserta. */
interface PanelPesertaProps {
  /** Kontrol react-hook-form untuk nilai peserta. */
  control: ReturnType<typeof useForm<SiswaFormValues>>['control'];
  /** Error validasi per field. */
  errors: Record<string, { message?: string } | undefined>;
  /** Nilai `profilephoto` saat ini (path relatif atau URL absolut). */
  nilaiProfilephoto: string;
  /** Nama berkas foto yang dipilih pengguna (bila ada). */
  namaFotoTerpilih: string | null;
  /** Submit sedang berjalan? */
  busy?: boolean;
  /** Pengguna memilih berkas foto. */
  onPilihFoto: (file: File) => void;
  /** Pengguna menghapus foto. */
  onHapusFoto: () => void;
  /** Dipanggil saat pengguna menekan tombol "Lanjut". */
  onLanjut: () => void;
}

/**
 * Langkah 1 — biodata peserta.
 *
 * Field dibagi dua kartu: "Identitas" dan "Lokasi & Alamat".
 * Pemisahan ini membuat form 10 field terbaca sebagai dua blok pendek,
 * bukan satu daftar panjang.
 *
 * @param props Props panel.
 */
function PanelPeserta({
  control,
  errors,
  nilaiProfilephoto,
  namaFotoTerpilih,
  busy = false,
  onPilihFoto,
  onHapusFoto,
  onLanjut,
}: PanelPesertaProps) {
  return (
    <Box sx={{ display: 'grid', gap: '16px' }}>
      <KartuBagian judul="Identitas" ikon="label" deskripsi="Data dasar peserta penerima beasiswa">
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(210px, 1fr))' },
            gap: '14px',
          }}
        >
          <ModernField htmlFor="field-nama" label="Nama" required>
            <Controller
              control={control}
              name="nama"
              render={({ field }) => (
                <TextField
                  id="field-nama"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.nama)}
                  helperText={errors.nama?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-nik" label="NIK">
            <Controller
              control={control}
              name="nik"
              render={({ field }) => (
                <TextField
                  id="field-nik"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.nik)}
                  helperText={errors.nik?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-jkelamin" label="Jenis Kelamin">
            <Controller
              control={control}
              name="jkelamin"
              render={({ field }) => (
                <RadioGroup
                  id="field-jkelamin"
                  row
                  value={field.value ?? ''}
                  onChange={(event) => field.onChange(event.target.value)}
                  onBlur={field.onBlur}
                >
                  {JENIS_KELAMIN.map((nilai) => (
                    <FormControlLabel
                      key={nilai}
                      value={nilai}
                      control={<Radio size="small" />}
                      label={nilai}
                      sx={{ fontSize: '0.875rem' }}
                    />
                  ))}
                </RadioGroup>
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-email" label="Email" required>
            <Controller
              control={control}
              name="email"
              render={({ field }) => (
                <TextField
                  id="field-email"
                  type="email"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.email)}
                  helperText={errors.email?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-notelp" label="No. Telp">
            <Controller
              control={control}
              name="notelp"
              render={({ field }) => (
                <TextField
                  id="field-notelp"
                  type="tel"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.notelp)}
                  helperText={errors.notelp?.message}
                />
              )}
            />
          </ModernField>

          {/*
           * Upload foto profil (R13).
           *
           * Area unggah ditangani komponen `ModernFileUpload` — berkas
           * disimpan di state LOKAL modal (`fotoFile`), bukan di form RHF,
           * karena `File` tak bisa diserialisasi ke JSON. Pemanggil yang
           * mengunggahkannya setelah baris `siswa` dibuat.
           *
           * Kolom URL di bawah tetap ada sebagai FALLBACK — data legacy
           * bisa berisi URL absolut yang tak berasal dari unggahan.
           */}
          <Box sx={{ gridColumn: { xs: 'span 1', sm: 'span 2' }, minWidth: 0 }}>
            <ModernFileUpload
              label="Photo Profil"
              name="profilephoto"
              value={nilaiProfilephoto || null}
              fileName={namaFotoTerpilih}
              busy={busy}
              onSelect={(file) => onPilihFoto(file)}
              onClear={onHapusFoto}
            />
          </Box>

          <ModernField htmlFor="field-profilephoto" label="Atau tautan URL foto">
            <Controller
              control={control}
              name="profilephoto"
              render={({ field }) => (
                <TextField
                  id="field-profilephoto"
                  fullWidth
                  size="small"
                  placeholder="https://…"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.profilephoto)}
                  helperText={
                    errors.profilephoto?.message ??
                    'Kosongkan bila foto diunggah lewat tombol di atas.'
                  }
                  disabled={Boolean(namaFotoTerpilih)}
                />
              )}
            />
          </ModernField>
        </Box>
      </KartuBagian>

      <KartuBagian judul="Lokasi & Alamat" ikon="location_on" deskripsi="Wilayah domisili peserta">
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(210px, 1fr))' },
            gap: '14px',
          }}
        >
          <ModernField htmlFor="field-provinsi" label="Provinsi" required>
            <Controller
              control={control}
              name="provinsi"
              render={({ field }) => (
                <TextField
                  id="field-provinsi"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.provinsi)}
                  helperText={errors.provinsi?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-kabkota" label="Kab/Kota">
            <Controller
              control={control}
              name="kabkota"
              render={({ field }) => (
                <TextField
                  id="field-kabkota"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.kabkota)}
                  helperText={errors.kabkota?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-alamat" label="Alamat" span={2}>
            <Controller
              control={control}
              name="alamat"
              render={({ field }) => (
                <TextField
                  id="field-alamat"
                  fullWidth
                  size="small"
                  multiline
                  minRows={3}
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.alamat)}
                  helperText={errors.alamat?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-dientry_oleh" label="Dientry Oleh" span={2}>
            <Controller
              control={control}
              name="dientry_oleh"
              render={({ field }) => (
                <TextField
                  id="field-dientry_oleh"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.dientry_oleh)}
                  helperText={errors.dientry_oleh?.message}
                />
              )}
            />
          </ModernField>
        </Box>
      </KartuBagian>

      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: '4px' }}>
        <Button
          type="button"
          variant="contained"
          onClick={onLanjut}
          disableElevation
          endIcon={
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
              arrow_forward
            </span>
          }
          sx={{
            background: MODERN.primary,
            borderRadius: `${MODERN.radius.control}px`,
            px: '20px',
            '&:hover': { background: MODERN.primaryDark },
          }}
        >
          Lanjut
        </Button>
      </Box>
    </Box>
  );
}


/* ========================================================================
 * PANEL 2 — Data Beasiswa
 * ===================================================================== */

/** Props PanelBeasiswa. */
interface PanelBeasiswaProps {
  /** Kontrol react-hook-form untuk nilai beasiswa. */
  control: ReturnType<typeof useForm<BeasiswaFormLengkapValues>>['control'];
  /** Error validasi per field. */
  errors: Record<string, { message?: string } | undefined>;
  /** Mode jenjang ganda aktif? (R13) */
  jenjangGanda: boolean;
  /** Toggle mode jenjang ganda. */
  onToggleJenjangGanda: (aktif: boolean) => void;
  /** Dipanggil saat pengguna menekan tombol "Tinjau". */
  onTinjau: () => void;
}

/**
 * Langkah 2 — data akademik & skema beasiswa.
 *
 * Field dibagi empat kartu sesuai kelompok legacy:
 * Akademik, Status, Keuangan, dan Administrasi. Field yang WAJIB
 * (bintang merah) adalah: nama siswa, status siswa, universitas, negara,
 * negara bagian, jurusan, dan jenjang pendidikan.
 *
 * R13 menambah mode **JENJANG GANDA**: checkbox "Tambah jenjang kedua"
 * memunculkan blok field tambahan (prefiks `kedua_`) untuk peserta yang
 * sama — S1 lalu S2. Tabel `beasiswa` punya FK `siswa_id` TANPA UNIQUE,
 * jadi satu peserta memang boleh punya dua baris.
 *
 * @param props Props panel.
 */
function PanelBeasiswa({
  control,
  errors,
  jenjangGanda,
  onToggleJenjangGanda,
  onTinjau,
}: PanelBeasiswaProps) {
  return (
    <Box sx={{ display: 'grid', gap: '16px' }}>
      <KartuBagian judul="Akademik" ikon="school" deskripsi="Perguruan tinggi & program studi">
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(210px, 1fr))' }, gap: '14px' }}>
          <ModernField htmlFor="field-nama_siswa" label="Nama Siswa" required>
            <Controller
              control={control}
              name="nama_siswa"
              render={({ field }) => (
                <TextField
                  id="field-nama_siswa"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.nama_siswa)}
                  helperText={errors.nama_siswa?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-universitas" label="Universitas" required>
            <Controller
              control={control}
              name="universitas"
              render={({ field }) => (
                <TextField
                  id="field-universitas"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.universitas)}
                  helperText={errors.universitas?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-jurusan" label="Jurusan" required>
            <Controller
              control={control}
              name="jurusan"
              render={({ field }) => (
                <TextField
                  id="field-jurusan"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.jurusan)}
                  helperText={errors.jurusan?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-jenjang_pendidikan" label="Jenjang Pendidikan" required>
            <Controller
              control={control}
              name="jenjang_pendidikan"
              render={({ field }) => (
                <TextField
                  id="field-jenjang_pendidikan"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.jenjang_pendidikan)}
                  helperText={errors.jenjang_pendidikan?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-ipk" label="IPK" hint="Nilai 0 - 4">
            <Controller
              control={control}
              name="ipk"
              render={({ field }) => (
                <TextField
                  id="field-ipk"
                  fullWidth
                  size="small"
                  type="number"
                  inputProps={{ min: 0, max: 4, step: 0.01, 'aria-label': 'IPK' }}
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.ipk)}
                  helperText={errors.ipk?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-ip_semester_terakhir" label="IPK Semester Terakhir">
            <Controller
              control={control}
              name="ip_semester_terakhir"
              render={({ field }) => (
                <TextField
                  id="field-ip_semester_terakhir"
                  fullWidth
                  size="small"
                  type="number"
                  inputProps={{ min: 0, max: 4, step: 0.01 }}
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.ip_semester_terakhir)}
                  helperText={errors.ip_semester_terakhir?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-informasi_periode_ipk" label="Periode IPK">
            <Controller
              control={control}
              name="informasi_periode_ipk"
              render={({ field }) => (
                <TextField
                  id="field-informasi_periode_ipk"
                  fullWidth
                  size="small"
                  placeholder="Contoh: Semester 3 - 2025"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.informasi_periode_ipk)}
                  helperText={errors.informasi_periode_ipk?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-rekomendasi" label="Rekomendasi">
            <Controller
              control={control}
              name="rekomendasi"
              render={({ field }) => (
                <TextField
                  id="field-rekomendasi"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.rekomendasi)}
                  helperText={errors.rekomendasi?.message}
                />
              )}
            />
          </ModernField>
        </Box>
      </KartuBagian>

      <KartuBagian judul="Lokasi Studi & Status" ikon="public" deskripsi="Negara tujuan & status penerima">
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(210px, 1fr))' }, gap: '14px' }}>
          <ModernField htmlFor="field-negara" label="Negara" required>
            <Controller
              control={control}
              name="negara"
              render={({ field }) => (
                <TextField
                  id="field-negara"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.negara)}
                  helperText={errors.negara?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-negara_bagian" label="Negara Bagian" required>
            <Controller
              control={control}
              name="negara_bagian"
              render={({ field }) => (
                <TextField
                  id="field-negara_bagian"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.negara_bagian)}
                  helperText={errors.negara_bagian?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-status_siswa" label="Status Siswa" required>
            <Controller
              control={control}
              name="status_siswa"
              render={({ field }) => (
                <TextField
                  id="field-status_siswa"
                  fullWidth
                  size="small"
                  select
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.status_siswa)}
                  helperText={errors.status_siswa?.message}
                >
                  <MenuItem value="">—</MenuItem>
                  {STATUS_SISWA.map((nilai) => (
                    <MenuItem key={nilai} value={nilai}>
                      {nilai}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-status_beasiswa" label="Status Beasiswa">
            <Controller
              control={control}
              name="status_beasiswa"
              render={({ field }) => (
                <TextField
                  id="field-status_beasiswa"
                  fullWidth
                  size="small"
                  select
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.status_beasiswa)}
                  helperText={errors.status_beasiswa?.message}
                >
                  <MenuItem value="">—</MenuItem>
                  {STATUS_BEASISWA.map((nilai) => (
                    <MenuItem key={nilai} value={nilai}>
                      {nilai}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-status_universitas" label="Status Universitas">
            <Controller
              control={control}
              name="status_universitas"
              render={({ field }) => (
                <TextField
                  id="field-status_universitas"
                  fullWidth
                  size="small"
                  select
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.status_universitas)}
                  helperText={errors.status_universitas?.message}
                >
                  <MenuItem value="">—</MenuItem>
                  <MenuItem value="Aktif">Aktif</MenuItem>
                  <MenuItem value="Tidak Aktif">Tidak Aktif</MenuItem>
                </TextField>
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-kelulusan_tepat_waktu" label="Kelulusan Tepat Waktu">
            <Controller
              control={control}
              name="kelulusan_tepat_waktu"
              render={({ field }) => (
                <TextField
                  id="field-kelulusan_tepat_waktu"
                  fullWidth
                  size="small"
                  select
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.kelulusan_tepat_waktu)}
                  helperText={errors.kelulusan_tepat_waktu?.message}
                >
                  <MenuItem value="">—</MenuItem>
                  <MenuItem value="Ya">Ya</MenuItem>
                  <MenuItem value="Tidak">Tidak</MenuItem>
                </TextField>
              )}
            />
          </ModernField>
        </Box>
      </KartuBagian>

      <KartuBagian judul="Periode & Keuangan" ikon="account_balance_wallet" deskripsi="Tahun beasiswa dan biaya">
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(210px, 1fr))' }, gap: '14px' }}>
          <ModernField htmlFor="field-tahun_dimulai_beasiswa" label="Tahun Mulai Beasiswa">
            <Controller
              control={control}
              name="tahun_dimulai_beasiswa"
              render={({ field }) => (
                <TextField
                  id="field-tahun_dimulai_beasiswa"
                  fullWidth
                  size="small"
                  type="number"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.tahun_dimulai_beasiswa)}
                  helperText={errors.tahun_dimulai_beasiswa?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-tahun_akhir_beasiswa" label="Tahun Akhir Beasiswa">
            <Controller
              control={control}
              name="tahun_akhir_beasiswa"
              render={({ field }) => (
                <TextField
                  id="field-tahun_akhir_beasiswa"
                  fullWidth
                  size="small"
                  type="number"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.tahun_akhir_beasiswa)}
                  helperText={errors.tahun_akhir_beasiswa?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-estimasi_kelulusan" label="Estimasi Kelulusan">
            <Controller
              control={control}
              name="estimasi_kelulusan"
              render={({ field }) => (
                <TextField
                  id="field-estimasi_kelulusan"
                  fullWidth
                  size="small"
                  type="number"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.estimasi_kelulusan)}
                  helperText={errors.estimasi_kelulusan?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-mata_uang" label="Mata Uang">
            <Controller
              control={control}
              name="mata_uang"
              render={({ field }) => (
                <TextField
                  id="field-mata_uang"
                  fullWidth
                  size="small"
                  placeholder="Contoh: USD"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.mata_uang)}
                  helperText={errors.mata_uang?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-biaya_hidup" label="Biaya Hidup">
            <Controller
              control={control}
              name="biaya_hidup"
              render={({ field }) => (
                <TextField
                  id="field-biaya_hidup"
                  fullWidth
                  size="small"
                  type="number"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.biaya_hidup)}
                  helperText={errors.biaya_hidup?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-realisasi_biayahidup" label="Realisasi Biaya Hidup">
            <Controller
              control={control}
              name="realisasi_biayahidup"
              render={({ field }) => (
                <TextField
                  id="field-realisasi_biayahidup"
                  fullWidth
                  size="small"
                  type="number"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.realisasi_biayahidup)}
                  helperText={errors.realisasi_biayahidup?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-biaya_pendidikan" label="Biaya Pendidikan">
            <Controller
              control={control}
              name="biaya_pendidikan"
              render={({ field }) => (
                <TextField
                  id="field-biaya_pendidikan"
                  fullWidth
                  size="small"
                  type="number"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.biaya_pendidikan)}
                  helperText={errors.biaya_pendidikan?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-realisasi_biayapendidikan" label="Realisasi Biaya Pendidikan">
            <Controller
              control={control}
              name="realisasi_biayapendidikan"
              render={({ field }) => (
                <TextField
                  id="field-realisasi_biayapendidikan"
                  fullWidth
                  size="small"
                  type="number"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.realisasi_biayapendidikan)}
                  helperText={errors.realisasi_biayapendidikan?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-tunggakan" label="Tunggakan">
            <Controller
              control={control}
              name="tunggakan"
              render={({ field }) => (
                <TextField
                  id="field-tunggakan"
                  fullWidth
                  size="small"
                  type="number"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.tunggakan)}
                  helperText={errors.tunggakan?.message}
                />
              )}
            />
          </ModernField>
        </Box>
      </KartuBagian>

      <KartuBagian judul="Administrasi" ikon="book" deskripsi="Dokumen, rekening & catatan">
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(210px, 1fr))' }, gap: '14px' }}>
          <ModernField htmlFor="field-norek_siswa" label="Rekening Siswa">
            <Controller
              control={control}
              name="norek_siswa"
              render={({ field }) => (
                <TextField
                  id="field-norek_siswa"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.norek_siswa)}
                  helperText={errors.norek_siswa?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-norek_universitas" label="Rekening Universitas">
            <Controller
              control={control}
              name="norek_universitas"
              render={({ field }) => (
                <TextField
                  id="field-norek_universitas"
                  fullWidth
                  size="small"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.norek_universitas)}
                  helperText={errors.norek_universitas?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-website_universitas" label="Website Universitas">
            <Controller
              control={control}
              name="website_universitas"
              render={({ field }) => (
                <TextField
                  id="field-website_universitas"
                  fullWidth
                  size="small"
                  placeholder="https://"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.website_universitas)}
                  helperText={errors.website_universitas?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-email_akademik" label="Email Akademik">
            <Controller
              control={control}
              name="email_akademik"
              render={({ field }) => (
                <TextField
                  id="field-email_akademik"
                  fullWidth
                  size="small"
                  type="email"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.email_akademik)}
                  helperText={errors.email_akademik?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-tanggal_release_transkrip" label="Release Transkrip" hint="Format: YYYY-MM-DD">
            <Controller
              control={control}
              name="tanggal_release_transkrip"
              render={({ field }) => (
                <TextField
                  id="field-tanggal_release_transkrip"
                  fullWidth
                  size="small"
                  placeholder="2026-05-01"
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.tanggal_release_transkrip)}
                  helperText={errors.tanggal_release_transkrip?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-catatan_evaluasi_transkrip_khs" label="Evaluasi Transkrip KHS" span={2}>
            <Controller
              control={control}
              name="catatan_evaluasi_transkrip_khs"
              render={({ field }) => (
                <TextField
                  id="field-catatan_evaluasi_transkrip_khs"
                  fullWidth
                  size="small"
                  multiline
                  minRows={2}
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.catatan_evaluasi_transkrip_khs)}
                  helperText={errors.catatan_evaluasi_transkrip_khs?.message}
                />
              )}
            />
          </ModernField>

          <ModernField htmlFor="field-keterangan" label="Keterangan" span={2}>
            <Controller
              control={control}
              name="keterangan"
              render={({ field }) => (
                <TextField
                  id="field-keterangan"
                  fullWidth
                  size="small"
                  multiline
                  minRows={2}
                  value={field.value ?? ''}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={Boolean(errors.keterangan)}
                  helperText={errors.keterangan?.message}
                />
              )}
            />
          </ModernField>
        </Box>
      </KartuBagian>

      {/*
       * MODE JENJANG GANDA (R13)
       *
       * Checkbox mengaktifkan kelompok field `kedua_*` — untuk peserta
       * yang melanjutkan studi, mis. S1 → S2. Karena tabel `beasiswa`
       * punya FK `siswa_id` TANPA constraint UNIQUE, dua baris untuk satu
       * peserta memang sah.
       *
       * Blok ini dibuat sebagai KARTU TERPISAH (bukan disembunyikan di
       * dalam kartu "Akademik") supaya pengguna jelas sedang mengisi
       * data untuk jenjang yang BERBEDA.
       */}
      <Box
        sx={{
          background: MODERN.surface,
          border: `1px solid ${jenjangGanda ? MODERN.primary : MODERN.border}`,
          borderRadius: `${MODERN.radius.card}px`,
          boxShadow: jenjangGanda ? MODERN_SHADOW.md : MODERN_SHADOW.sm,
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            px: '14px',
            py: '10px',
            background: jenjangGanda ? MODERN.primaryLight : MODERN_GRADIENT.neutralSoft,
            borderBottom: `1px solid ${MODERN.border}`,
          }}
        >
          <Box
            sx={{
              width: 28,
              height: 28,
              borderRadius: '8px',
              background: MODERN.surface,
              color: MODERN.primary,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: MODERN_SHADOW.sm,
            }}
          >
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 17 }}>
              school
            </span>
          </Box>
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography
              component="h3"
              sx={{ fontSize: '0.875rem', fontWeight: 700, color: MODERN.text, lineHeight: 1.3 }}
            >
              Jenjang Kedua
            </Typography>
            <Typography component="p" sx={{ fontSize: '0.6875rem', color: MODERN.textMuted }}>
              Opsional — untuk peserta yang melanjutkan ke jenjang berikutnya
            </Typography>
          </Box>
          <FormControlLabel
            control={
              <Switch
                checked={jenjangGanda}
                onChange={(event) => onToggleJenjangGanda(event.target.checked)}
                size="small"
                slotProps={{ input: { 'aria-label': 'Tambah jenjang kedua' } }}
              />
            }
            label="Tambah jenjang kedua"
            sx={{
              fontSize: '0.8125rem',
              color: MODERN.textTable,
              marginRight: 0,
              flexShrink: 0,
            }}
          />
        </Box>

        {jenjangGanda ? (
          <Box sx={{ p: '14px', display: 'grid', gap: '14px' }}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(210px, 1fr))' },
                gap: '14px',
              }}
            >
              <ModernField htmlFor="field-kedua_universitas" label="Universitas">
                <Controller
                  control={control}
                  name="kedua_universitas"
                  render={({ field }) => (
                    <TextField
                      id="field-kedua_universitas"
                      fullWidth
                      size="small"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      error={Boolean(errors.kedua_universitas)}
                      helperText={errors.kedua_universitas?.message}
                    />
                  )}
                />
              </ModernField>

              <ModernField htmlFor="field-kedua_jurusan" label="Jurusan">
                <Controller
                  control={control}
                  name="kedua_jurusan"
                  render={({ field }) => (
                    <TextField
                      id="field-kedua_jurusan"
                      fullWidth
                      size="small"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      error={Boolean(errors.kedua_jurusan)}
                      helperText={errors.kedua_jurusan?.message}
                    />
                  )}
                />
              </ModernField>

              <ModernField htmlFor="field-kedua_jenjang_pendidikan" label="Jenjang Pendidikan">
                <Controller
                  control={control}
                  name="kedua_jenjang_pendidikan"
                  render={({ field }) => (
                    <TextField
                      id="field-kedua_jenjang_pendidikan"
                      fullWidth
                      size="small"
                      placeholder="S2"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      error={Boolean(errors.kedua_jenjang_pendidikan)}
                      helperText={errors.kedua_jenjang_pendidikan?.message}
                    />
                  )}
                />
              </ModernField>

              <ModernField htmlFor="field-kedua_negara" label="Negara">
                <Controller
                  control={control}
                  name="kedua_negara"
                  render={({ field }) => (
                    <TextField
                      id="field-kedua_negara"
                      fullWidth
                      size="small"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      error={Boolean(errors.kedua_negara)}
                      helperText={errors.kedua_negara?.message}
                    />
                  )}
                />
              </ModernField>

              <ModernField htmlFor="field-kedua_negara_bagian" label="Negara Bagian">
                <Controller
                  control={control}
                  name="kedua_negara_bagian"
                  render={({ field }) => (
                    <TextField
                      id="field-kedua_negara_bagian"
                      fullWidth
                      size="small"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      error={Boolean(errors.kedua_negara_bagian)}
                      helperText={errors.kedua_negara_bagian?.message}
                    />
                  )}
                />
              </ModernField>

              <ModernField htmlFor="field-kedua_ipk" label="IPK" hint="Nilai 0 - 4">
                <Controller
                  control={control}
                  name="kedua_ipk"
                  render={({ field }) => (
                    <TextField
                      id="field-kedua_ipk"
                      fullWidth
                      size="small"
                      type="number"
                      inputProps={{ min: 0, max: 4, step: 0.01, 'aria-label': 'IPK jenjang kedua' }}
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      error={Boolean(errors.kedua_ipk)}
                      helperText={errors.kedua_ipk?.message}
                    />
                  )}
                />
              </ModernField>

              <ModernField htmlFor="field-kedua_tahun_dimulai_beasiswa" label="Tahun Mulai">
                <Controller
                  control={control}
                  name="kedua_tahun_dimulai_beasiswa"
                  render={({ field }) => (
                    <TextField
                      id="field-kedua_tahun_dimulai_beasiswa"
                      fullWidth
                      size="small"
                      type="number"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      error={Boolean(errors.kedua_tahun_dimulai_beasiswa)}
                      helperText={errors.kedua_tahun_dimulai_beasiswa?.message}
                    />
                  )}
                />
              </ModernField>

              <ModernField htmlFor="field-kedua_tahun_akhir_beasiswa" label="Tahun Akhir">
                <Controller
                  control={control}
                  name="kedua_tahun_akhir_beasiswa"
                  render={({ field }) => (
                    <TextField
                      id="field-kedua_tahun_akhir_beasiswa"
                      fullWidth
                      size="small"
                      type="number"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      error={Boolean(errors.kedua_tahun_akhir_beasiswa)}
                      helperText={errors.kedua_tahun_akhir_beasiswa?.message}
                    />
                  )}
                />
              </ModernField>

              <ModernField htmlFor="field-kedua_status_beasiswa" label="Status Beasiswa">
                <Controller
                  control={control}
                  name="kedua_status_beasiswa"
                  render={({ field }) => (
                    <TextField
                      id="field-kedua_status_beasiswa"
                      fullWidth
                      size="small"
                      select
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      error={Boolean(errors.kedua_status_beasiswa)}
                      helperText={errors.kedua_status_beasiswa?.message}
                    >
                      <MenuItem value="">—</MenuItem>
                      {STATUS_BEASISWA.map((nilai) => (
                        <MenuItem key={nilai} value={nilai}>
                          {nilai}
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />
              </ModernField>
            </Box>
          </Box>
        ) : null}
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: '4px' }}>
        <Button
          type="button"
          variant="contained"
          onClick={onTinjau}
          disableElevation
          endIcon={
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
              arrow_forward
            </span>
          }
          sx={{
            background: MODERN.primary,
            borderRadius: `${MODERN.radius.control}px`,
            px: '20px',
            '&:hover': { background: MODERN.primaryDark },
          }}
        >
          Tinjau
        </Button>
      </Box>
    </Box>
  );
}


/* ========================================================================
 * PANEL 3 — Tinjau & Simpan
 * ===================================================================== */

/** Props PanelTinjau. */
interface PanelTinjauProps {
  /** Kontrol form peserta. */
  control: ReturnType<typeof useForm<SiswaFormValues>>['control'];
  /** Kontrol form beasiswa. */
  controlBeasiswa: ReturnType<typeof useForm<BeasiswaFormLengkapValues>>['control'];
  /** Mode jenjang ganda aktif? (R13) */
  jenjangGanda: boolean;
  /** Dipanggil saat pengguna menekan "Kembali". */
  onKembali: () => void;
}

/**
 * Langkah 3 — ringkasan sebelum disimpan.
 *
 * Menampilkan kembali data yang sudah diisi sebagai KARTU RINGKAS, bukan
 * form. Ini memberi keuntungan: pengguna bisa memeriksa tanpa perlu menggulir 37 field.
 * Nilai kosong ditandai "—" (bukan disembunyikan) supaya tidak ada
 * field yang terlewat diam-diam.
 *
 * @param props Props panel.
 */
function PanelTinjau({ control, controlBeasiswa, jenjangGanda, onKembali }: PanelTinjauProps) {
  // Ambil nilai terkini dari kedua form (mode onChange supaya selalu sinkron).
  const nilaiPeserta = useWatch({ control }) as SiswaFormValues;
  const nilaiBeasiswa = useWatch({ control: controlBeasiswa }) as BeasiswaFormLengkapValues;

  const ringkasanPeserta = [
    { label: 'Nama', nilai: nilaiPeserta?.nama },
    { label: 'NIK', nilai: nilaiPeserta?.nik },
    { label: 'Jenis Kelamin', nilai: nilaiPeserta?.jkelamin },
    { label: 'Email', nilai: nilaiPeserta?.email },
    { label: 'No. Telp', nilai: nilaiPeserta?.notelp },
    { label: 'Provinsi', nilai: nilaiPeserta?.provinsi },
    { label: 'Kab/Kota', nilai: nilaiPeserta?.kabkota },
    { label: 'Alamat', nilai: nilaiPeserta?.alamat },
  ];

  const ringkasanBeasiswa = [
    { label: 'Nama Siswa', nilai: nilaiBeasiswa?.nama_siswa },
    { label: 'Universitas', nilai: nilaiBeasiswa?.universitas },
    { label: 'Jurusan', nilai: nilaiBeasiswa?.jurusan },
    { label: 'Jenjang', nilai: nilaiBeasiswa?.jenjang_pendidikan },
    { label: 'Negara', nilai: nilaiBeasiswa?.negara },
    { label: 'Negara Bagian', nilai: nilaiBeasiswa?.negara_bagian },
    { label: 'Status Siswa', nilai: nilaiBeasiswa?.status_siswa },
    { label: 'Status Beasiswa', nilai: nilaiBeasiswa?.status_beasiswa },
    { label: 'IPK', nilai: nilaiBeasiswa?.ipk },
    { label: 'Mulai', nilai: nilaiBeasiswa?.tahun_dimulai_beasiswa },
    { label: 'Akhir', nilai: nilaiBeasiswa?.tahun_akhir_beasiswa },
    { label: 'Email Akademik', nilai: nilaiBeasiswa?.email_akademik },
  ];

  /**
   * Ringkasan kelompok jenjang kedua (R13).
   *
   * Hanya ditampilkan bila mode jenjang ganda aktif DAN ada isinya —
   * supaya pengguna tak melihat kartu kosong yang tak bermakna.
   */
  const ringkasanJenjangKedua = [
    { label: 'Universitas', nilai: nilaiBeasiswa?.kedua_universitas },
    { label: 'Jurusan', nilai: nilaiBeasiswa?.kedua_jurusan },
    { label: 'Jenjang', nilai: nilaiBeasiswa?.kedua_jenjang_pendidikan },
    { label: 'Negara', nilai: nilaiBeasiswa?.kedua_negara },
    { label: 'Negara Bagian', nilai: nilaiBeasiswa?.kedua_negara_bagian },
    { label: 'Status Beasiswa', nilai: nilaiBeasiswa?.kedua_status_beasiswa },
    { label: 'IPK', nilai: nilaiBeasiswa?.kedua_ipk },
    { label: 'Mulai', nilai: nilaiBeasiswa?.kedua_tahun_dimulai_beasiswa },
    { label: 'Akhir', nilai: nilaiBeasiswa?.kedua_tahun_akhir_beasiswa },
  ];

  const adaIsianJenjangKedua = ringkasanJenjangKedua.some(
    (item) => typeof item.nilai === 'string' && item.nilai.trim() !== '',
  );

  return (
    <Box sx={{ display: 'grid', gap: '16px' }}>
      <KartuBagian judul="Data Peserta" ikon="person" deskripsi="Ringkasan identitas peserta">
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(200px, 1fr))' }, gap: '12px' }}>
          {ringkasanPeserta.map((item) => (
            <RingkasanBaris key={item.label} label={item.label} nilai={item.nilai} />
          ))}
        </Box>
      </KartuBagian>

      <KartuBagian judul="Data Beasiswa" ikon="school" deskripsi="Ringkasan program studi & beasiswa">
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(200px, 1fr))' }, gap: '12px' }}>
          {ringkasanBeasiswa.map((item) => (
            <RingkasanBaris key={item.label} label={item.label} nilai={item.nilai} />
          ))}
        </Box>
      </KartuBagian>

      {/* Ringkasan jenjang kedua (R13) — dua baris `beasiswa` untuk satu peserta. */}
      {jenjangGanda && adaIsianJenjangKedua ? (
        <KartuBagian
          judul="Data Beasiswa — Jenjang Kedua"
          ikon="school"
          deskripsi="Ringkasan jenjang lanjutan (mis. S1 → S2)"
        >
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(auto-fit, minmax(200px, 1fr))' }, gap: '12px' }}>
            {ringkasanJenjangKedua.map((item) => (
              <RingkasanBaris key={item.label} label={item.label} nilai={item.nilai} />
            ))}
          </Box>
        </KartuBagian>
      ) : null}

      <Alert severity="info" icon={false} sx={{ borderRadius: `${MODERN.radius.card}px`, fontSize: '0.8125rem' }}>
        <strong>Periksa kembali data sebelum menyimpan.</strong> Data peserta dan data beasiswa
        disimpan bersama dalam satu transaksi — bila ada field wajib yang kosong, sistem akan
        menolak dan menunjuk field yang bermasalah.
        {jenjangGanda && adaIsianJenjangKedua ? (
          <>
            {' '}
            Data jenjang kedua akan disimpan sebagai baris terpisah untuk peserta yang sama.
          </>
        ) : null}
      </Alert>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <Button
          type="button"
          color="inherit"
          onClick={onKembali}
          startIcon={
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
              arrow_back
            </span>
          }
          sx={{ color: MODERN.textMuted, borderRadius: `${MODERN.radius.control}px` }}
        >
          Kembali
        </Button>
      </Box>
    </Box>
  );
}

/**
 * Baris ringkasan (label kecil di atas nilai).
 *
 * @param props Props baris.
 */
function RingkasanBaris({ label, nilai }: { label: string; nilai?: string | null }) {
  const kosong = nilai === null || nilai === undefined || nilai === '';

  return (
    <Box
      sx={{
        p: '10px 12px',
        borderRadius: `${MODERN.radius.control}px`,
        background: MODERN.surfaceMuted,
        border: `1px solid ${MODERN.rowDivider}`,
        minWidth: 0,
      }}
    >
      <Typography component="span" sx={{ display: 'block', fontSize: '0.6875rem', color: MODERN.textMuted }}>
        {label}
      </Typography>
      <Typography
        component="span"
        sx={{
          display: 'block',
          fontSize: '0.875rem',
          fontWeight: 600,
          color: kosong ? MODERN.textMuted : MODERN.text,
          wordBreak: 'break-word',
          lineHeight: 1.4,
        }}
      >
        {kosong ? '—' : nilai}
      </Typography>
    </Box>
  );
}

/* ========================================================================
 * KARTU BAGIAN — pembungkus tiap kelompok field
 * ===================================================================== */

/** Props KartuBagian. */
interface KartuBagianProps {
  /** Judul kartu. */
  judul: string;
  /** Deskripsi singkat di bawah judul. */
  deskripsi?: string;
  /** Ikon Material (nama ligature). */
  ikon: string;
  /** Isi kartu. */
  children: ReactNode;
}

/**
 * Kartu pembungkus kelompok field — memberi tampilan "ada kartu" pada form.
 *
 * Header memakai gradasi lembut + ikon agar tiap kelompok terasa terpisah,
 * dan isi kartu memakai grid `auto-fit` supaya kolom mengikuti lebar
 * container (tidak meluber di layar sempit).
 *
 * @param props Props kartu.
 */
function KartuBagian({ judul, deskripsi, ikon, children }: KartuBagianProps) {
  return (
    <Box
      sx={{
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN.radius.card}px`,
        boxShadow: MODERN_SHADOW.sm,
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          px: '14px',
          py: '10px',
          background: MODERN_GRADIENT.primarySoft,
          borderBottom: `1px solid ${MODERN.border}`,
        }}
      >
        <Box
          sx={{
            width: 28,
            height: 28,
            borderRadius: '8px',
            background: MODERN.surface,
            color: MODERN.primary,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: MODERN_SHADOW.sm,
          }}
        >
          <span className="material-icons" aria-hidden="true" style={{ fontSize: 17 }}>
            {ikon}
          </span>
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography
            component="h3"
            sx={{ fontSize: '0.875rem', fontWeight: 700, color: MODERN.text, lineHeight: 1.3 }}
          >
            {judul}
          </Typography>
          {deskripsi ? (
            <Typography component="p" sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, lineHeight: 1.3 }}>
              {deskripsi}
            </Typography>
          ) : null}
        </Box>
      </Box>

      <Box sx={{ p: { xs: '12px', sm: '14px' } }}>{children}</Box>
    </Box>
  );
}
