import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sv from './structviz.js';
import { fnv1a32 } from './csviz.js';

test('even-ones DFA', () => {
	const m = sv.MACHINES['even-ones'];
	assert.equal(sv.dfaRun(m, '').accepted, true);
	assert.equal(sv.dfaRun(m, '1011').accepted, false);
	assert.equal(sv.dfaRun(m, '1001').accepted, true);
	assert.deepEqual(sv.dfaRun(m, '101').states, ['even', 'odd', 'odd', 'even']);
	assert.equal(sv.dfaRun(m, '1 0 1').ok, true);
	const bad = sv.dfaRun(m, '10x1');
	assert.equal(bad.ok, false);
	assert.match(bad.error, /“x” \(symbol 3\)/);
});

test('ends-in-ab DFA', () => {
	const m = sv.MACHINES['ends-in-ab'];
	for (const [s, want] of [['ab', true], ['abab', true], ['aab', true], ['ba', false], ['abb', false], ['', false], ['b', false], ['bbab', true], ['aba', false]])
		assert.equal(sv.dfaRun(m, /** @type {string} */ (s)).accepted, want, String(s));
	assert.equal(m.states.length, 3);
});

test('divisible-by-3 DFA matches arithmetic for 0..200', () => {
	const m = sv.MACHINES['divisible-by-3'];
	for (let n = 0; n <= 200; n++) {
		const run = sv.dfaRun(m, n.toString(2));
		assert.equal(run.accepted, n % 3 === 0, String(n));
		assert.equal(run.states.at(-1), `r${n % 3}`);
	}
	// transition rule r -> (2r + bit) mod 3
	for (const r of [0, 1, 2]) for (const b of [0, 1]) assert.equal(m.delta[`r${r}`][b], `r${(2 * r + b) % 3}`);
});

test('dfaArrows groups symbols and marks two-way pairs', () => {
	const arrows = sv.dfaArrows(sv.MACHINES['even-ones']);
	assert.deepEqual(arrows.find((a) => a.from === 'even' && a.to === 'even')?.symbols, ['0']);
	assert.equal(arrows.find((a) => a.from === 'even' && a.to === 'odd')?.reverse, true);
	assert.equal(arrows.length, 4);
	const ab = sv.dfaArrows(sv.MACHINES['ends-in-ab']);
	assert.equal(ab.find((a) => a.from === 'q2' && a.to === 'q0')?.reverse, false);
	const c = sv.curvedArrow([0, 0], [100, 0], 0, 10);
	assert.match(c.d, /^M10\.0 0\.0 Q50\.0 0\.0 90\.0 0\.0$/);
});

test('BST insert, duplicates, layout, height', () => {
	const t = sv.bstFromValues([50, 30, 70, 20, 40]);
	assert.deepEqual(sv.bstInOrder(t), [20, 30, 40, 50, 70]);
	assert.equal(sv.bstSize(t), 5);
	assert.equal(sv.bstHeight(t), 2);
	assert.equal(sv.bstHeight(null), -1);
	const r = sv.bstInsert(t, 45);
	assert.deepEqual(r.path, [50, 30, 40]);
	assert.deepEqual(r.notes, ['45 < 50: go left', '45 > 30: go right', '45 > 40: go right']);
	assert.equal(sv.bstSize(t), 5, 'original unchanged');
	const d = sv.bstInsert(t, 30);
	assert.equal(d.duplicate, true);
	assert.equal(d.tree, t);
	const lay = sv.bstLayout(r.tree);
	assert.deepEqual(lay.map((n) => n.value), [20, 30, 40, 45, 50, 70]);
	assert.deepEqual(lay.map((n) => n.order), [0, 1, 2, 3, 4, 5]);
	assert.equal(lay.find((n) => n.value === 45)?.depth, 3);
	assert.equal(lay.find((n) => n.value === 45)?.parent, 40);
});

