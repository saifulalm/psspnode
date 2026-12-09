import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  KUNCI_BAHASA,
  pilihKamus,
  bahasaAwal,
  type Bahasa,
  type KunciTerjemah,
} from './kamus';

interface NilaiI18n {
  bahasa: Bahasa;
  setBahasa: (bahasa: Bahasa) => void;
  /** Terjemahkan kunci; `{nama}` diganti dari `vars`. */
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;
}

const KonteksI18n = createContext<NilaiI18n | null>(null);

/**
 * Penyedia bahasa aplikasi.
 *
 * Default Indonesia; pilihan pengguna disimpan di perangkat. `lang` pada
 * elemen `<html>` ikut diperbarui agar pembaca layar memakai pelafalan
 * bahasa yang benar.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [bahasa, setBahasaState] = useState<Bahasa>(() => bahasaAwal());

  const setBahasa = useCallback((baru: Bahasa) => {
    setBahasaState(baru);
    try {
      window.localStorage.setItem(KUNCI_BAHASA, baru);
    } catch {
      // Mode privat tanpa localStorage: pilihan berlaku sampai reload.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = bahasa;
  }, [bahasa]);

  const nilai = useMemo<NilaiI18n>(() => {
    const kamus = pilihKamus(bahasa);
    return {
      bahasa,
      setBahasa,
      t: (kunci, vars) => {
        const teks = kamus[kunci] ?? kunci;
        if (!vars) return teks;
        return teks.replace(/\{(\w+)\}/g, (utuh, nama: string) =>
          nama in vars ? String(vars[nama]) : utuh,
        );
      },
    };
  }, [bahasa, setBahasa]);

  return <KonteksI18n.Provider value={nilai}>{children}</KonteksI18n.Provider>;
}

/** Akses bahasa aktif dan fungsi terjemah. */
export function useI18n(): NilaiI18n {
  const nilai = useContext(KonteksI18n);
  if (!nilai) {
    // Komponen yang dirender di luar provider (mis. test lama) tetap
    // mendapat kalimat Indonesia, bukan crash.
    const kamus = pilihKamus('id');
    return {
      bahasa: 'id',
      setBahasa: () => undefined,
      t: (kunci, vars) => {
        const teks = kamus[kunci] ?? kunci;
        if (!vars) return teks;
        return teks.replace(/\{(\w+)\}/g, (utuh, nama: string) =>
          nama in vars ? String(vars[nama]) : utuh,
        );
      },
    };
  }
  return nilai;
}
