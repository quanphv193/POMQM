// Standalone "workbook": the same functions as core/excel.js, drawn in the page instead of Excel.
import { layoutReport } from '../core/layout.js';
import { fmtValue, numFmt } from '../core/format.js';
import { InputError } from '../core/errors.js';
import { computeReport, evaluate, parseRef } from './formula.js';
import { chartSvg, treeChartSvg } from './charts.js';
import { buildXlsx } from './xlsx.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const book = { sheets: [], active: null };
const root = () => document.getElementById('book');
const find = (name) => book.sheets.find((s) => s.name === name);
function uniqueName(base) {
	const taken = new Set(book.sheets.map((s) => s.name.toLowerCase())), clean = base.replace(/[\[\]:*?/\\]/g, '-').slice(0, 26);
	if (!taken.has(clean.toLowerCase())) return clean;
	for (let i = 2; ; i++) if (!taken.has(`${clean} (${i})`.toLowerCase())) return `${clean} (${i})`;
}
// What the user typed -> cell value. Both "0,95" and "0.95" are decimals; "=175/180" is calculated.
export function typed(text, fmt) {
	const s = String(text).trim();
	if (s === '') return '';
	if (s[0] === '=') { try { const v = evaluate(s.toUpperCase().replace(/(\d),(\d)/g, '$1.$2'), () => { throw new Error(); }); if (typeof v === 'number' && Number.isFinite(v)) return v; } catch { /* keep the text */ } return s; }
	if (fmt === 'text') return /^-?(0|[1-9]\d{0,14})$/.test(s) ? Number(s) : s;
	const t = s.replace(/\s/g, '').replace('−', '-');
	const pct = /^(.*)%$/.exec(t), b = pct ? pct[1] : t;
	let n = NaN;
	if (/^-?\d{1,3}(\.\d{3}){2,}(,\d+)?$/.test(b) || /^-?\d{1,3}(\.\d{3})+,\d+$/.test(b)) n = Number(b.replace(/\./g, '').replace(',', '.'));
	else if (/^-?\d{1,3}(,\d{3}){2,}(\.\d+)?$/.test(b) || /^-?\d{1,3}(,\d{3})+\.\d+$/.test(b)) n = Number(b.replace(/,/g, ''));
	else if (/^-?(\d+([.,]\d*)?|[.,]\d+)([eE][+-]?\d+)?$/.test(b)) n = Number(b.replace(',', '.'));
	return Number.isNaN(n) ? s : pct ? n / 100 : n;
}
const show = (v) => (typeof v === 'number' ? v.toLocaleString('vi-VN', { maximumFractionDigits: 6, useGrouping: Math.abs(v) >= 10000 }) : String(v ?? ''));
const plain = (v) => (typeof v === 'number' ? String(v).replace('.', ',') : String(v ?? ''));

// ---------- same interface as core/excel.js ----------
export async function createInputTable(key, base, spec) {
	const name = uniqueName(base), cols = spec.columns.map((c) => ({ ...c }));
	const s = { name, kind: 'input', key, title: spec.title, hint: spec.hint, cols, rowFormats: spec.rowFormats || {}, rows: spec.rows.map((r) => cols.map((_, i) => r[i] ?? '')), first: spec.firstInputCol ?? 1 };
	book.sheets.push(s); book.active = name; draw(); focusCell(0, s.first);
	return { sheet: name, table: name };
}
function tableFor(key) {
	const a = find(book.active);
	return a?.key === key ? a : [...book.sheets].reverse().find((s) => s.key === key);
}
export async function readInputTable(key) {
	document.activeElement?.matches?.('#book input') && document.activeElement.blur(); // commit the cell being edited
	const s = tableFor(key);
	if (!s) throw new InputError('Chưa có bảng nhập cho mô hình này. Bấm “Tạo bảng nhập” trước, rồi điền số liệu vào ô màu vàng.');
	return { table: s.name, sheet: s.name, header: s.cols.map((c) => c.label), rows: s.rows.map((r) => [...r]) };
}
export async function peekInputTable(key) { const s = tableFor(key); return s ? { sheet: s.name, rows: s.rows.length } : null; }
export async function selectInputCell(name, row, col) { if (row === null || row === undefined || !find(name)) return; book.active = name; draw(); focusCell(row, col ?? 0, true); }
export async function activateSheet(name) { if (find(name)) { book.active = name; draw(); } }
export async function writeReport(base, spec, decimals) {
	const lay = layoutReport(spec, decimals), val = computeReport(lay), name = uniqueName(base), warnings = [];
	const range = (a) => { const [p, q] = a.split(':').map(parseRef), out = []; for (let r = p.r; r <= (q || p).r; r++) for (let c = p.c; c <= (q || p).c; c++) { const v = val.get(`${r},${c}`); out.push(v instanceof Error ? '' : v ?? ''); } return out; };
	const charts = [];
	for (const ch of lay.charts) try {
		charts.push({ title: ch.title, svg: ch.kind === 'tree' ? treeChartSvg(ch.title, ch.tree) : chartSvg({ ...ch, series: ch.series.map((s) => ({ ...s, x: range(s.x || ch.x), y: range(s.values) })) }) });
	} catch (e) { warnings.push('Không vẽ được biểu đồ: ' + e.message); }
	book.sheets.push({ name, kind: 'report', lay, val, charts, fmts: spec }); book.active = name; draw();
	root().querySelector('.sheet')?.scrollTo(0, 0);
	return { sheet: name, warnings };
}
export async function preparePrint(name) { await activateSheet(name); setTimeout(() => window.print(), 100); return { landscape: false }; }

