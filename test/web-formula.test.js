import test from 'node:test';
import assert from 'node:assert/strict';
import { MODULES } from '../src/modules/index.js';
import { layoutReport } from '../src/core/layout.js';
import { computeReport } from '../src/web/formula.js';

// The standalone version has no Excel to calculate the report formulas, so every formula of every model
// must evaluate, and must agree with the value the solver computed wherever there is one.
test('standalone evaluator reproduces every report formula of every model', () => {
	let cells = 0, compared = 0; const bad = [];
	for (const mod of Object.values(MODULES)) for (const model of mod.models) {
		const p = Object.fromEntries(model.params.map((x) => [x.id, x.default]));
		const spec = mod.inputTable(Object.fromEntries((model.dims || mod.dims || []).map((d) => [d.id, d.default])), model, true);
		const input = mod.parse({ header: spec.columns.map((c) => c.label), rows: spec.rows.map((r) => spec.columns.map((_, i) => r[i] ?? '')) }, model, p);
		const res = mod.solve(input, model, p); res._names = res._names ?? input.names;
		const lay = layoutReport(mod.report(input, res, model, p), 2), val = computeReport(lay);
		for (const o of lay.ops) (o.values || []).forEach((row, r) => row.forEach((f, c) => {
			if (typeof f !== 'string' || f[0] !== '=') return;
			cells++;
			const v = val.get(`${o.r + r},${o.c + c}`), want = o.expect?.[r]?.[c];
			if (v instanceof Error || v === undefined || (typeof v === 'number' && !Number.isFinite(v))) bad.push(`${mod.id}.${model.id} ${f} -> ${v}`);
			else if (typeof want === 'number') { compared++; if (Math.abs(v - want) > 1e-6 * Math.max(1, Math.abs(want))) bad.push(`${mod.id}.${model.id} ${f} = ${v}, solver ${want}`); }
		}));
	}
	console.log(`formulas ${cells}, compared with the solver ${compared}, problems ${bad.length}`);
	assert.deepEqual(bad.slice(0, 40), []);
	assert.ok(cells > 2500 && compared > 1900);
});

test('small non-integer money keeps its decimals (7,36 must not show as 7)', async () => {
	const { fmtValue } = await import('../src/core/format.js');
	assert.equal(fmtValue(7.36, 'money', 2), '7,36');
	assert.equal(fmtValue(49200, 'money', 2), '49.200');
	const lay = (v) => layoutReport({ blocks: [{ type: 'kv', id: 'a', items: [{ key: 'x', label: 'EMV', value: { f: '=1', v }, fmt: 'money' }] }] }, 2).ops.find((o) => o.formats).formats[0][0];
	assert.equal(lay(7.36), '#,##0.00'); assert.equal(lay(49200), '#,##0');
});

test('typed numbers: decimal comma, decimal point, thousands and simple formulas', async () => {
	const { typed } = await import('../src/web/book.js');
	for (const [t, v] of [['0,95', 0.95], ['0.95', 0.95], ['-100', -100], ['1.000.000', 1000000], ['1,000,000', 1000000], ['1.234,5', 1234.5], ['12%', 0.12], ['=55/70', 55 / 70], ['=0,5*2', 1], ['abc', 'abc'], ['', '']]) assert.equal(typed(t, 'num'), v, t);
	assert.equal(typed('1,2', 'text'), '1,2'); assert.equal(typed('A,B', 'text'), 'A,B'); assert.equal(typed('7', 'text'), 7);
});
