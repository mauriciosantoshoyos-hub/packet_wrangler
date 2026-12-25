import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	ELEMENTS, bohrShells, valenceElectrons, makeParticles, stepGas, relativePressure,
	parseGenotype, gametes, fuse, phenotypeOf, reduceRatio, punnett, genotypeString,
	GENETIC_CODE, AMINO_ACIDS, cleanDna, transcribe, translate,
	formatSI, roundSig, seriesCircuit, parallelCircuit, dividerCircuit, rcCutoff, rcGain, lcResonance, opamp,
	logTicks, pointAlong, resistorPath, argumentStatus, wrapText, formatYear, layoutTimeline
} from './lifeviz.js';

const near = (/** @type {number} */ a, /** @type {number} */ b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test('elements and Bohr shells', () => {
	assert.equal(ELEMENTS.length, 20);
	assert.deepEqual(ELEMENTS.map((e) => e.mass), [1, 4, 7, 9, 11, 12, 14, 16, 19, 20, 23, 24, 27, 28, 31, 32, 35, 40, 39, 40]);
	assert.equal(ELEMENTS[5].symbol, 'C');
	assert.deepEqual(bohrShells(1), [1]);
	assert.deepEqual(bohrShells(10), [2, 8]);
	assert.deepEqual(bohrShells(11), [2, 8, 1]);
	assert.deepEqual(bohrShells(18), [2, 8, 8]);
	assert.deepEqual(bohrShells(19), [2, 8, 8, 1]);
	assert.deepEqual(bohrShells(20), [2, 8, 8, 2]);
	assert.equal(valenceElectrons(6), 4);
	assert.equal(valenceElectrons(17), 7);
	assert.equal(valenceElectrons(2), 2);
});

test('gas particles and pressure', () => {
	const a = makeParticles(10, 100, 100, 50);
	const b = makeParticles(20, 100, 100, 50);
	assert.deepEqual(a, b.slice(0, 10));
	const stepped = stepGas([{ x: 98, y: 50, vx: 10, vy: 0 }], 1, 1, 100, 100, 1);
	assert.ok(stepped[0].vx < 0 && stepped[0].x <= 99);
	const frozen = Object.freeze([Object.freeze({ x: 5, y: 5, vx: 1, vy: 1 })]);
	stepGas(frozen, 0.1, 2, 50, 50, 1); // must not throw on frozen input
	near(relativePressure({ n: 40, t: 600, v: 1 }, { n: 40, t: 300, v: 1 }), 2);
	near(relativePressure({ n: 40, t: 300, v: 0.5 }, { n: 40, t: 300, v: 1 }), 2);
	near(relativePressure({ n: 80, t: 300, v: 1 }, { n: 40, t: 300, v: 1 }), 2);
});

test('genotypes and gametes', () => {
	const g = parseGenotype('aA');
	assert.ok(g.ok);
	if (g.ok) assert.equal(genotypeString(g.genes), 'Aa');
	assert.equal(parseGenotype('Ab').ok, false);
	assert.equal(parseGenotype('AaA').ok, false);
	const d = parseGenotype('AaBb');
	assert.ok(d.ok);
	if (d.ok) assert.deepEqual(gametes(d.genes), ['AB', 'Ab', 'aB', 'ab']);
	assert.equal(fuse('aB', 'Ab'), 'AaBb');
	assert.equal(phenotypeOf('Aabb'), 'A_bb');
	assert.deepEqual(reduceRatio([4, 8, 4]), [1, 2, 1]);
	assert.deepEqual(reduceRatio([9, 3, 3, 1]), [9, 3, 3, 1]);
});

test('Punnett crosses give textbook ratios', () => {
	const genes = (/** @type {string} */ s) => {
		const r = parseGenotype(s);
		if (!r.ok) throw new Error(r.error);
		return r.genes;
	};
	const mono = punnett(genes('Aa'), genes('Aa'));
	assert.deepEqual(mono.genotypes.map((x) => [x.label, x.ratio]), [['AA', 1], ['Aa', 2], ['aa', 1]]);
	assert.deepEqual(mono.phenotypes.map((x) => [x.label, x.ratio]), [['A_', 3], ['aa', 1]]);
	const test1 = punnett(genes('Aa'), genes('aa'));
	assert.deepEqual(test1.genotypes.map((x) => x.ratio), [1, 1]);
	const homo = punnett(genes('AA'), genes('aa'));
	assert.deepEqual(homo.genotypes.map((x) => [x.label, x.ratio]), [['Aa', 1]]);
	const di = punnett(genes('AaBb'), genes('AaBb'));
	assert.equal(di.cells.length, 4);
	assert.deepEqual(di.phenotypes.map((x) => [x.label, x.ratio]), [['A_B_', 9], ['A_bb', 3], ['aaB_', 3], ['aabb', 1]]);
	assert.equal(di.genotypes.length, 9);
	assert.deepEqual(di.genotypes.find((x) => x.label === 'AaBb')?.ratio, 4);
});

test('genetic code table', () => {
	assert.equal(Object.keys(GENETIC_CODE).length, 64);
	assert.equal(GENETIC_CODE.AUG, 'M');
	assert.equal(GENETIC_CODE.UGG, 'W');
	for (const s of ['UAA', 'UAG', 'UGA']) assert.equal(GENETIC_CODE[s], '*');
	assert.equal(Object.values(GENETIC_CODE).filter((a) => a === '*').length, 3);
	assert.equal(GENETIC_CODE.GCC, 'A');
	assert.equal(GENETIC_CODE.UUU, 'F');
	assert.equal(GENETIC_CODE.AAG, 'K');
	assert.equal(GENETIC_CODE.AGA, 'R');
	assert.equal(GENETIC_CODE.CAU, 'H');
	assert.equal(AMINO_ACIDS.K.three, 'Lys');
});

test('transcription and translation', () => {
	assert.equal(cleanDna('at g-c u'), 'ATGCT');
	assert.equal(transcribe('ATGT'), 'AUGU');
	const r = translate('ATGGCCTTTAAGTGA');
	assert.equal(r.mrna, 'AUGGCCUUUAAGUGA');
	assert.equal(r.start, 0);
	assert.equal(r.protein, 'MAFK');
	assert.ok(r.stopped);
	assert.equal(r.codons.length, 5);
	const s = translate('CCATGAAATAGGG');
	assert.equal(s.start, 2);
	assert.equal(s.lead, 'CC');
	assert.equal(s.protein, 'MK');
	assert.equal(s.tail, 'GG');
	assert.equal(s.codons.length, 3);
	assert.equal(translate('ATGTAAGGG').codons[2].afterStop, true);
	const none = translate('GGGCCCA');
	assert.equal(none.start, -1);
	assert.equal(none.protein, 'GP');
	assert.equal(none.tail, 'A');
	assert.equal(none.stopped, false);
});

test('circuit formulas', () => {
	const s = seriesCircuit(9, 1000, 2000);
	near(s.i, 0.003);
	near(s.v1 + s.v2, 9);
	near(s.p, s.p1 + s.p2);
	const p = parallelCircuit(10, 100, 100);
	near(p.r, 50);
	near(p.i, 0.2);
	near(dividerCircuit(12, 1000, 3000).vout, 9);
	near(rcCutoff(1000, 1e-7), 1591.5494309189535);
	near(rcGain(1000, 1000).db, -3.0103, 1e-4);
	near(lcResonance(1e-3, 1e-7), 15915.494309189535);
	const inv = opamp('inverting', 0.5, 1000, 10000, 9);
	near(inv.gain, -10);
	assert.equal(inv.vout, -5);
	assert.equal(inv.clipped, false);
	const clip = opamp('inverting', 1, 1000, 10000, 9);
	assert.equal(clip.vout, -9);
	assert.ok(clip.clipped);
	near(opamp('noninverting', 1, 1000, 1000, 9).vout, 2);
	assert.equal(formatSI(4700, 'Ω'), '4.7 kΩ');
	assert.equal(formatSI(1e-7, 'F'), '100 nF');
	assert.equal(formatSI(1, 'V'), '1 V');
	assert.equal(formatSI(999.9, 'Ω'), '1 kΩ');
	assert.equal(roundSig(4712.3), 4700);
	assert.deepEqual(logTicks(5, 2000), [10, 100, 1000]);
});

test('schematic helpers', () => {
	assert.ok(resistorPath([0, 0], [100, 0]).startsWith('M0.0 0.0'));
	assert.deepEqual(pointAlong([[0, 0], [10, 0], [10, 10], [0, 10]], 0.25), [10, 0]);
	assert.deepEqual(pointAlong([[0, 0], [10, 0], [10, 10], [0, 10]], 1.125), [5, 0]);
});

test('arguments', () => {
	assert.equal(argumentStatus(true, [false, false]), 'follows');
	assert.equal(argumentStatus(true, [false, true]), 'doubted');
	assert.equal(argumentStatus(false, [false]), 'invalid');
	assert.deepEqual(wrapText('All men are mortal', 8), ['All men', 'are', 'mortal']);
	assert.deepEqual(wrapText('abcdefghij', 4), ['abcd', 'efgh', 'ij']);
});

test('years and timeline layout', () => {
	assert.equal(formatYear(-428), '428 BC');
	assert.equal(formatYear(354), 'AD 354');
	assert.equal(formatYear(1905), '1905');
	assert.equal(formatYear(-13000), '13,000 BC');
	const ev = [{ year: 1905, label: 'c' }, { year: -428, label: 'a' }, { year: 354, label: 'b' }];
	const lay = layoutTimeline(ev, 0, 600);
	assert.deepEqual(lay.items.map((e) => e.index), [1, 2, 0]);
	assert.deepEqual(lay.items.map((e) => e.side), [1, -1, 1]);
	assert.ok(lay.items[0].x > 0 && lay.items[2].x < 600);
	const crowded = layoutTimeline([1, 2, 3, 4, 5, 6, 7, 8].map((y) => ({ year: y, label: 'a much longer label than usual' })), 0, 600);
	assert.ok(crowded.lanes >= 2);
	assert.equal(layoutTimeline([], 0, 600).items.length, 0);
});
