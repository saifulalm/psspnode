/**
 * Render print preview HTML.
 *
 * Paritas dengan legacy `beasiswa/printpreview.php`: menghasilkan HTML siap
 * cetak yang memuat data beasiswa. Semua nilai di-escape supaya data yang
 * berisi karakter HTML tidak bisa menyuntikkan markup ke halaman.
 */

/** Pasangan label -> nilai untuk ditampilkan. */
export interface PrintField {
  label: string;
  value: unknown;
}

/** Escape karakter HTML. */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Render halaman print preview.
 *
 * @param title Judul dokumen (mis. "Detail Beasiswa").
 * @param fields Daftar label -> nilai.
 */
export function renderPrintPreview(title: string, fields: PrintField[]): string {
  const rows = fields
    .map(
      (field) =>
        `      <tr><th scope="row">${escapeHtml(field.label)}</th><td>${escapeHtml(
          field.value,
        )}</td></tr>`,
    )
    .join('\n');

  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>
      body { font-family: Arial, Helvetica, sans-serif; color: #1f2933; margin: 32px; }
      h1 { font-size: 20px; margin-bottom: 16px; }
      table { border-collapse: collapse; width: 100%; max-width: 900px; }
      th, td { border: 1px solid #cbd2d9; padding: 8px 10px; font-size: 13px; text-align: left; }
      th { background: #f7f9fb; width: 260px; }
      .toolbar { margin-bottom: 16px; }
      button { padding: 8px 14px; cursor: pointer; }
      @media print { .toolbar { display: none; } }
    </style>
  </head>
  <body>
    <div class="toolbar"><button type="button" onclick="window.print()">Cetak</button></div>
    <h1>${escapeHtml(title)}</h1>
    <table>
${rows}
    </table>
  </body>
</html>
`;
}
