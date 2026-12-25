import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as cs from './csviz.js';

test('randoms is reproducible and in [0, 1)', () => {
	const a = cs.randoms(7, 50);
	assert.deepEqual(a, cs.randoms(7, 50));
	assert.ok(a.every((v) => v >= 0 && v < 1));
	assert.notDeepEqual(a, cs.randoms(8, 50));
});

test('bits round-trip, two’s complement and hex', () => {
	assert.deepEqual(cs.toBits(5, 4), [0, 1, 0, 1]);
	assert.equal(cs.fromBits([1, 0, 1, 1]), 11);
	assert.equal(cs.toSigned(255, 8), -1);
	assert.equal(cs.toSigned(127, 8), 127);
	assert.equal(cs.toSigned(128, 8), -128);
	assert.equal(cs.flipBit(0, 8, 0), 128);
	assert.equal(cs.toHex(255, 8), 'FF');
	assert.equal(cs.toHex(10, 12), '00A');
	assert.equal(cs.wrapUnsigned(-1, 8), 255);
	assert.equal(cs.wrapUnsigned(256, 8), 0);
	assert.equal(cs.toBits(2 ** 32 - 1, 32).length, 32);
	assert.equal(cs.fromBits(cs.toBits(4000000000, 32)), 4000000000);
	assert.equal(cs.clampBits(40), 32);
});

test('gates and adders', () => {
	const table = (g) => cs.binaryRows(2).map((r) => cs.evalGate(g, r)[0]);
	assert.deepEqual(table('AND'), [0, 0, 0, 1]);
	assert.deepEqual(table('OR'), [0, 1, 1, 1]);
	assert.deepEqual(table('NAND'), [1, 1, 1, 0]);
	assert.deepEqual(table('NOR'), [1, 0, 0, 0]);
	assert.deepEqual(table('XOR'), [0, 1, 1, 0]);
	assert.deepEqual(cs.evalGate('NOT', [0]), [1]);
	assert.deepEqual(cs.evalGate('HALF_ADDER', [1, 1]), [0, 1]);
	for (const [a, b, c] of cs.binaryRows(3)) {
		const [s, cout] = cs.evalGate('FULL_ADDER', [a, b, c]);
		assert.equal(s + 2 * cout, a + b + c);
	}
	assert.deepEqual(cs.binaryRows(2), [[0, 0], [0, 1], [1, 0], [1, 1]]);
});

test('every sort ends sorted, counts grow, input untouched', () => {
	const input = cs.randomArray(15, 3);
	const copy = [...input];
	const want = [...input].sort((a, b) => a - b);
	for (const alg of Object.keys(cs.SORT_ALGORITHMS)) {
		const frames = cs.sortFrames(alg, input);
		const last = frames[frames.length - 1];
		assert.deepEqual(last.arr, want, alg);
		assert.equal(last.done.length, input.length, alg);
		assert.deepEqual(frames[0].arr, input, alg);
		for (let i = 1; i < frames.length; i++) {
			assert.ok(frames[i].cmp >= frames[i - 1].cmp && frames[i].moves >= frames[i - 1].moves, alg);
		}
		assert.ok(last.cmp > 0, alg);
	}
	assert.deepEqual(input, copy);
	// Bubble sort on sorted input stops after one pass.
	const sorted = cs.sortFrames('bubble', [1, 2, 3, 4]);
	assert.equal(sorted[sorted.length - 1].cmp, 3);
	assert.equal(sorted[sorted.length - 1].moves, 0);
});

test('binary search finds each value within log2 steps; misses end not found', () => {
	const list = cs.sortedList(31, 1);
	assert.ok(list.every((v, i) => i === 0 || v > list[i - 1]));
	for (let i = 0; i < list.length; i++) {
		const frames = cs.binarySearchFrames(list, list[i]);
		const last = frames[frames.length - 1];
		assert.equal(last.found, true);
		assert.equal(last.mid, i);
		assert.ok(last.cmp <= 5);
	}
	const miss = cs.binarySearchFrames(list, list[0] - 1);
	assert.equal(miss[miss.length - 1].found, false);
	assert.deepEqual(cs.linearSearch([4, 6, 9], 9), { cmp: 3, index: 2 });
	assert.deepEqual(cs.linearSearch([4, 6, 9], 5), { cmp: 3, index: -1 });
});

