/**
 * Parser CSV RFC 4180 sederhana: kutip, koma, dan baris baru di dalam kutip.
 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let dalamKutip = false;

  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (dalamKutip) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          dalamKutip = false;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"') {
      dalamKutip = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\r') {
      continue;
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const BULAN = {
  januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6,
  juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12,
};

/**
 * Tanggal dari dataset: "13 Juli 2003", "Agustus 2025", atau "2025-08-01".
 * Mengembalikan null untuk nilai yang bukan tanggal (mis. "Tidak Lulus").
 */
export function parseTanggal(nilai) {
  const teks = String(nilai ?? '').trim();
  if (!teks) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(teks);
  if (iso) return new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));

  const lengkap = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(teks);
  if (lengkap && BULAN[lengkap[2].toLowerCase()]) {
    return new Date(Date.UTC(Number(lengkap[3]), BULAN[lengkap[2].toLowerCase()] - 1, Number(lengkap[1])));
  }

  const bulanTahun = /^([A-Za-z]+)\s+(\d{4})$/.exec(teks);
  if (bulanTahun && BULAN[bulanTahun[1].toLowerCase()]) {
    return new Date(Date.UTC(Number(bulanTahun[2]), BULAN[bulanTahun[1].toLowerCase()] - 1, 1));
  }
  return null;
}

/** Angka desimal dari "3.58" / "3,58" / "USD 12,500.00". */
export function parseAngka(nilai) {
  let teks = String(nilai ?? '').trim().replace(/[^\d.,-]/g, '');
  if (!teks) return null;
  if (teks.includes(',') && teks.includes('.')) teks = teks.replace(/,/g, '');
  else if (teks.includes(',')) teks = teks.replace(',', '.');
  const n = Number(teks);
  return Number.isFinite(n) ? n : null;
}

/** Kunci pencocokan nama: huruf kecil, tanpa tanda baca, spasi dirapikan. */
export function kunciNama(nama) {
  return String(nama ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