test('min-heap insert sifts up and remove-min sifts down', () => {
	const h = sv.heapFromValues([50, 30, 70, 20, 40, 10]);
	assert.ok(sv.isMinHeap(h));
	assert.equal(h[0], 10);
	const ins = sv.heapInsert([10, 20, 30], 5);
	assert.deepEqual(ins.heap, [5, 10, 30, 20]);
	assert.deepEqual(ins.steps.map((s) => s.array), [[10, 20, 30, 5], [10, 5, 30, 20], [5, 10, 30, 20], [5, 10, 30, 20]]);
	const rm = sv.heapRemoveMin(ins.heap);
	assert.equal(rm.min, 5);
	assert.deepEqual(rm.heap, [10, 20, 30]);
	assert.ok(sv.isMinHeap(rm.heap));
	assert.equal(sv.heapRemoveMin([]).min, null);
	assert.deepEqual(sv.heapRemoveMin([7]).heap, []);
	// repeated remove-min gives sorted order
	const values = [9, 4, 7, 1, 8, 2, 6, 3, 5];
	const drained = values.reduce((acc) => {
		const r2 = sv.heapRemoveMin(acc.heap);
		return { heap: r2.heap, out: [...acc.out, r2.min] };
	}, { heap: sv.heapFromValues(values), out: /** @type {(number|null)[]} */ ([]) });
	assert.deepEqual(drained.out, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
	assert.deepEqual(sv.heapPosition(0), { depth: 0, x: 0.5 });
	assert.deepEqual(sv.heapPosition(2), { depth: 1, x: 0.75 });
	assert.deepEqual(sv.heapPosition(3), { depth: 2, x: 0.125 });
});

test('hash table: FNV-1a buckets, chaining, remove, resize', () => {
	const t = sv.htFromKeys(['cat', 'dog', 'emu'], 8);
	assert.equal(sv.hashBucket('cat', 8).bucket, fnv1a32('cat') % 8);
	assert.ok(t.buckets[fnv1a32('dog') % 8].includes('dog'));
	assert.equal(sv.htKeys(t).length, 3);
	assert.equal(sv.htLoad(t), 3 / 8);
	const again = sv.htInsert(t, 'cat');
	assert.equal(again.duplicate, true);
	assert.equal(sv.htKeys(again.table).length, 3);
	const rm = sv.htRemove(t, 'dog');
	assert.equal(rm.found, true);
	assert.deepEqual(sv.htKeys(rm.table).sort(), ['cat', 'emu']);
	assert.equal(sv.htKeys(t).length, 3, 'original unchanged');
	assert.equal(sv.htRemove(t, 'yak').found, false);
	const big = sv.htResize(t);
	assert.equal(big.size, 16);
	for (const k of ['cat', 'dog', 'emu']) assert.ok(big.buckets[fnv1a32(k) % 16].includes(k));
	// a forced collision chains
	const one = sv.htFromKeys(['a', 'b', 'c'], 1);
	assert.deepEqual(one.buckets[0], ['a', 'b', 'c']);
	assert.equal(sv.htInsert(one, 'd').collisions, 3);
});

test('square of opposition, traditional reading', () => {
	/** @param {'A'|'E'|'I'|'O'} c @param {boolean} v */
	const vals = (c, v) => Object.fromEntries(Object.entries(sv.squareInfer(c, v, false)).map(([k, x]) => [k, x.value]));
	assert.deepEqual(vals('A', true), { A: true, E: false, I: true, O: false });
	assert.deepEqual(vals('A', false), { A: false, E: null, I: null, O: true });
	assert.deepEqual(vals('E', true), { A: false, E: true, I: false, O: true });
	assert.deepEqual(vals('E', false), { A: null, E: false, I: true, O: null });
	assert.deepEqual(vals('I', true), { A: null, E: false, I: true, O: null });
	assert.deepEqual(vals('I', false), { A: false, E: true, I: false, O: true });
	assert.deepEqual(vals('O', true), { A: false, E: null, I: null, O: true });
	assert.deepEqual(vals('O', false), { A: true, E: false, I: true, O: false });
});

test('square of opposition, modern reading keeps only contradictories', () => {
	for (const c of /** @type {const} */ (['A', 'E', 'I', 'O']))
		for (const v of [true, false]) {
			const r = sv.squareInfer(c, v, true);
			const other = { A: 'O', O: 'A', E: 'I', I: 'E' }[c];
			for (const k of sv.CORNERS) {
				const want = k === c ? v : k === other ? !v : null;
				assert.equal(r[k].value, want, `${c}=${v} → ${k}`);
			}
		}
	assert.equal(sv.squareSentence('O', 'dogs', 'mammals'), 'Some dogs are not mammals.');
	assert.equal(sv.squareSentence('E', '', ''), 'No S are P.');
});

test('quantifier world statements on the default world', () => {
	const w = [...sv.DEFAULT_WORLD];
	const v = sv.QUANT_STATEMENTS.map((s) => s.evaluate(w).value);
	assert.deepEqual(v, [true, true, false, true, false, true, true]);
	assert.equal(sv.QUANT_STATEMENTS[1].evaluate(w).role, 'witness');
	assert.deepEqual(sv.QUANT_STATEMENTS[2].evaluate(w).cells, [5]);
	assert.deepEqual(sv.QUANT_STATEMENTS[4].evaluate(w).cells, [12]);
	// make a circle blue: statement 0 fails with that counterexample, statement 6 fails with a pair
	const w2 = w.map((c, i) => (i === 9 ? { shape: 'circle', colour: 'blue' } : c));
	const r0 = sv.QUANT_STATEMENTS[0].evaluate(/** @type {any} */ (w2));
	assert.equal(r0.value, false);
	assert.deepEqual(r0.cells, [9]);
	assert.deepEqual(sv.QUANT_STATEMENTS[6].evaluate(/** @type {any} */ (w2)).cells, [0, 9]);
	// a red thing at the right edge breaks the nested statement
	const w3 = w.map((c, i) => (i === 7 ? { shape: 'square', colour: 'red' } : c));
	const r3 = sv.QUANT_STATEMENTS[3].evaluate(/** @type {any} */ (w3));
	assert.equal(r3.value, false);
	assert.deepEqual(r3.cells, [7]);
	// empty world: universals vacuously true, existentials false
	const empty = Array(16).fill(null);
	assert.deepEqual(sv.QUANT_STATEMENTS.map((s) => s.evaluate(empty).value), [true, false, true, true, true, false, true]);
	assert.match(sv.QUANT_STATEMENTS[0].evaluate(empty).note, /vacuously/);
});

test('cycleCell runs through all nine shapes then back to empty', () => {
	const seen = Array.from({ length: 10 }).reduce((acc) => [...acc, sv.cycleCell(acc[acc.length - 1])], [/** @type {any} */ (null)]);
	assert.deepEqual(seen[1], { shape: 'circle', colour: 'red' });
	assert.deepEqual(seen[9], { shape: 'triangle', colour: 'green' });
	assert.equal(seen[10], null);
	assert.equal(sv.cellPlace(6), 'row 2, column 3');
});

test('layerLayout: longest path, ordering, errors', () => {
	const nodes = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
	const r = sv.layerLayout(nodes, [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'a', to: 'c' }, { from: 'd', to: 'c' }]);
	assert.ok(r.ok);
	if (r.ok) {
		assert.deepEqual(r.layer, { a: 0, b: 1, c: 2, d: 0 });
		assert.deepEqual(r.columns, [['a', 'd'], ['b'], ['c']]);
	}
	const cyc = sv.layerLayout(nodes, [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }]);
	assert.equal(cyc.ok, false);
	if (!cyc.ok) assert.match(cyc.error, /cycle through: a, b/);
	const unk = sv.layerLayout(nodes, [{ from: 'a', to: 'zz' }]);
	assert.equal(unk.ok, false);
	const dup = sv.layerLayout([{ id: 'a' }, { id: 'a' }], []);
	assert.equal(dup.ok, false);
});

