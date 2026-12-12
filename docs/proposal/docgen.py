"""Generator DOCX minimal tanpa dependensi (OOXML murni).

Mendukung: judul, heading, paragraf, daftar butir, tabel, gambar dengan
keterangan, header/footer bernomor halaman, dan halaman sampul.
"""

from __future__ import annotations

import posixpath
import re
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree
from xml.sax.saxutils import escape

EMU_PER_CM = 360000
TWIP_PER_CM = 567
A4_W_TWIP = 11906
A4_H_TWIP = 16838
MARGIN_TWIP = 1134  # 2 cm

W_NS = (
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
    'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
)


def _run(text: str, bold: bool = False, italic: bool = False, color: str | None = None,
         size_half_points: int | None = None) -> str:
    props = []
    if bold:
        props.append('<w:b/>')
    if italic:
        props.append('<w:i/>')
    if color:
        props.append(f'<w:color w:val="{color}"/>')
    if size_half_points:
        props.append(f'<w:sz w:val="{size_half_points}"/><w:szCs w:val="{size_half_points}"/>')
    rpr = f'<w:rPr>{"".join(props)}</w:rPr>' if props else ''
    return f'<w:r>{rpr}<w:t xml:space="preserve">{escape(text)}</w:t></w:r>'


class Docx:
    def __init__(self, title: str, author: str = 'Tim PSSP'):
        self.title = title
        self.author = author
        self.body: list[str] = []
        self.media: list[tuple[str, bytes]] = []
        self.rels: list[str] = []
        self._fig_id = 1
        self._rel_id = 10
        self._sect_done = False

    # ---------- blok teks ----------

    def p(self, text: str = '', *, bold: bool = False, italic: bool = False,
          style: str | None = None, color: str | None = None, size: int | None = None,
          align: str | None = None, space_after: int | None = None) -> None:
        ppr = []
        if style:
            ppr.append(f'<w:pStyle w:val="{style}"/>')
        if space_after is not None:
            ppr.append(f'<w:spacing w:after="{space_after}"/>')
        if align:
            ppr.append(f'<w:jc w:val="{align}"/>')
        props = f'<w:pPr>{"".join(ppr)}</w:pPr>' if ppr else ''
        self.body.append(f'<w:p>{props}{_run(text, bold, italic, color, size)}</w:p>')

    def h1(self, text: str) -> None:
        self.body.append(f'<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>{_run(text)}</w:p>')

    def h2(self, text: str) -> None:
        self.body.append(f'<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr>{_run(text)}</w:p>')

    def h3(self, text: str) -> None:
        self.body.append(f'<w:p><w:pPr><w:pStyle w:val="Heading3"/></w:pPr>{_run(text)}</w:p>')

    def bullets(self, items: list[str]) -> None:
        for item in items:
            self.body.append(
                '<w:p><w:pPr><w:pStyle w:val="ListBullet"/>'
                '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr>'
                f'{_run(item)}</w:p>'
            )

    def kv(self, pairs: list[tuple[str, str]]) -> None:
        for k, v in pairs:
            self.p(f'{k}: {v}')

    def page_break(self) -> None:
        self.body.append('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')

    # ---------- tabel ----------

    def table(self, headers: list[str], rows: list[list[str]], widths_cm: list[float] | None = None,
              font: int = 18, header_fill: str = '0F3D2E') -> None:
        total_cm = sum(widths_cm) if widths_cm else 17.0
        if widths_cm is None:
            widths_cm = [total_cm / len(headers)] * len(headers)
        grid = ''.join(f'<w:gridCol w:w="{int(w * TWIP_PER_CM)}"/>' for w in widths_cm)
        border = (
            '<w:tblBorders>'
            '<w:top w:val="single" w:sz="6" w:color="B9C4BF"/>'
            '<w:left w:val="single" w:sz="6" w:color="B9C4BF"/>'
            '<w:bottom w:val="single" w:sz="6" w:color="B9C4BF"/>'
            '<w:right w:val="single" w:sz="6" w:color="B9C4BF"/>'
            '<w:insideH w:val="single" w:sz="4" w:color="D5DEDA"/>'
            '<w:insideV w:val="single" w:sz="4" w:color="D5DEDA"/>'
            '</w:tblBorders>'
        )
        tbl_pr = (
            '<w:tblPr><w:tblW w:w="5000" w:type="pct"/>' + border +
            '<w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="90" w:type="dxa"/>'
            '<w:bottom w:w="60" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar>'
            '</w:tblPr>'
        )
        out = [f'<w:tbl>{tbl_pr}<w:tblGrid>{grid}</w:tblGrid>']
        out.append('<w:tr><w:trPr><w:tblHeader/></w:trPr>')
        for i, head in enumerate(headers):
            out.append(
                f'<w:tc><w:tcPr><w:tcW w:w="{int(widths_cm[i] * TWIP_PER_CM)}" w:type="dxa"/>'
                f'<w:shd w:val="clear" w:color="auto" w:fill="{header_fill}"/></w:tcPr>'
                f'<w:p><w:pPr><w:spacing w:after="0"/></w:pPr>'
                f'<w:r><w:rPr><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="{font}"/></w:rPr>'
                f'<w:t xml:space="preserve">{escape(head)}</w:t></w:r></w:p></w:tc>'
            )
        out.append('</w:tr>')
        for row in rows:
            out.append('<w:tr>')
            for i, cell in enumerate(row):
                out.append(
                    f'<w:tc><w:tcPr><w:tcW w:w="{int(widths_cm[i] * TWIP_PER_CM)}" w:type="dxa"/></w:tcPr>'
                    f'<w:p><w:pPr><w:spacing w:after="0"/></w:pPr>'
                    f'<w:r><w:rPr><w:sz w:val="{font}"/></w:rPr><w:t xml:space="preserve">'
                    f'{escape(str(cell))}</w:t></w:r></w:p></w:tc>'
                )
            out.append('</w:tr>')
        out.append('</w:tbl>')
        self.body.append(''.join(out))
        self.body.append('<w:p><w:pPr><w:spacing w:after="120"/></w:pPr></w:p>')

    # ---------- gambar ----------

    def image(self, path: str | Path, caption: str, width_cm: float = 16.0) -> None:
        data = Path(path).read_bytes()
        name = Path(path).name
        dipakai = {n for n, _ in self.media}
        if name in dipakai:
            stem, _, ext = name.rpartition('.')
            idx = 2
            while f'{stem}-{idx}.{ext}' in dipakai:
                idx += 1
            name = f'{stem}-{idx}.{ext}'
        rid = f'rId{self._rel_id}'
        self._rel_id += 1
        self.media.append((name, data))
        self.rels.append(
            f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" '
            f'Target="media/{name}"/>'
        )
        # ukuran asli PNG
        w_px, h_px = 1440, 900
        m = re.match(rb'\x89PNG\r\n\x1a\n', data)
        if m and len(data) > 24:
            import struct
            w_px, h_px = struct.unpack('>II', data[16:24])
        cx = int(width_cm * EMU_PER_CM)
        cy = int(cx * h_px / w_px) if w_px else int(width_cm * EMU_PER_CM * 0.6)
        did = self._fig_id
        self._fig_id += 1
        self.body.append(
            '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing>'
            f'<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="{cx}" cy="{cy}"/>'
            f'<wp:docPr id="{did}" name="Gambar {did}" descr="{escape(caption)}"/>'
            '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            f'<pic:pic><pic:nvPicPr><pic:cNvPr id="{did}" name="{escape(name)}"/><pic:cNvPicPr/></pic:nvPicPr>'
            f'<pic:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
            f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>'
            '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>'
            '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
        )
        self.body.append(
            f'<w:p><w:pPr><w:pStyle w:val="Caption"/><w:jc w:val="center"/></w:pPr>{_run(caption)}</w:p>'
        )

    def callout(self, title: str, text: str) -> None:
        shade = '<w:shd w:val="clear" w:color="auto" w:fill="EAF4EF"/>'
        border = (
            '<w:pBdr><w:left w:val="single" w:sz="24" w:space="6" w:color="1F7A52"/></w:pBdr>'
        )
        self.body.append(
            '<w:p><w:pPr><w:pStyle w:val="Callout"/>'
            f'{border}<w:shd w:val="clear" w:color="auto" w:fill="EAF4EF"/></w:pPr>{_run(title, bold=True)}{_run(" — ")}{_run(text)}</w:p>'
        )

    # ---------- simpan ----------

    def save(self, out_path: str | Path) -> None:
        doc_xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            f'<w:document {W_NS}><w:body>{"".join(self.body)}'
            '<w:sectPr><w:headerReference w:type="default" r:id="rIdH1"/>'
            '<w:footerReference w:type="default" r:id="rIdF1"/>'
            f'<w:pgSz w:w="{A4_W_TWIP}" w:h="{A4_H_TWIP}"/>'
            f'<w:pgMar w:top="{MARGIN_TWIP}" w:right="{MARGIN_TWIP}" w:bottom="{MARGIN_TWIP}" '
            f'w:left="{MARGIN_TWIP}" w:header="720" w:footer="720"/>'
            '<w:cols w:space="708"/><w:docGrid w:linePitch="276"/></w:sectPr>'
            '</w:body></w:document>'
        )

        styles = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri"/>