test('BFS visits by distance, DFS goes deep; both visit everything once', () => {
	const g = cs.DEMO_GRAPH;
	assert.deepEqual(cs.neighbours(g.edges, 'E'), ['B', 'C', 'G', 'H']);
	const bfs = cs.graphSearchFrames(g, 'A', 'bfs');
	const order = bfs[bfs.length - 1].visited;
	assert.deepEqual(order, ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']);
	assert.equal(bfs[1].current, 'A');
	assert.deepEqual(bfs[1].frontier, ['B', 'C']);
	const dfs = cs.graphSearchFrames(g, 'A', 'dfs');
	const dorder = dfs[dfs.length - 1].visited;
	assert.deepEqual(dorder, ['A', 'B', 'D', 'G', 'E', 'C', 'F', 'H', 'I']);
	assert.equal(new Set(dorder).size, 9);
	assert.equal(dfs[dfs.length - 1].frontier.length, 0);
	// Every visited node but the start has a parent that is a neighbour.
	const parent = dfs[dfs.length - 1].parent;
	for (const n of dorder.slice(1)) assert.ok(cs.neighbours(g.edges, n).includes(parent[n]), n);
});

test('stack is LIFO, queue is FIFO', () => {
	const s = cs.pushItem(cs.pushItem([], 1), 2);
	assert.equal(cs.popItem(s).item, 2);
	assert.equal(cs.dequeueItem(s).item, 1);
	assert.deepEqual(s, [1, 2]);
});

test('CPU runs both programs', () => {
	/** @param {string} name */
	const run = (name) => {
		let s = cs.cpuInit(cs.CPU_PROGRAMS[name]);
		for (let i = 0; i < 500 && s.phase !== 'halted'; i++) s = cs.cpuStep(s);
		return s;
	};
	const add = run('add');
	assert.deepEqual(add.out, [12]);
	assert.equal(add.mem[7], 12);
	const cd = run('countdown');
	assert.deepEqual(cd.out, [3, 2, 1, 0]);
	assert.equal(cs.disassemble(cs.encode('LOAD', 8)), 'LOAD 8');
	assert.equal(cs.disassemble(cs.encode('OUT')), 'OUT');
	// Phases cycle fetch → decode → execute.
	const s0 = cs.cpuInit(cs.CPU_PROGRAMS.add);
	const s1 = cs.cpuStep(s0);
	const s2 = cs.cpuStep(s1);
	const s3 = cs.cpuStep(s2);
	assert.deepEqual([s1.phase, s2.phase, s3.phase], ['fetch', 'decode', 'execute']);
	assert.equal(s1.pc, 1);
	assert.equal(s3.acc, 7);
	assert.equal(s0.phase, 'ready');
});

test('perceptron learns separable data', () => {
	const pts = cs.makePoints(true, 5, 40);
	assert.equal(pts.length, 40);
	let w = { w1: 1, w2: 0.2, b: 0 };
	let i = 0;
	for (let k = 0; k < 2000; k++) {
		const r = cs.trainStep(w, pts, 0.2, i);
		if (r.index < 0) break;
		w = r.w;
		i = r.index + 1;
	}
	assert.equal(cs.accuracy(w, pts), 1);
	assert.equal(cs.trainStep(w, pts, 0.2, 0).index, -1);
	const noisy = cs.makePoints(false, 5, 40);
	assert.equal(noisy.length, 40);
	assert.ok(noisy.every((p) => Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1));
});

test('line and half-plane clipping', () => {
	const box = { xmin: -1, xmax: 1, ymin: -1, ymax: 1 };
	const line = cs.lineInBox({ w1: 0, w2: 1, b: 0 }, box);
	assert.deepEqual(line, [[-1, 0], [1, 0]]);
	assert.equal(cs.lineInBox({ w1: 0, w2: 1, b: 5 }, box), null);
	const half = cs.halfPlane({ w1: 0, w2: 1, b: 0 }, box);
	assert.equal(half.length, 4);
	assert.ok(half.every(([, y]) => y >= 0));
	assert.equal(cs.halfPlane({ w1: 0, w2: 1, b: 5 }, box).length, 4);
	assert.equal(cs.halfPlane({ w1: 0, w2: 1, b: -5 }, box).length, 0);
});

test('Caesar, Vigenère and cracking', () => {
	assert.equal(cs.caesar('Hello, World!', 3), 'Khoor, Zruog!');
	assert.equal(cs.caesar(cs.caesar('xyz', 5), -5), 'xyz');
	assert.equal(cs.vigenere('ATTACK AT DAWN', 'LEMON'), 'LXFOPV EF RNHR');
	assert.equal(cs.vigenere('LXFOPV EF RNHR', 'LEMON', true), 'ATTACK AT DAWN');
	assert.equal(cs.vigenere('abc', '123'), 'abc');
	assert.equal(cs.letterCounts('aAb!')[0], 2);
	const plain = 'The quick brown fox jumps over the lazy dog while the sun sets slowly in the west';
	const r = cs.crackCaesar(cs.caesar(plain, 11));
	assert.equal(r.shift, 11);
	assert.equal(r.plaintext, plain);
	assert.equal(r.scores.length, 26);
	assert.equal(cs.chiSquared(cs.letterCounts('')), 0);
});

test('FNV-1a 32 matches known values', () => {
	assert.equal(cs.fnv1a32(''), 0x811c9dc5);
	assert.equal(cs.fnv1a32('a'), 0xe40c292c);
	assert.equal(cs.fnv1a32('foobar'), 0xbf9cf968);
	assert.equal(cs.hex32(0xbf9cf968), 'BF9CF968');
	assert.equal(cs.bitDiff(0, 0xffffffff), 32);
	assert.equal(cs.bitDiff(5, 4), 1);
	assert.deepEqual(cs.utf8Bytes('é'), [0xc3, 0xa9]);
});

test('modular arithmetic, DH and RSA', () => {
	assert.equal(cs.modPow(4, 13, 497), 445n);
	assert.equal(cs.modPow(5, 0, 23), 1n);
	assert.equal(cs.gcd(12, 18), 6n);
	const inv = cs.modInverse(17, 3120);
	assert.ok(inv.ok && inv.value === 2753n);
	assert.equal(cs.modInverse(6, 9).ok, false);
	assert.ok(cs.isPrimitiveRoot(5, 23));
	assert.ok(!cs.isPrimitiveRoot(2, 23));
	assert.deepEqual(cs.primesBetween(10, 20), [11, 13, 17, 19]);
	const dh = cs.diffieHellman(23, 5, 6, 15);
	assert.deepEqual(dh, { A: 8, B: 19, sAlice: 2, sBob: 2 });
	const k = cs.rsaKeys(61, 53);
	assert.ok(k.ok);
	if (k.ok) {
		assert.deepEqual([k.n, k.phi, k.e, k.d], [3233, 3120, 17, 2753]);
		const c = cs.modPow(65, k.e, k.n);
		assert.equal(c, 2790n);
		assert.equal(cs.modPow(c, k.d, k.n), 65n);
	}
	assert.equal(cs.rsaKeys(11, 11).ok, false);
	assert.equal(cs.rsaKeys(12, 11).ok, false);
	// Every pair of small primes gives a working key.
	const primes = cs.primesBetween(11, 97);
	for (const p of primes) for (const q of primes) {
		if (p === q) continue;
		const key = cs.rsaKeys(p, q);
		assert.ok(key.ok, `${p} ${q}`);
		if (key.ok) assert.equal((BigInt(key.e) * BigInt(key.d)) % BigInt(key.phi), 1n);
	}
});

test('formula parser: precedence, associativity, errors', () => {
	const f = (s) => {
		const r = cs.parseFormula(s);
		assert.ok(r.ok, s);
		return r.ok ? cs.formatFormula(r.node) : '';
	};
	assert.equal(f('(p -> q) & p -> q'), '(p → q) ∧ p → q');
	assert.equal(f('p -> q -> r'), 'p → q → r');
	assert.equal(f('(p -> q) -> r'), '(p → q) → r');
	assert.equal(f('!p | q & r'), '¬p ∨ q ∧ r');
	assert.equal(f('!(p | q)'), '¬(p ∨ q)');
	assert.equal(f('p <-> q -> r'), 'p ↔ q → r');
	assert.equal(f('p ∧ ¬q → r'), 'p ∧ ¬q → r');
	const pr = cs.parseFormula('p -> q -> r');
	assert.ok(pr.ok && pr.node.k === 'imp' && pr.node.b.k === 'imp');
	const pa = cs.parseFormula('p & q | r');
	assert.ok(pa.ok && pa.node.k === 'or');
	for (const bad of ['', 'p &', '(p', 'p q', 'x', 'p -> ', ')']) assert.equal(cs.parseFormula(bad).ok, false, bad);
});

test('truth tables: order, columns and classification', () => {
	const t = (s) => {
		const r = cs.parseFormula(s);
		assert.ok(r.ok);
		return cs.truthTable(r.ok ? r.node : { k: 'var', name: 'p' });
	};
	const mp = t('(p -> q) & p -> q');
	assert.equal(mp.kind, 'tautology');
	assert.deepEqual(mp.vars, ['p', 'q']);
	assert.deepEqual(mp.columns, ['p → q', '(p → q) ∧ p', '(p → q) ∧ p → q']);
	assert.deepEqual(mp.rows.map((r) => [r.env.p, r.env.q]), [[true, true], [true, false], [false, true], [false, false]]);
	assert.equal(t('p & !p').kind, 'contradiction');
	assert.equal(t('p -> q').kind, 'contingent');
	assert.deepEqual(t('p -> q').rows.map((r) => r.values[0]), [true, false, true, true]);
	assert.equal(t('q | r | s').rows.length, 8);
	assert.deepEqual(t('p').columns, ['p']);
	assert.deepEqual(t('p & p').columns, ['p ∧ p']);
	assert.equal(t('p <-> !!p').kind, 'tautology');
});

test('Venn regions, codes and operations', () => {
	assert.deepEqual(cs.vennRegions(2), ['', 'A', 'B', 'AB']);
	assert.equal(cs.vennRegions(3).length, 8);
	assert.deepEqual(cs.regionLetters(['Mammals', 'Dogs'], 2), ['M', 'D']);
	assert.deepEqual(cs.regionLetters(['Mice', 'Mammals'], 2), ['A', 'B']);
	assert.deepEqual(cs.regionLetters([], 3), ['A', 'B', 'C']);
	assert.equal(cs.codeToRegion('DM', ['M', 'D']), 'AB');
	assert.equal(cs.codeToRegion('', ['M', 'D']), '');
	assert.equal(cs.codeToRegion('X', ['M', 'D']), null);
	assert.equal(cs.regionToCode('AB', ['M', 'D']), 'MD');
	assert.deepEqual(cs.opRegions('union', 2), ['A', 'B', 'AB']);
	assert.deepEqual(cs.opRegions('intersection', 3), ['AB', 'ABC']);
	assert.deepEqual(cs.opRegions('difference', 2), ['A']);
	assert.deepEqual(cs.opRegions('complement', 2), ['', 'B']);
	assert.deepEqual(cs.opRegions('none', 2), []);
	assert.equal(cs.regionDescription('A', ['Mammals', 'Dogs'], 2), 'in Mammals only');
	assert.equal(cs.regionDescription('AB', ['A', 'B', 'C'], 3), 'in A and B, not C');
	assert.equal(cs.regionDescription('', ['A', 'B'], 2), 'outside every circle');
});