test('resistor colour code', () => {
	assert.equal(sv.resistorValue(4, 7, 2), 4700);
	assert.equal(sv.resistorValue(4, 7, -1), 4.7);
	assert.equal(sv.resistorValue(1, 0, -2), 0.1);
	assert.deepEqual(sv.resistorCode(4700), { ok: true, d1: 4, d2: 7, exp: 2, value: 4700, rounded: false });
	assert.deepEqual(sv.resistorCode(4750), { ok: true, d1: 4, d2: 8, exp: 2, value: 4800, rounded: true });
	assert.deepEqual(sv.resistorCode(1), { ok: true, d1: 1, d2: 0, exp: -1, value: 1, rounded: false });
	assert.deepEqual(sv.resistorCode(0.47), { ok: true, d1: 4, d2: 7, exp: -2, value: 0.47, rounded: false });
	assert.deepEqual(sv.resistorCode(100), { ok: true, d1: 1, d2: 0, exp: 1, value: 100, rounded: false });
	assert.deepEqual(sv.resistorCode(1e6), { ok: true, d1: 1, d2: 0, exp: 5, value: 1e6, rounded: false });
	assert.deepEqual(sv.resistorCode(999), { ok: true, d1: 1, d2: 0, exp: 2, value: 1000, rounded: true });
	assert.equal(sv.resistorCode(0.05).ok, false);
	assert.equal(sv.resistorCode(2e11).ok, false);
	assert.equal(sv.resistorCode(0).ok, false);
	assert.equal(sv.MULTIPLIERS.find((m) => m.exp === -1)?.name, 'gold');
	assert.equal(sv.TOLERANCES.find((t) => t.pct === 5)?.name, 'gold');
	assert.equal(sv.TOLERANCES.find((t) => t.pct === 10)?.name, 'silver');
	assert.equal(sv.DIGIT_COLOURS[9].name, 'white');
	for (const [s, v] of [['4700', 4700], ['4.7k', 4700], ['4k7', 4700], ['2M2', 2.2e6], ['0R47', 0.47], ['10 Ω', 10], ['1 kohm', 1000]])
		assert.deepEqual(sv.parseOhms(/** @type {string} */ (s)), { ok: true, value: v }, String(s));
	assert.equal(sv.parseOhms('1m').ok, false);
	assert.equal(sv.parseOhms('abc').ok, false);
});