<w:sz w:val="21"/><w:szCs w:val="21"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault>
</w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/>
<w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr>
<w:rPr><w:b/><w:color w:val="0F3D2E"/><w:sz w:val="56"/><w:szCs w:val="56"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/>
<w:rPr><w:color w:val="4B5B55"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>
<w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="2" w:color="1F7A52"/></w:pBdr>
<w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr>
<w:rPr><w:b/><w:color w:val="0F3D2E"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/>
<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr>
<w:rPr><w:b/><w:color w:val="174D3A"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/>
<w:pPr><w:keepNext/><w:spacing w:before="200" w:after="60"/><w:outlineLvl w:val="2"/></w:pPr>
<w:rPr><w:b/><w:color w:val="1F7A52"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="Caption"/><w:basedOn w:val="Normal"/>
<w:pPr><w:spacing w:before="60" w:after="200"/></w:pPr>
<w:rPr><w:i/><w:color w:val="5B6B65"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/>
<w:pPr><w:spacing w:after="60"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Callout"><w:name w:val="Callout"/><w:basedOn w:val="Normal"/>
<w:pPr><w:spacing w:before="80" w:after="160"/><w:ind w:left="170" w:right="170"/></w:pPr>
<w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
</w:styles>'''

        numbering = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/>
<w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="420" w:hanging="240"/></w:pPr>
<w:rPr><w:rFonts w:ascii="Symbol" w:hAnsi="Symbol"/></w:rPr></w:lvl></w:abstractNum>
<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
</w:numbering>'''

        header = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            f'<w:hdr {W_NS}><w:p><w:pPr><w:pBdr>'
            '<w:bottom w:val="single" w:sz="4" w:space="2" w:color="C8D3CE"/></w:pBdr>'
            '<w:jc w:val="right"/></w:pPr>'
            f'{_run(self.title, color="5B6B65", size_half_points=16)}</w:p></w:hdr>'
        )
        footer = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            f'<w:ftr {W_NS}><w:p><w:pPr><w:jc w:val="center"/></w:pPr>'
            f'{_run("Halaman ", color="5B6B65", size_half_points=16)}'
            '<w:r><w:rPr><w:sz w:val="16"/><w:color w:val="5B6B65"/></w:rPr>'
            '<w:fldChar w:fldCharType="begin"/></w:r>'
            '<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>'
            '<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>'
            f'{_run(" dari ", color="5B6B65", size_half_points=16)}'
            '<w:r><w:rPr><w:sz w:val="16"/><w:color w:val="5B6B65"/></w:rPr>'
            '<w:fldChar w:fldCharType="begin"/></w:r>'
            '<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>'
            '<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>'
            '</w:p></w:ftr>'
        )

        content_types = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Default Extension="png" ContentType="image/png"/>'
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
            '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>'
            '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
            '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
            '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
            '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
            '</Types>'
        )

        root_rels = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
            '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>'
            '</Relationships>'
        )

        doc_rels = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            '<Relationship Id="rIdN" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>'
            '<Relationship Id="rIdH1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'
            '<Relationship Id="rIdF1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'
            + ''.join(self.rels) +
            '</Relationships>'
        )

        now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        core = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
            'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" '
            'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
            f'<dc:title>{escape(self.title)}</dc:title><dc:creator>{escape(self.author)}</dc:creator>'
            f'<cp:lastModifiedBy>{escape(self.author)}</cp:lastModifiedBy>'
            f'<dcterms:created xsi:type="dcterms:W3CDTF">{now}</dcterms:created>'
            f'<dcterms:modified xsi:type="dcterms:W3CDTF">{now}</dcterms:modified>'
            '</cp:coreProperties>'
        )
        app = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">'
            '<Application>PSSP proposal builder</Application></Properties>'
        )

        out = Path(out_path)
        with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
            z.writestr('[Content_Types].xml', content_types)
            z.writestr('_rels/.rels', root_rels)
            z.writestr('word/document.xml', doc_xml)
            z.writestr('word/styles.xml', styles)
            z.writestr('word/numbering.xml', numbering)
            z.writestr('word/header1.xml', header)
            z.writestr('word/footer1.xml', footer)
            z.writestr('word/_rels/document.xml.rels', doc_rels)
            z.writestr('docProps/core.xml', core)
            z.writestr('docProps/app.xml', app)
            for name, data in self.media:
                z.writestr(f'word/media/{name}', data)
        validasi_paket(out)
        return out


