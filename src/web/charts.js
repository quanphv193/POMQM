// SVG charts for the standalone version, from the same chart specs the add-in turns into Excel charts.
const W = 640, H = 340, L = 62, Rr = 16, T = 40, B = 62;
const COL = ['#1D6B48', '#C2571A', '#2F5FA8', '#8A5A00', '#7A3E8E', '#5B6862'];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (v) => v.toLocaleString('vi-VN', { maximumFractionDigits: 3 });
function ticks(lo, hi, n = 5) {
	if (!(hi > lo)) { hi = lo + 1; }
	const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw);
	const out = []; for (let v = Math.floor(lo / s) * s; v < hi + s * 0.999; v += s) out.push(Math.abs(v) < s * 1e-9 ? 0 : v); return out;
}
const isN = (v) => typeof v === 'number' && Number.isFinite(v);
// ch.series: [{ name, x: [..], y: [..], lines, markers }]
export function chartSvg(ch) {
	const pw = W - L - Rr; let h = H, body = '';
	const text = (x, y, s, a = 'middle', extra = '') => `<text x="${x}" y="${y}" text-anchor="${a}" ${extra}>${esc(s)}</text>`;
	const legend = () => { let x = L; return ch.series.map((s, i) => { const o = `<rect x="${x}" y="${h - 16}" width="10" height="10" rx="2" fill="${COL[i % COL.length]}"/>` + text(x + 14, h - 7, s.name, 'start'); x += 26 + String(s.name).length * 6.6; return o; }).join(''); };
	if (ch.kind === 'gantt') {
		const [st, du] = ch.series, n = st.y.length, rh = 24; h = T + n * rh + 34;
		const tk = ticks(0, Math.max(...st.y.map((v, i) => (+v || 0) + (+du.y[i] || 0)))), X = (v) => L + 40 + (v / tk[tk.length - 1]) * (pw - 40);
		body = tk.map((t) => `<line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${T + n * rh}" stroke="#dbe3df"/>` + text(X(t), T + n * rh + 16, nf(t))).join('') +
			st.y.map((v, i) => text(L + 32, T + i * rh + 16, String(st.x[i]).slice(0, 14), 'end') + `<rect x="${X(+v || 0)}" y="${T + i * rh + 4}" width="${Math.max(1, X(+du.y[i] || 0) - X(0))}" height="${rh - 8}" rx="3" fill="${COL[0]}"/>`).join('');
	} else {
		const ys = ch.series.flatMap((s) => s.y).filter(isN), cat = ch.kind !== 'scatter', labels = ch.series[0].x;
		let lo = Math.min(...ys), hi = Math.max(...ys); if (ch.kind === 'column' || lo > 0 && lo < hi * 0.4) lo = Math.min(0, lo);
		const ty = ticks(lo, hi), y0 = ty[0], y1 = ty[ty.length - 1], ph = h - T - B, Y = (v) => T + ph - ((v - y0) / (y1 - y0)) * ph;
		body = ty.map((t) => `<line x1="${L}" x2="${W - Rr}" y1="${Y(t)}" y2="${Y(t)}" stroke="${t === 0 ? '#5B6862' : '#dbe3df'}"/>` + text(L - 6, Y(t) + 4, nf(t), 'end')).join('');
		let X;
		if (cat) {
			const n = labels.length, bw = pw / n, every = Math.ceil(n / 14); X = (i) => L + bw * (i + 0.5);
			body += labels.map((l, i) => (i % every ? '' : text(X(i), T + ph + 16, String(isN(l) ? nf(l) : l ?? '').slice(0, 14)))).join('');
			if (ch.kind === 'column') { const k = ch.series.length, w = Math.min(46, (bw * 0.7) / k); body += ch.series.map((s, j) => s.y.map((v, i) => (isN(v) ? `<rect x="${X(i) - (k * w) / 2 + j * w}" y="${Math.min(Y(v), Y(0))}" width="${w - 2}" height="${Math.abs(Y(v) - Y(0))}" fill="${COL[j % COL.length]}"/>` : '')).join('')).join(''); body += legend(); }
		} else {
			const xs = ch.series.flatMap((s) => s.x).filter(isN), tx = ticks(Math.min(...xs), Math.max(...xs), 7); X = (v) => L + ((v - tx[0]) / (tx[tx.length - 1] - tx[0])) * pw;
			body += tx.map((t) => text(X(t), T + ph + 16, nf(t))).join('') + (ch.xTitle ? text(L + pw / 2, T + ph + 34, ch.xTitle) : '') + (ch.yTitle ? text(L, T - 8, ch.yTitle, 'start') : '');
		}
		if (ch.kind !== 'column') body += ch.series.map((s, j) => {
			const c = COL[j % COL.length]; let d = '', pen = false;
			s.y.forEach((v, i) => { const x = cat ? i : s.x[i]; if (!isN(v) || !isN(x)) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; });
			const dots = cat || s.markers ? s.y.map((v, i) => { const x = cat ? i : s.x[i]; return isN(v) && isN(x) && s.y.length < 60 ? `<circle cx="${X(x)}" cy="${Y(v)}" r="${s.markers && !cat ? 4 : 2.6}" fill="${c}"/>` : ''; }).join('') : '';
			return (s.lines !== false ? `<path d="${d}" fill="none" stroke="${c}" stroke-width="2"/>` : '') + dots;
		}).join('') + legend();
	}
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="${esc(ch.title)}" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#17201c"><rect width="${W}" height="${h}" fill="#fff"/>${text(W / 2, 20, ch.title, 'middle', 'font-size="14" font-weight="600"')}${body}</svg>`;
}

