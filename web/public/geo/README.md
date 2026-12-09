# Data Peta Indonesia (GeoJSON)

Berkas `indonesia-provinsi.json` berisi outline **38 provinsi** Indonesia dalam
format GeoJSON (geometri `MultiPolygon`), dipakai globe 3D di Dashboard dan peta
datar di halaman Sebaran Siswa per Provinsi.

## Sumber

1. **34 provinsi (pra-pemekaran 2022)**
   - Repository: <https://github.com/superpikar/indonesia-geojson>
   - Berkas asli: `indonesia.geojson`
   - Data asal: peta dasar BAKOSURTANAL skala 1:250.000 (disebut via
     <http://www.info-geospasial.com/2015/10/data-shp-seluruh-indonesia.html>) dan
     growasia / Highcharts Map Data.

2. **Enam provinsi Pulau Papua (termasuk pemekaran 2022)**
   - Repository: <https://github.com/ardian28/GeoJson-Indonesia-38-Provinsi>
   - Berkas asli: `Provinsi/38 Provinsi Indonesia - Provinsi.json`
   - Batas administrasi Kemendagri, 38 provinsi.
   - Dipakai untuk: Papua, Papua Barat, Papua Tengah, Papua Selatan, Papua
     Pegunungan, Papua Barat Daya. Keenamnya mengganti outline pra-2022 dari
     sumber pertama, supaya keempat provinsi pemekaran punya polygon sendiri —
     bukan hanya gelembung di atas laut.

> Repositori sumber **tidak mencantumkan LICENSE**. Karena itu berkas ini
> dipakai dengan atribusi di UI: kaki panel globe dan keterangan di bawah peta
> Sebaran Siswa mencantumkan kedua sumber.

## Pembuatan ulang

Berkas di repo ini adalah hasil konversi, bukan salinan mentah:

- properties diringkas menjadi `{ name, slug }`,
- geometri diseragamkan ke `MultiPolygon`,
- koordinat dibulatkan ke 4 desimal (~11 meter) — detail garis pantai tetap
  utuh, ukuran berkas 291,8 KB untuk 15.695 titik,
- titik berurutan yang identik dibuang supaya path SVG tidak membengkak.

Skrip mengunduh sumber mentah bila belum ada, lalu menghapusnya setelah selesai:

```bash
cd web
node scripts/build-geojson.mjs
```

Keluaran yang diharapkan:

```
fitur: 38
titik: 15695
ukuran: 291.8 KB
papua dari Kemendagri: Papua Tengah, Papua Barat, Papua Selatan, Papua, Papua Barat Daya, Papua Pegunungan
```