// ---------- drawing ----------
const isNumFmt = (f) => f !== 'text';
export function draw() {
	const s = find(book.active);
	root().innerHTML = `<div class="bar"><b>${esc(s ? s.name : 'Chưa có bảng')}</b><span></span>
		<button data-act="xlsx" ${s ? '' : 'disabled'}>Xuất Excel (.xlsx)</button><button data-act="print" ${s ? '' : 'disabled'}>In / lưu PDF</button></div>
		<div class="sheet">${!s ? emptyView() : s.kind === 'input' ? inputView(s) : reportView(s)}</div>
		<div class="tabs" role="tablist">${book.sheets.map((x) => `<span class="tab ${x === s ? 'on' : ''}"><button role="tab" aria-selected="${x === s}" data-tab="${esc(x.name)}">${esc(x.name)}</button><button class="x" data-close="${esc(x.name)}" title="Đóng sheet" aria-label="Đóng ${esc(x.name)}">×</button></span>`).join('')}</div>`;
}
const emptyView = () => `<div class="intro"><h1>OM/QM Lite</h1><p>Giải bài tập định lượng ngay trong trình duyệt, không cần Excel và không cần mạng.</p>
	<ol><li>Chọn mô hình ở khung bên trái, hoặc gõ tìm, ví dụ “cay quyet dinh”.</li><li>Bấm <b>Tạo bảng nhập</b>, rồi sửa số liệu trong các ô vàng. Dán được bảng chép từ Excel.</li><li>Bấm <b>Giải</b>. Kết quả và sơ đồ hiện ở đây, có thể xuất ra Excel hoặc in PDF.</li></ol>
	<p class="muted">Số thập phân gõ dấu phẩy hay dấu chấm đều được (0,95 hoặc 0.95). Ô số nhận cả phép tính, ví dụ =175/180.</p></div>`;
