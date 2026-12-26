// Small Excel-formula evaluator for the standalone version: just the functions the reports use.
// evaluate(formula, getCell) -> number | string | boolean. Ranges and array constants are 2-D arrays.
const E = (m) => { throw new Error(m); };
function lex(s) {
	const out = []; let i = 0;
	const re = /\s*(?:("(?:[^"]|"")*")|(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|(\$?[A-Z]{1,3}\$?\d+)(?![A-Za-z0-9_.(])|([A-Z][A-Z0-9.]*)(?=\()|(TRUE|FALSE)|(<=|>=|<>|[-+*\/^&=<>(),:%{};]))/y;
	while (i < s.length) {
		re.lastIndex = i; const m = re.exec(s);
		if (!m) { if (!s.slice(i).trim()) break; E('Cú pháp: ' + s.slice(i, i + 20)); }
		i = re.lastIndex;
		if (m[1] !== undefined) out.push({ t: 'v', v: m[1].slice(1, -1).replace(/""/g, '"') });
		else if (m[2] !== undefined) out.push({ t: 'v', v: +m[2] });
		else if (m[3]) out.push({ t: 'ref', v: m[3].replace(/\$/g, '') });
		else if (m[4]) out.push({ t: 'fn', v: m[4] });
		else if (m[5]) out.push({ t: 'v', v: m[5] === 'TRUE' });
		else out.push({ t: 'op', v: m[6] });
	}
	return out;
}
export function parseRef(a) {
	const m = /^([A-Z]+)(\d+)$/.exec(a.replace(/\$/g, '')); let c = 0;
	for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64;
	return { r: +m[2] - 1, c: c - 1 };
}
const isA = Array.isArray;
const first = (v) => (isA(v) ? v[0][0] : v);
const num = (v) => { v = first(v); if (v === '' || v === null || v === undefined) return 0; if (typeof v === 'boolean') return +v; if (typeof v === 'number') return v; const n = Number(v); return Number.isNaN(n) ? E('#VALUE!') : n; };
const flat = (args) => args.flatMap((a) => (isA(a) ? a.flat() : [a]));
const nums = (args) => args.flatMap((a) => (isA(a) ? a.flat().filter((x) => typeof x === 'number') : [num(a)]));
function map2(a, b, f) {
	if (!isA(a) && !isA(b)) return f(a, b);
	const A = isA(a) ? a : [[a]], B = isA(b) ? b : [[b]];
	const R = Math.max(A.length, B.length), C = Math.max(A[0].length, B[0].length);
	const at = (M, r, c) => M[M.length === 1 ? 0 : r][M[0].length === 1 ? 0 : c];
	return Array.from({ length: R }, (_, r) => Array.from({ length: C }, (_, c) => f(at(A, r, c), at(B, r, c))));
}
const map1 = (f) => (a) => (isA(a) ? a.map((r) => r.map((x) => f(num(x)))) : f(num(a)));
const cmp = (a, b) => { if (a === '' && typeof b === 'number') a = 0; if (b === '' && typeof a === 'number') b = 0; if (typeof a === 'string' && typeof b === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); } return a === b ? 0 : a < b ? -1 : 1; };
const OPS = {
	'+': (a, b) => num(a) + num(b), '-': (a, b) => num(a) - num(b), '*': (a, b) => num(a) * num(b),
	'/': (a, b) => (num(b) === 0 ? E('#DIV/0!') : num(a) / num(b)), '^': (a, b) => num(a) ** num(b), '&': (a, b) => String(a) + String(b),
	'=': (a, b) => cmp(a, b) === 0, '<>': (a, b) => cmp(a, b) !== 0, '<': (a, b) => cmp(a, b) < 0, '>': (a, b) => cmp(a, b) > 0, '<=': (a, b) => cmp(a, b) <= 0, '>=': (a, b) => cmp(a, b) >= 0,
};
const sum = (a) => a.reduce((s, x) => s + x, 0), mean = (a) => (a.length ? sum(a) / a.length : E('#DIV/0!'));
const dev = (a) => { const m = mean(a); return sum(a.map((x) => (x - m) ** 2)); };
const pairs = (y, x) => { const Y = y.flat(), X = x.flat(), p = Y.map((v, i) => [X[i], v]).filter(([a, b]) => typeof a === 'number' && typeof b === 'number'); return [p.map((q) => q[0]), p.map((q) => q[1])]; };
function lin(y, x) { const [X, Y] = pairs(y, x), mx = mean(X), my = mean(Y); const sxy = sum(X.map((v, i) => (v - mx) * (Y[i] - my))), sxx = dev(X), syy = dev(Y); const b = sxy / sxx; return { b, a: my - b * mx, r: sxy / Math.sqrt(sxx * syy), se: Math.sqrt((syy - b * sxy) / (X.length - 2)) }; }
function lgam(x) { const g = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgam(1 - x); x -= 1; let a = 0.99999999999980993; g.forEach((c, i) => { a += c / (x + i + 1); }); const t = x + 7.5; return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a); }
function ibeta(x, a, b) { // regularised incomplete beta (continued fraction)
	if (x <= 0) return 0; if (x >= 1) return 1;
	if (x > (a + 1) / (a + b + 2)) return 1 - ibeta(1 - x, b, a);
	const front = Math.exp(lgam(a + b) - lgam(a) - lgam(b) + a * Math.log(x) + b * Math.log(1 - x)) / a, T = 1e-300;
	let f = 1, c = 1, d = 0;
	for (let i = 0; i <= 500; i++) {
		const m = Math.floor(i / 2);
		const n = i === 0 ? 1 : i % 2 === 0 ? (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)) : -((a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
		d = 1 + n * d; if (Math.abs(d) < T) d = T; d = 1 / d;
		c = 1 + n / c; if (Math.abs(c) < T) c = T;
		f *= c * d; if (Math.abs(1 - c * d) < 1e-15) break;
	}
	return front * (f - 1);
}
function gammaP(a, x) { // regularised lower incomplete gamma
	if (x <= 0) return 0;
	const k = Math.exp(-x + a * Math.log(x) - lgam(a));
	if (x < a + 1) { let t = 1 / a, s = t; for (let n = 1; n < 1000 && Math.abs(t) > Math.abs(s) * 1e-17; n++) { t *= x / (a + n); s += t; } return s * k; }
	let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
	for (let i = 1; i < 1000; i++) { const an = -i * (i - a); b += 2; d = 1 / (an * d + b); c = b + an / c; const q = d * c; h *= q; if (Math.abs(q - 1) < 1e-16) break; }
	return 1 - k * h;
}
const phi = (z) => (z < 0 ? (1 - gammaP(0.5, z * z / 2)) / 2 : (1 + gammaP(0.5, z * z / 2)) / 2);
const solveInc = (f, y, lo, hi) => { for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (f(m) < y) lo = m; else hi = m; } return (lo + hi) / 2; };
const t2 = (t, v) => ibeta(v / (v + t * t), v / 2, 0.5);
const crit = (c) => { const m = /^(<=|>=|<>|=|<|>)?(.*)$/.exec(String(c)); const v = m[2] !== '' && !Number.isNaN(+m[2]) ? +m[2] : m[2]; return (x) => (typeof v === 'number' && typeof x !== 'number' ? m[1] === '<>' : OPS[m[1] || '='](x, v)); };
const pv = (r, n, pmt, fv, ty) => (r === 0 ? -(fv + pmt * n) : -(fv + pmt * (1 + r * ty) * ((1 + r) ** n - 1) / r) / (1 + r) ** n);
const round = (x, d, f) => { const k = 10 ** d, y = Math.abs(x) * k; return Math.sign(x) * f(y) / k; };
const F = {
	ABS: map1(Math.abs), SQRT: map1((x) => (x < 0 ? E('#NUM!') : Math.sqrt(x))), LN: map1(Math.log), EXP: map1(Math.exp),
	SUM: (...a) => sum(nums(a)), AVERAGE: (...a) => mean(nums(a)), COUNT: (...a) => nums(a).length, PRODUCT: (...a) => nums(a).reduce((s, x) => s * x, 1),
	MAX: (...a) => { const n = nums(a); return n.length ? Math.max(...n) : 0; }, MIN: (...a) => { const n = nums(a); return n.length ? Math.min(...n) : 0; },
	DEVSQ: (...a) => dev(nums(a)), 'VAR.S': (...a) => { const n = nums(a); return dev(n) / (n.length - 1); }, 'VAR.P': (...a) => { const n = nums(a); return dev(n) / n.length; },
	'STDEV.S': (...a) => Math.sqrt(F['VAR.S'](...a)), 'STDEV.P': (...a) => Math.sqrt(F['VAR.P'](...a)),
	'QUARTILE.INC': (a, q) => { const n = nums([a]).sort((x, y) => x - y), p = (n.length - 1) * num(q) / 4, i = Math.floor(p); return n[i] + (p - i) * ((n[i + 1] ?? n[i]) - n[i]); },
	MEDIAN: (...a) => F['QUARTILE.INC']([nums(a)], 2),
	SUMPRODUCT: (...a) => { const M = a.map((x) => (isA(x) ? x : [[x]])); return sum(M[0].flatMap((row, r) => row.map((_, c) => M.reduce((p, m) => p * (typeof m[r]?.[c] === 'number' ? m[r][c] : 0), 1)))); },
	MMULT: (a, b) => a.map((r) => b[0].map((_, c) => sum(r.map((x, k) => num(x) * num(b[k][c]))))),
	TRANSPOSE: (a) => a[0].map((_, c) => a.map((r) => r[c])),
	SLOPE: (y, x) => lin(y, x).b, INTERCEPT: (y, x) => lin(y, x).a, CORREL: (y, x) => lin(y, x).r, RSQ: (y, x) => lin(y, x).r ** 2, STEYX: (y, x) => lin(y, x).se,
	OR: (...a) => flat(a).some((x) => x === true || (typeof x === 'number' && x !== 0)), AND: (...a) => flat(a).every((x) => x === true || (typeof x === 'number' && x !== 0)),
	ROUND: (x, d) => round(num(x), num(d), (y) => Math.floor(y + 0.5 + 1e-9)), ROUNDUP: (x, d) => round(num(x), num(d), (y) => Math.ceil(y - 1e-9)),
	INDEX: (a, r, c) => { r = num(r); c = c === undefined ? undefined : num(c); if (c === undefined && a.length === 1) return a[0][r - 1]; return (a[r - 1] ?? E('#REF!'))[(c ?? 1) - 1]; },
	MATCH: (v, a, t = 1) => { v = first(v); const l = a.flat(); let i; if (num(t) === 0) i = l.findIndex((x) => cmp(x, v) === 0); else { i = -1; l.forEach((x, k) => { if (x !== '' && (num(t) > 0 ? cmp(x, v) <= 0 : cmp(x, v) >= 0)) i = k; }); } return i < 0 ? E('#N/A') : i + 1; },
	LOOKUP: (v, a, b) => { const l = a.flat(), o = (b || a).flat(); let i = -1; l.forEach((x, k) => { if (x !== '' && x !== null && typeof x === typeof first(v) && cmp(x, first(v)) <= 0) i = k; }); return i < 0 ? E('#N/A') : o[i]; },
	COUNTIF: (a, c) => a.flat().filter(crit(first(c))).length,
	SUMIF: (a, c, s) => { const f = crit(first(c)), S = (s || a).flat(); return sum(a.flat().map((x, i) => (f(x) && typeof S[i] === 'number' ? S[i] : 0))); },
	AVERAGEIF: (a, c, s) => { const f = crit(first(c)), S = (s || a).flat(); return mean(S.filter((x, i) => f(a.flat()[i]) && typeof x === 'number')); },
	'NORM.S.DIST': (z, c) => (first(c) ? phi(num(z)) : Math.exp(-(num(z) ** 2) / 2) / Math.sqrt(2 * Math.PI)),
	'NORM.S.INV': (p) => solveInc(phi, num(p), -40, 40),
	'NORM.DIST': (x, m, s, c) => (first(c) ? phi((num(x) - num(m)) / num(s)) : F['NORM.S.DIST']((num(x) - num(m)) / num(s), false) / num(s)),
	'NORM.INV': (p, m, s) => num(m) + num(s) * F['NORM.S.INV'](p),
	'BINOM.DIST': (k, n, p, c) => { k = num(k); n = num(n); p = num(p); const f = (i) => Math.exp(lgam(n + 1) - lgam(i + 1) - lgam(n - i + 1)) * p ** i * (1 - p) ** (n - i); return first(c) ? sum(Array.from({ length: k + 1 }, (_, i) => f(i))) : f(k); },
	'POISSON.DIST': (k, l, c) => { k = num(k); l = num(l); const f = (i) => Math.exp(i * Math.log(l) - l - lgam(i + 1)); return first(c) ? sum(Array.from({ length: k + 1 }, (_, i) => f(i))) : f(k); },
	'EXPON.DIST': (x, l, c) => (first(c) ? 1 - Math.exp(-num(l) * num(x)) : num(l) * Math.exp(-num(l) * num(x))),
	'F.DIST.RT': (f, a, b) => ibeta(num(b) / (num(b) + num(a) * num(f)), num(b) / 2, num(a) / 2),
	'T.DIST.2T': (t, v) => t2(num(t), num(v)), 'T.INV.2T': (p, v) => solveInc((t) => -t2(t, num(v)), -num(p), 0, 1e6),
	PV: (r, n, p = 0, f = 0, t = 0) => pv(num(r), num(n), num(p), num(f), num(t)),
	FV: (r, n, p = 0, v = 0, t = 0) => { [r, n, p, v, t] = [r, n, p, v, t].map(num); return r === 0 ? -(v + p * n) : -(v * (1 + r) ** n + p * (1 + r * t) * ((1 + r) ** n - 1) / r); },
	PMT: (r, n, v, f = 0, t = 0) => { [r, n, v, f, t] = [r, n, v, f, t].map(num); return r === 0 ? -(v + f) / n : -(v * (1 + r) ** n + f) * r / ((1 + r * t) * ((1 + r) ** n - 1)); },
	NPV: (r, ...a) => sum(nums(a).map((x, i) => x / (1 + num(r)) ** (i + 1))),
	IRR: (a) => root((r) => sum(nums([a]).map((x, i) => x / (1 + r) ** i))),
	RATE: (n, p, v, f = 0, t = 0) => root((r) => pv(r, num(n), num(p), num(f), num(t)) - num(v)),
};
function root(f) { // first sign change on a grid of rates, then bisection
	let a = -0.99, fa = f(a);
	for (let b = -0.98; b < 100; b += b < 1 ? 0.01 : 0.5) { const fb = f(b); if (Number.isFinite(fa) && fa * fb <= 0) { let lo = a, hi = b; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (f(m) * fa > 0) lo = m; else hi = m; } return (lo + hi) / 2; } a = b; fa = fb; }
	return E('#NUM!');
}