// Decision tree: squares = decisions, circles = chance nodes; the chosen branches are thick green.
export function treeChartSvg(title, t) {
	const f2 = (v) => v.toLocaleString('vi-VN', { maximumFractionDigits: 2 }), f4 = (v) => v.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
	const label = (e) => [e.name, e.prob !== null && e.prob !== undefined ? `p = ${f4(e.prob)}` : '', e.value ? f2(e.value).replace('-', '−') : ''].filter(Boolean).join(' · ');
	const CW = Math.max(170, Math.min(300, Math.max(...t.edges.map((e) => label(e).length)) * 6.4 + 44)), RH = 54, PX = 48, PY = 78, R = 12;
	const w = PX * 2 + (t.cols - 1) * CW + 20, h = PY + (t.rows - 1) * RH + 40, pos = new Map(t.nodes.map((n) => [n.id, { x: PX + n.x * CW, y: PY + n.y * RH }]));
	const edges = [...t.edges].sort((a, b) => a.best - b.best).map((e) => { const a = pos.get(e.from), b = pos.get(e.to), k = a.x + 34;
		return `<path d="M${a.x},${a.y} L${k},${b.y} L${b.x},${b.y}" fill="none" stroke="${e.best ? '#1D6B48' : '#9AA8A1'}" stroke-width="${e.best ? 3.5 : 1.3}" stroke-linejoin="round"/><text x="${k + 4}" y="${b.y - 6}" font-size="11.5" ${e.best ? 'font-weight="700" fill="#1D6B48"' : ''}>${esc(label(e))}</text>`; }).join('');
	const nodes = t.nodes.map((n) => { const { x, y } = pos.get(n.id);
		if (n.type === 'end') return `<circle cx="${x}" cy="${y}" r="4" fill="#5B6862"/>`;
		return (n.type === 'decision' ? `<rect x="${x - R}" y="${y - R}" width="${R * 2}" height="${R * 2}" rx="2" fill="#1D6B48"/>` : `<circle cx="${x}" cy="${y}" r="${R}" fill="#FFF6DD" stroke="#1D6B48" stroke-width="2"/>`) +
			`<text x="${x + 4}" y="${y + R + 15}" text-anchor="end" font-size="12.5" font-weight="700" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(f2(n.ev).replace('-', '−'))}</text>`; }).join('');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Sơ đồ cây quyết định" font-family="Segoe UI, Arial, sans-serif" fill="#17201c"><rect width="${w}" height="${h}" fill="#fff"/><text x="16" y="24" font-size="15" font-weight="600">Sơ đồ cây quyết định</text><text x="16" y="42" font-size="11" fill="#5B6862">Vuông = quyết định, tròn = ngẫu nhiên, số dưới nút = EMV, nhánh xanh đậm = lựa chọn tốt nhất</text>${edges}${nodes}</svg>`;
}