function inputView(s) {
	const wd = s.cols.map((c, i) => Math.min(34, Math.max(9, String(c.label).length + 2, ...s.rows.map((r) => show(r[i]).length + 2))));
	return `<h2>${esc(s.title)}</h2><p class="muted">${esc(s.hint)}</p><table class="grid"><thead><tr><th class="n"></th>${s.cols.map((c, i) => `<th><input data-h="${i}" value="${esc(c.label)}" style="width:${wd[i]}ch" aria-label="Tên cột ${i + 1}"></th>`).join('')}<th class="n"></th></tr></thead>
		<tbody>${s.rows.map((r, ri) => `<tr><td class="n">${ri + 1}</td>${r.map((v, ci) => `<td><input data-r="${ri}" data-c="${ci}" class="${isNumFmt(s.cols[ci].fmt) ? 'num' : ''}" value="${esc(show(v))}" ${s.cols[ci].list ? `list="l${ci}"` : ''} autocomplete="off" spellcheck="false" aria-label="Dòng ${ri + 1}, ${esc(s.cols[ci].label)}"></td>`).join('')}<td class="n"><button data-del="${ri}" title="Xoá dòng" aria-label="Xoá dòng ${ri + 1}">×</button></td></tr>`).join('')}</tbody></table>
		${s.cols.map((c, i) => (c.list ? `<datalist id="l${i}">${c.list.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>` : '')).join('')}
		<button class="add" data-act="row">+ Thêm dòng</button>`;
}
// number-format code (core/format.js numFmt) -> text
function text(v, code) {
	if (v instanceof Error) return '#LỖI';
	if (typeof v === 'boolean') return v ? 'ĐÚNG' : 'SAI';
	if (typeof v !== 'number') return v ?? '';
	if (code === 'General') return v.toLocaleString('vi-VN', { maximumFractionDigits: 6, useGrouping: false });
	const d = (/\.(0+)/.exec(code)?.[1] || '').length, pct = code.endsWith('%');
	return (pct ? v * 100 : v).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: code.includes(',') }) + (pct ? '%' : '');
}
function reportView(s) {
	const rows = new Map(), boxed = [];
	for (const o of s.lay.ops) {
		if (o.style === 'border') { boxed.push(o); continue; }
		o.values.forEach((r, i) => r.forEach((v, c) => { const k = o.r + i; if (!rows.has(k)) rows.set(k, new Map()); rows.get(k).set(o.c + c, { o, i, c, v }); }));
	}
	let html = '';
	for (let r = 0; r < s.lay.rows; r++) {
		const m = rows.get(r); html += '<tr>';
		if (!m) { html += `<td colspan="${s.lay.cols}">&nbsp;</td></tr>`; continue; }
		const f = m.get(0);
		if (f && ['title', 'sub', 'block'].includes(f.o.style)) { html += `<td class="${f.o.style}" colspan="${s.lay.cols}">${esc(f.v)}</td></tr>`; continue; }
		for (let c = 0; c < s.lay.cols; c++) {
			const q = m.get(c); if (!q) { html += '<td></td>'; continue; }
			const v = s.val.get(`${r},${c}`), role = q.o.style === 'body' ? (q.o.highlight ? 'hl' : q.o.roles[q.c]) : q.o.style;
			const fx = typeof q.v === 'string' && q.v[0] === '=' ? ` title="${esc(q.v)}"` : '';
			html += `<td class="${role} ${q.o.style === 'body' || q.o.style === 'header' || q.o.style === 'label' || q.c === 0 && q.o.c === 1 ? 'bx' : ''} ${typeof v === 'number' ? 'r' : ''}"${fx}>${esc(text(v, q.o.formats?.[q.i]?.[q.c] || 'General'))}</td>`;
		}
		html += '</tr>';
	}
	return `${s.charts.map((c, i) => `<figure>${c.svg}<figcaption><button data-png="${i}">Lưu ảnh (.png)</button></figcaption></figure>`).join('')}<table class="rep">${html}</table>`;
}
function focusCell(r, c, bad) { const el = root().querySelector(`[data-r="${r}"][data-c="${c}"]`); if (el) { el.focus(); if (bad) el.classList.add('bad'); } }