export function evaluate(formula, getCell) {
	const T = lex(formula.replace(/^=/, '')); let i = 0;
	const op = (...v) => T[i]?.t === 'op' && v.includes(T[i].v);
	const eat = (v) => (op(v) ? i++ : E('Thiếu ' + v));
	const bin = (next, ...ops) => () => { let a = next(); while (op(...ops)) { const o = T[i++].v, l = a, r = next(); a = () => map2(l(), r(), OPS[o]); } return a; };
	// parse to thunks, so IF / IFERROR only evaluate the branch they need
	function atom() {
		const t = T[i++] || E('Công thức thiếu');
		if (t.t === 'v') return () => t.v;
		if (t.t === 'ref') {
			const a = parseRef(t.v);
			if (!op(':')) return () => getCell(a.r, a.c);
			i++; const b = parseRef(T[i++].v);
			return () => Array.from({ length: b.r - a.r + 1 }, (_, r) => Array.from({ length: b.c - a.c + 1 }, (_, c) => getCell(a.r + r, a.c + c)));
		}
		if (t.t === 'fn') {
			eat('('); const args = [];
			if (!op(')')) do { args.push(op(',', ')') ? () => undefined : expr()); } while (op(',') && ++i);
			eat(')');
			if (t.v === 'IF') return () => { const c = args[0](); if (isA(c)) { const y = args[1](), n = args[2] ? args[2]() : false; return map2(map2(c, y, (p, q) => [p, q]), n, (pq, z) => (pq[0] ? pq[1] : z)); } return c ? args[1]() : args[2] ? args[2]() : false; };
			if (t.v === 'IFERROR') return () => { try { const v = args[0](); return typeof v === 'number' && !Number.isFinite(v) ? args[1]() : v; } catch { return args[1](); } };
			const f = F[t.v] || E('Hàm chưa hỗ trợ: ' + t.v);
			return () => f(...args.map((x) => x()));
		}
		if (t.v === '(') { const e = expr(); eat(')'); return e; }
		if (t.v === '{') { const rows = [[]]; while (!op('}')) { if (op(';')) { rows.push([]); i++; } else if (op(',')) i++; else { const v = unary(); rows[rows.length - 1].push(v()); } } i++; return () => rows; }
		return E('Cú pháp: ' + t.v);
	}
	function post() { let a = atom(); while (op('%')) { i++; const l = a; a = () => map2(l(), 100, OPS['/']); } return a; }
	function unary() { if (op('-')) { i++; const a = unary(); return () => map2(0, a(), OPS['-']); } if (op('+')) { i++; return unary(); } return post(); }
	const pow = bin(unary, '^'), mul = bin(pow, '*', '/'), add = bin(mul, '+', '-'), cat = bin(add, '&');
	const expr = () => bin(cat, '=', '<>', '<', '>', '<=', '>=')();
	const e = expr(); if (i < T.length) E('Thừa ký tự trong công thức');
	return first(e());
}

// Values of every cell of a laid-out report (see core/layout.js): { "r,c": value }.
export function computeReport(lay) {
	const raw = new Map(), val = new Map(), busy = new Set();
	for (const o of lay.ops) if (o.values) o.values.forEach((row, r) => row.forEach((v, c) => raw.set(`${o.r + r},${o.c + c}`, v)));
	const get = (r, c) => {
		const k = `${r},${c}`;
		if (val.has(k)) { const v = val.get(k); if (v instanceof Error) throw v; return v; }
		const x = raw.get(k);
		if (typeof x !== 'string' || x[0] !== '=') { const v = x ?? ''; val.set(k, v); return v; }
		if (busy.has(k)) throw new Error('Tham chiếu vòng');
		busy.add(k);
		try { const v = evaluate(x, get); val.set(k, v); return v; } catch (e) { val.set(k, e); throw e; } finally { busy.delete(k); }
	};
	for (const k of raw.keys()) { const [r, c] = k.split(',').map(Number); try { get(r, c); } catch { /* kept as an Error value */ } }
	return val;
}