test('rectifier simulation', () => {
	const full = sv.rectifierSim({ mode: 'full', c: 1e-3, load: 1000 });
	assert.ok(Math.abs(full.vpk - 10.6) < 1e-9);
	assert.ok(Math.abs(Math.max(...full.rect) - 10.6) < 0.01);
	assert.ok(Math.min(...full.rect) === 0);
	assert.equal(full.rippleFreq, 100);
	// big C: small ripple close to I/(fC)
	assert.ok(full.ripple < 0.2);
	assert.ok(Math.abs(full.ripple - full.rippleEstimate) / full.rippleEstimate < 0.15, `${full.ripple} vs ${full.rippleEstimate}`);
	const half = sv.rectifierSim({ mode: 'half', c: 1e-3, load: 1000 });
	assert.ok(Math.abs(half.vpk - 11.3) < 1e-9);
	assert.equal(half.rippleFreq, 50);
	assert.ok(half.ripple > full.ripple * 1.6, 'half-wave ripples about twice as much');
	// tiny C: output follows the rectified wave
	const tiny = sv.rectifierSim({ mode: 'full', c: 1e-6, load: 10 });
	assert.ok(tiny.ripple > 10);
	// smoothed never below rectified, never above the peak
	assert.ok(full.smooth.every((v, i) => v >= full.rect[i] - 1e-9 && v <= full.vpk + 1e-9));
	assert.equal(full.t.length, 900);
});