// ---------- events (delegated: the sheet is redrawn as a whole) ----------
function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
async function png(svg) {
	const [, w, h] = /width="([\d.]+)" height="([\d.]+)"/.exec(svg).map(Number), im = new Image(), k = 2;
	im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await im.decode();
	const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
	const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png')); return { blob, w, h };
}
const FILL = { header: '1D6B48', input: 'FFF6DD', result: 'E8F4EE' };
export async function exportXlsx() {
	const sheets = [];
	for (const s of book.sheets) {
		const cells = [], images = [];
		if (s.kind === 'input') {
			cells.push({ r: 0, c: 0, v: s.title, style: { bold: true, size: 14 } }, { r: 1, c: 0, v: s.hint, style: { italic: true, color: '5B6862' } });
			s.cols.forEach((c, i) => cells.push({ r: 3, c: i, v: c.label, style: { bold: true, fill: FILL.header, color: 'FFFFFF', border: true, center: true } }));
			s.rows.forEach((row, r) => row.forEach((v, c) => cells.push({ r: 4 + r, c, v, fmt: 'General', style: { fill: FILL.input, border: true } })));
			sheets.push({ name: s.name, cells, widths: s.cols.map((c, i) => Math.min(40, Math.max(10, String(c.label).length + 3, ...s.rows.map((r) => String(r[i]).length + 2)))), freeze: 4 });
			continue;
		}
		for (const o of s.lay.ops) if (o.values) o.values.forEach((row, i) => row.forEach((v, j) => {
			const r = o.r + i, c = o.c + j, role = o.style === 'body' ? o.roles[j] : o.style;
			const style = o.style === 'title' ? { bold: true, size: 14 } : o.style === 'sub' ? { italic: true, color: '5B6862' } : o.style === 'block' ? { bold: true, color: '1D6B48' } : o.style === 'label' ? { bold: true }
				: o.style === 'header' ? { bold: true, color: 'FFFFFF', fill: FILL.header, border: true, center: true, wrap: true } : { fill: o.highlight ? 'FCE8B2' : FILL[role], bold: o.highlight, border: o.style === 'body' };
			cells.push({ r, c, v: s.val.get(`${r},${c}`), f: typeof v === 'string' && v[0] === '=' ? v : null, fmt: o.formats?.[i]?.[j], style });
		}));
		let top = 3;
		for (const ch of s.charts) { const p = await png(ch.svg); images.push({ png: new Uint8Array(await p.blob.arrayBuffer()), w: p.w, h: p.h, r: top, c: s.lay.cols + 1, alt: ch.title }); top += Math.ceil(p.h / 20) + 2; }
		sheets.push({ name: s.name, cells, widths: s.lay.widths.map((w) => w + 3), images });
	}
	return buildXlsx(sheets);
}
export function mount() {
	const el = root();
	draw();
	el.addEventListener('click', async (e) => {
		const b = e.target.closest('button'); if (!b) return; const s = find(book.active), d = b.dataset;
		if (d.tab) { book.active = d.tab; draw(); }
		else if (d.close) { const x = find(d.close); if (x.kind === 'input' && !confirm(`Đóng bảng nhập “${x.name}”? Số liệu trong bảng sẽ mất.`)) return; const i = book.sheets.indexOf(x); book.sheets.splice(i, 1); if (book.active === x.name) book.active = book.sheets[Math.max(0, i - 1)]?.name ?? null; draw(); }
		else if (d.del) { s.rows.splice(+d.del, 1); if (!s.rows.length) s.rows.push(s.cols.map(() => '')); draw(); }
		else if (d.png) { const c = s.charts[+d.png]; save((await png(c.svg)).blob, `omqm-${s.name}-${+d.png + 1}.png`); }
		else if (d.act === 'row') { s.rows.push(s.cols.map(() => '')); draw(); focusCell(s.rows.length - 1, 0); }
		else if (d.act === 'print') window.print();
		else if (d.act === 'xlsx') { try { save(await exportXlsx(), `OMQM-Lite-${s.name}.xlsx`); } catch (err) { alert('Không xuất được: ' + err.message); } }
	});
	const at = (t) => (t.dataset?.r !== undefined ? { s: find(book.active), r: +t.dataset.r, c: +t.dataset.c } : null);
	const commit = (t) => { const p = at(t); if (p && p.s) { p.s.rows[p.r][p.c] = typed(t.value, p.s.cols[p.c].fmt); } else if (t.dataset?.h !== undefined) find(book.active).cols[+t.dataset.h].label = t.value; };
	el.addEventListener('focusin', (e) => { const p = at(e.target); if (p) { e.target.value = plain(p.s.rows[p.r][p.c]); e.target.select(); } });
	el.addEventListener('input', (e) => { e.target.classList.remove('bad'); commit(e.target); });
	el.addEventListener('focusout', (e) => { const p = at(e.target); if (p && p.s?.rows[p.r]) e.target.value = show(p.s.rows[p.r][p.c]); });
	el.addEventListener('keydown', (e) => { const p = at(e.target); if (!p || e.isComposing) return; const dy = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (dy) { e.preventDefault(); focusCell(p.r + dy, p.c); } });
	el.addEventListener('paste', (e) => {
		const p = at(e.target), t = e.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n$/, ''); if (!p || !/[\t\n]/.test(t)) return;
		e.preventDefault();
		t.split('\n').forEach((line, i) => { while (p.s.rows.length <= p.r + i) p.s.rows.push(p.s.cols.map(() => '')); line.split('\t').forEach((v, j) => { if (p.c + j < p.s.cols.length) p.s.rows[p.r + i][p.c + j] = typed(v, p.s.cols[p.c + j].fmt); }); });
		draw(); focusCell(p.r, p.c);
	});
	window.addEventListener('beforeunload', (e) => { if (book.sheets.length) e.preventDefault(); });
}