CT_NS = 'http://schemas.openxmlformats.org/package/2006/content-types'


def validasi_paket(path: str | Path) -> None:
    """Tolak paket yang tidak akan terbuka di Word/LibreOffice.

    Satu part XML yang tidak well-formed (mis. atribut salah tulis di
    styles.xml) membuat aplikasi menolak seluruh berkas, jadi pemeriksaan ini
    dijalankan setiap kali proposal dibangun.
    """
    with zipfile.ZipFile(path) as z:
        nama = set(z.namelist())
        for bagian in sorted(nama):
            if bagian.endswith(('.xml', '.rels')):
                try:
                    ElementTree.fromstring(z.read(bagian))
                except ElementTree.ParseError as galat:
                    raise ValueError(
                        f'{path}: {bagian} bukan XML valid — {galat}'
                    ) from galat

        for rels in [n for n in sorted(nama) if n.endswith('.rels')]:
            dasar = posixpath.dirname(posixpath.dirname(rels))
            akar = ElementTree.fromstring(z.read(rels))
            for rel in akar:
                target = rel.get('Target')
                if not target or rel.get('TargetMode') == 'External':
                    continue
                tujuan = posixpath.normpath(posixpath.join(dasar, target)).lstrip('/')
                if tujuan not in nama:
                    raise ValueError(
                        f'{path}: {rels} menunjuk part yang tidak ada — {tujuan}'
                    )

        tipe = ElementTree.fromstring(z.read('[Content_Types].xml'))
        ekstensi = {
            el.get('Extension', '').lower()
            for el in tipe.findall(f'{{{CT_NS}}}Default')
        }
        khusus = {
            el.get('PartName', '').lstrip('/')
            for el in tipe.findall(f'{{{CT_NS}}}Override')
        }
        for bagian in sorted(nama):
            if bagian == '[Content_Types].xml':
                continue
            if bagian in khusus:
                continue
            if posixpath.splitext(bagian)[1].lstrip('.').lower() in ekstensi:
                continue
            # Nama berkas berawalan titik (mis. `_rels/.rels`) tidak punya
            # ekstensi menurut splitext, padahal ekstensinya "rels".
            nama_bagian = posixpath.basename(bagian)
            if nama_bagian.startswith('.') and nama_bagian[1:].lower() in ekstensi:
                continue
            raise ValueError(
                f'{path}: part tanpa content type — {bagian}'
            )
