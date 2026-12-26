// Minimal .xlsx writer (no dependencies): values, live formulas with cached results, basic styling, PNG pictures.
import { colLetter } from '../core/format.js';
const X = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NEW_FN = /\b(F\.DIST\.RT|T\.DIST\.2T|T\.INV\.2T|NORM\.S\.DIST|NORM\.S\.INV|NORM\.DIST|NORM\.INV|BINOM\.DIST|POISSON\.DIST|EXPON\.DIST|QUARTILE\.INC|VAR\.S|VAR\.P|STDEV\.S|STDEV\.P)\(/g;
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files) { // stored (uncompressed) zip
	const enc = new TextEncoder(), parts = [], dir = []; let off = 0;
	const put = (arr, sig, f, extra) => { const h = new DataView(new ArrayBuffer(extra ? 46 : 30)); let p = 0; const u16 = (v) => { h.setUint16(p, v, true); p += 2; }, u32 = (v) => { h.setUint32(p, v, true); p += 4; };
		u32(sig); if (extra) u16(20); u16(20); u16(0x800); u16(0); u16(0); u16(0x5a21); u32(f.crc); u32(f.data.length); u32(f.data.length); u16(f.name.length); u16(0);
		if (extra) { u16(0); u16(0); u16(0); u32(0); u32(f.off); } arr.push(new Uint8Array(h.buffer), f.name); return h.byteLength + f.name.length; };
	for (const [name, d] of files) { const f = { name: enc.encode(name), data: typeof d === 'string' ? enc.encode(d) : d, off }; f.crc = crc(f.data); off += put(parts, 0x04034b50, f, false) + f.data.length; parts.push(f.data); f.h = f; dir.push(f); }
	const cd = []; let size = 0; for (const f of dir) size += put(cd, 0x02014b50, f, true);
	const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, dir.length, true); e.setUint16(10, dir.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
	return new Blob([...parts, ...cd, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
// sheets: [{ name, cells: [{ r, c, v, f, fmt, style: { bold, italic, size, color, fill, border, center, wrap } }], widths, freeze, images: [{ png: Uint8Array, w, h, r, c }] }]
export function buildXlsx(sheets) {
	const fonts = ['<font><sz val="11"/><name val="Calibri"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], fmts = [], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>'];
	const idx = (a, s) => { const i = a.indexOf(s); return i < 0 ? a.push(s) - 1 : i; };
	const xf = (fmt, s = {}) => {
		const fo = idx(fonts, `<font>${s.bold ? '<b/>' : ''}${s.italic ? '<i/>' : ''}<sz val="${s.size || 11}"/>${s.color ? `<color rgb="FF${s.color}"/>` : ''}<name val="Calibri"/></font>`);
		const fi = s.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/></patternFill></fill>`) : 0;
		const nf = !fmt || fmt === 'General' ? 0 : 164 + idx(fmts, fmt);
		return idx(xfs, `<xf numFmtId="${nf}" fontId="${fo}" fillId="${fi}" borderId="${s.border ? 1 : 0}" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${s.center || s.wrap ? ` applyAlignment="1"><alignment${s.center ? ' horizontal="center" vertical="center"' : ''}${s.wrap ? ' wrapText="1"' : ''}/></xf>` : '/>'}`);
	};
	const cell = (q) => {
		const ref = colLetter(q.c) + (q.r + 1), s = xf(q.fmt, q.style), v = q.v instanceof Error ? '' : q.v;
		if (q.f) {
			const f = X(q.f.slice(1).replace(NEW_FN, '_xlfn.$1('));
			const arr = /MMULT\(/.test(q.f) || (/ABS\([^()]*:/.test(q.f) && !/^=SUMPRODUCT/.test(q.f)); // needs array evaluation in older Excel
			return `<c r="${ref}" s="${s}"${typeof v === 'string' ? ' t="str"' : typeof v === 'boolean' ? ' t="b"' : ''}><f${arr ? ` t="array" ref="${ref}"` : ''}>${f}</f><v>${typeof v === 'boolean' ? +v : X(v)}</v></c>`;
		}
		if (typeof v === 'number') return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
		return v === '' || v === null || v === undefined ? `<c r="${ref}" s="${s}"/>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
	};
	const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
	const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PK = 'http://schemas.openxmlformats.org/package/2006';
	const rels = (l) => `${H}<Relationships xmlns="${PK}/relationships">${l.map(([t, u], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${t}" Target="${u}"/>`).join('')}</Relationships>`;
	const files = [], types = []; let pic = 0;
	sheets.forEach((s, i) => {
		const n = i + 1, rows = new Map();
		for (const q of s.cells) { if (!rows.has(q.r)) rows.set(q.r, new Map()); rows.get(q.r).set(q.c, q); }
		const body = [...rows].sort((a, b) => a[0] - b[0]).map(([r, m]) => `<row r="${r + 1}">${[...m].sort((a, b) => a[0] - b[0]).map(([, q]) => cell(q)).join('')}</row>`).join('');
		const img = s.images || [];
		files.push([`xl/worksheets/sheet${n}.xml`, `${H}<worksheet ${NS}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"${i === 0 ? ' tabSelected="1"' : ''}>${s.freeze ? `<pane ySplit="${s.freeze}" topLeftCell="A${s.freeze + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><cols>${s.widths.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData><pageSetup paperSize="9" orientation="${s.widths.length > 7 || img.length ? 'landscape' : 'portrait'}" fitToHeight="0"/>${img.length ? '<drawing r:id="rId1"/>' : ''}</worksheet>`]);
		types.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
		if (!img.length) return;
		files.push([`xl/worksheets/_rels/sheet${n}.xml.rels`, rels([['drawing', `../drawings/drawing${n}.xml`]])]);
		types.push(`<Override PartName="/xl/drawings/drawing${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
		const names = img.map((g) => { const f = `image${++pic}.png`; files.push([`xl/media/${f}`, g.png]); return f; });
		files.push([`xl/drawings/_rels/drawing${n}.xml.rels`, rels(names.map((f) => ['image', '../media/' + f]))]);
		files.push([`xl/drawings/drawing${n}.xml`, `${H}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${img.map((g, k) => `<xdr:oneCellAnchor><xdr:from><xdr:col>${g.c}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${g.r}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round(g.w * 9525)}" cy="${Math.round(g.h * 9525)}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${k + 2}" name="Hinh ${k + 1}" descr="${X(g.alt || '')}"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="${REL}" r:embed="rId${k + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(g.w * 9525)}" cy="${Math.round(g.h * 9525)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`).join('')}</xdr:wsDr>`]);
	});
	const line = ['left', 'right', 'top', 'bottom'].map((e) => `<${e} style="thin"><color rgb="FFC9D6CF"/></${e}>`).join('');
	files.unshift(
		['[Content_Types].xml', `${H}<Types xmlns="${PK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${types.join('')}</Types>`],
		['_rels/.rels', rels([['officeDocument', 'xl/workbook.xml']])],
		['xl/workbook.xml', `${H}<workbook ${NS}><sheets>${sheets.map((s, i) => `<sheet name="${X(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="171027" fullCalcOnLoad="1"/></workbook>`],
		['xl/_rels/workbook.xml.rels', rels([...sheets.map((_, i) => ['worksheet', `worksheets/sheet${i + 1}.xml`]), ['styles', 'styles.xml']])],
		['xl/styles.xml', `${H}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${fmts.length ? `<numFmts count="${fmts.length}">${fmts.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${X(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${line}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs></styleSheet>`]);
	return zip(files);
}
