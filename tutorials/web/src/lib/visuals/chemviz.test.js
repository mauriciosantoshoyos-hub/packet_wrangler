import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	MOLECULES, moleculeById, bondAngle, chirality, projectMolecule, rotatePoint,
	ELEMENTS_36, electronConfiguration, orbitalBoxes, configString, unpairedElectrons, isAufbauException,
	substanceById, phaseAt, boundaryAt, meltingTemperature, boilingTemperature, phaseCurves, ATM,
	titrationPH, equivalenceVolume, titrationCurve, titrationStage, INDICATORS, indicatorColor,
	osmosisState, TREES, layoutTree, mrca, tipsUnder, sharedTraits, pyramidLevels
} from './chemviz.js';

const near = (/** @type {number} */ a, /** @type {number} */ b, eps = 0.05) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
/** @param {string} id @param {string} el */
const ligands = (id, el) => moleculeById(id).atoms.map((a, i) => [a.el, i]).filter(([e, i]) => e === el && i !== 0).map(([, i]) => Number(i));

test('VSEPR bond angles', () => {
	near(bondAngle(moleculeById('water'), 1, 0, 2), 104.5, 0.01);
	const [a, b, c] = ligands('ammonia', 'H');
	near(bondAngle(moleculeById('ammonia'), a, 0, b), 107, 0.01);
	near(bondAngle(moleculeById('ammonia'), b, 0, c), 107, 0.01);
	near(bondAngle(moleculeById('methane'), 1, 0, 2), 109.47, 0.01);
	near(bondAngle(moleculeById('methane'), 3, 0, 4), 109.47, 0.01);
	near(bondAngle(moleculeById('carbon-dioxide'), 1, 0, 2), 180, 1e-9);
	near(bondAngle(moleculeById('boron-trifluoride'), 1, 0, 2), 120, 1e-9);
	const pcl5 = moleculeById('phosphorus-pentachloride');
	near(bondAngle(pcl5, 1, 0, 2), 180, 1e-9);
	near(bondAngle(pcl5, 1, 0, 3), 90, 1e-9);
	near(bondAngle(pcl5, 3, 0, 4), 120, 1e-9);
	const sf6 = moleculeById('sulfur-hexafluoride');
	near(bondAngle(sf6, 1, 0, 3), 90, 1e-9);
	near(bondAngle(sf6, 1, 0, 2), 180, 1e-9);
	const ethene = moleculeById('ethene');
	near(bondAngle(ethene, 1, 0, 2), 120, 0.01);
	assert.ok(ethene.atoms.every((x) => Math.abs(x.p[2]) < 1e-12), 'ethene is planar');
	near(bondAngle(moleculeById('ethyne'), 2, 0, 1), 180, 1e-9);
	const bz = moleculeById('benzene');
	near(bondAngle(bz, 5, 0, 1), 120, 1e-9);
	assert.equal(bz.bonds.filter((x) => x.order === 1.5).length, 6);
	const eth = moleculeById('ethanol');
	near(bondAngle(eth, 0, 1, 2), 109.47, 0.01);
	for (const h of [4, 5, 6]) near(bondAngle(eth, h, 0, 1), 109.47, 0.01);
	near(bondAngle(eth, 7, 1, 8), 109.47, 0.01);
	assert.equal(moleculeById('nope').id, 'water');
	assert.equal(MOLECULES.length, 12);
});

test('bond orders and lone pairs', () => {
	assert.ok(moleculeById('carbon-dioxide').bonds.every((b) => b.order === 2));
	assert.equal(moleculeById('ethene').bonds[0].order, 2);
	assert.equal(moleculeById('ethyne').bonds[0].order, 3);
	assert.equal(moleculeById('water').lps.length, 2);
	assert.equal(moleculeById('ammonia').lps.length, 1);
	assert.equal(moleculeById('methane').lps.length, 0);
	assert.equal(moleculeById('ethanol').lps.length, 2);
});

test('chirality and mirror images', () => {
	const m = moleculeById('chiral-pair');
	// atoms: C, H, F, Cl, Br — CIP priority Br > Cl > F > H
	const label = chirality(m, 0, [4, 3, 2, 1]);
	const mirrored = { ...m, atoms: m.atoms.map((a) => ({ ...a, p: /** @type {[number, number, number]} */ ([-a.p[0], a.p[1], a.p[2]]) })) };
	assert.notEqual(chirality(mirrored, 0, [4, 3, 2, 1]), label);
	// A hand-built R centre: priorities 1→2→3 clockwise seen with 4 pointing away (−z).
	const r = { ...m, atoms: [{ el: 'C', p: [0, 0, 0] }, { el: 'Br', p: [1, 0, 0.33] }, { el: 'Cl', p: [-0.5, -0.866, 0.33] }, { el: 'F', p: [-0.5, 0.866, 0.33] }, { el: 'H', p: [0, 0, -1] }] };
	assert.equal(chirality(/** @type {any} */ (r), 0, [1, 2, 3, 4]), 'R');
	assert.ok(m.mirror);
});

test('projection is depth-sorted and keeps shape', () => {
	const items = projectMolecule(moleculeById('methane'), 0.7, 0.4, { width: 600, height: 360 });
	assert.equal(items.filter((i) => i.kind === 'atom').length, 5);
	assert.equal(items.filter((i) => i.kind === 'bond').length, 8, 'each bond drawn as two halves');
	for (let i = 1; i < items.length; i++) assert.ok(items[i].z >= items[i - 1].z);
	const pair = projectMolecule(moleculeById('chiral-pair'), 0.3, 0.2, { width: 600, height: 360 });
	assert.equal(pair.filter((i) => i.kind === 'atom').length, 10);
	const p = rotatePoint([1, 2, 3], 1.1, -0.4);
	near(Math.hypot(...p), Math.hypot(1, 2, 3), 1e-12);
	assert.equal(projectMolecule(moleculeById('water'), 0, 0, { width: 600, height: 360, lonePairs: false }).filter((i) => i.kind === 'lp').length, 0);
});

test('electron configurations', () => {
	assert.equal(ELEMENTS_36.length, 36);
	assert.equal(ELEMENTS_36[25].symbol, 'Fe');
	assert.equal(configString(26, true), '[Ar] 3d⁶ 4s²');
	assert.equal(configString(26), '1s² 2s² 2p⁶ 3s² 3p⁶ 3d⁶ 4s²');
	assert.equal(configString(24, true), '[Ar] 3d⁵ 4s¹');
	assert.equal(configString(29, true), '[Ar] 3d¹⁰ 4s¹');
	assert.equal(configString(1, true), '1s¹');
	assert.equal(configString(2, true), '1s²');
	assert.equal(configString(3, true), '[He] 2s¹');
	assert.equal(configString(11, true), '[Ne] 3s¹');
	assert.equal(configString(19, true), '[Ar] 4s¹');
	assert.equal(configString(31, true), '[Ar] 3d¹⁰ 4s² 4p¹');
	assert.equal(configString(36, true), '[Ar] 3d¹⁰ 4s² 4p⁶');
	assert.ok(isAufbauException(24) && isAufbauException(29) && !isAufbauException(26));
	for (let z = 1; z <= 36; z++) assert.equal(electronConfiguration(z).reduce((t, s) => t + s.electrons, 0), z);
	assert.deepEqual(orbitalBoxes(4, 1), [{ up: true, down: true }, { up: true, down: false }, { up: true, down: false }]);
	assert.deepEqual(orbitalBoxes(2, 1), [{ up: true, down: false }, { up: true, down: false }, { up: false, down: false }]);
	assert.equal(unpairedElectrons(8), 2);
	assert.equal(unpairedElectrons(7), 3);
	assert.equal(unpairedElectrons(24), 6);
	assert.equal(unpairedElectrons(26), 4);
	assert.equal(unpairedElectrons(29), 1);
});

test('phase diagram: water', () => {
	const w = substanceById('water');
	assert.equal(phaseAt(w, 25, ATM), 'liquid');
	assert.equal(phaseAt(w, -10, ATM), 'solid');
	assert.equal(phaseAt(w, 120, ATM), 'gas');
	assert.equal(phaseAt(w, 400, 3e7), 'supercritical');
	assert.equal(phaseAt(w, -10, 50), 'gas');
	assert.equal(phaseAt(w, -2, 5e7), 'liquid', 'pressure melts ice');
	near(boilingTemperature(w, ATM), 99.97, 0.05);
	near(meltingTemperature(w, ATM), 0.0, 0.01);
	assert.ok(meltingTemperature(w, 1e8) < meltingTemperature(w, 1e6), 'negative slope');
	near(w.vaporization(w.triple.t), 611.657, 0.01);
	near(w.vaporization(w.critical.t) / 1e6, 22.064, 0.001);
	assert.ok(boundaryAt(w, 100, ATM).includes('boiling'));
	assert.ok(boundaryAt(w, 0.01, 611.657).startsWith('Triple'));
	assert.equal(boundaryAt(w, 50, ATM), '');
	const c = phaseCurves(w);
	assert.ok(c.melting.length > 10 && c.vaporization.length > 10);
});

test('phase diagram: carbon dioxide', () => {
	const c = substanceById('carbon-dioxide');
	near(c.triple.p / ATM, 5.11, 0.01);
	near(c.critical.p / ATM, 72.8, 0.05);
	near(boilingTemperature(c, ATM), -78.5, 0.1);
	assert.equal(phaseAt(c, -80, ATM), 'solid');
	assert.equal(phaseAt(c, -60, ATM), 'gas');
	assert.equal(phaseAt(c, 25, ATM), 'gas');
	assert.equal(phaseAt(c, -30, 50 * ATM), 'liquid');
	assert.equal(phaseAt(c, 40, 100 * ATM), 'supercritical');
	assert.ok(meltingTemperature(c, 500 * ATM) > c.triple.t, 'positive slope');
	near(c.vaporization(c.triple.t) / ATM, 5.11, 0.01);
});

test('titration pH', () => {
	const weak = { acid: /** @type {const} */ ('weak'), pKa: 4.76 };
	const strong = { acid: /** @type {const} */ ('strong') };
	assert.equal(equivalenceVolume(weak), 25);
	near(titrationPH(strong, 0), 1, 1e-6);
	near(titrationPH(strong, 25), 7, 1e-6);
	near(titrationPH(strong, 50), 14 + Math.log10(0.1 * 25 / 75), 1e-6);
	near(titrationPH(weak, 0), 2.88, 0.02);
	near(titrationPH(weak, 12.5), 4.76, 0.05);
	near(titrationPH(weak, 25), 8.72, 0.05);
	near(titrationPH(weak, 50), titrationPH(strong, 50), 0.01);
	// Henderson–Hasselbalch in the buffer region
	near(titrationPH(weak, 5), 4.76 + Math.log10(5 / 20), 0.03);
	near(titrationPH({ acid: 'weak', pKa: 7 }, 12.5), 7, 0.05);
	const curve = titrationCurve(weak, 50, 100);
	for (let i = 1; i < curve.length; i++) assert.ok(curve[i][1] > curve[i - 1][1]);
	assert.ok(titrationStage(weak, 12.5).includes('pKa'));
	assert.ok(titrationStage(weak, 25).includes('> 7'));
});

test('indicator colours', () => {
	const pp = INDICATORS.phenolphthalein;
	assert.equal(indicatorColor(pp, 7).name, 'colourless');
	assert.equal(indicatorColor(pp, 11).name, 'pink');
	assert.equal(indicatorColor(INDICATORS['methyl-orange'], 2).name, 'red');
	assert.equal(indicatorColor(INDICATORS['methyl-orange'], 5).name, 'yellow');
	assert.equal(indicatorColor(INDICATORS['bromothymol-blue'], 5).name, 'yellow');
	assert.equal(indicatorColor(INDICATORS['bromothymol-blue'], 6.8).name, 'green (changing)');
	assert.equal(indicatorColor(INDICATORS['bromothymol-blue'], 8).name, 'blue');
});

test('osmosis', () => {
	assert.equal(osmosisState('animal', 'hypotonic').water, 'in');
	assert.match(osmosisState('animal', 'hypotonic').result, /lysis/);
	assert.match(osmosisState('animal', 'hypertonic').result, /crenation/);
	assert.equal(osmosisState('animal', 'isotonic').water, 'none');
	assert.match(osmosisState('plant', 'hypotonic').result, /Turgid/);
	assert.match(osmosisState('plant', 'isotonic').result, /Flaccid/);
	assert.match(osmosisState('plant', 'hypertonic').result, /Plasmolysed/);
	assert.equal(osmosisState('plant', 'hypertonic').water, 'out');
});

test('cladograms and common ancestors', () => {
	const v = layoutTree(TREES.vertebrates.root);
	assert.equal(v.tips, 8);
	/** @param {string} n */
	const id = (n) => v.nodes.findIndex((x) => x.name === n);
	const birdCroc = mrca(v.nodes, id('Bird'), id('Crocodile'));
	assert.deepEqual(tipsUnder(v.nodes, birdCroc).toSorted(), ['Bird', 'Crocodile']);
	const birdLizard = mrca(v.nodes, id('Bird'), id('Lizard'));
	assert.deepEqual(tipsUnder(v.nodes, birdLizard).toSorted(), ['Bird', 'Crocodile', 'Lizard']);
	const frogMammal = mrca(v.nodes, id('Frog'), id('Mammal'));
	assert.equal(v.nodes[frogMammal].clade, 'Tetrapods');
	assert.deepEqual(sharedTraits(v.nodes, frogMammal), ['backbone', 'jaws', 'bony skeleton', 'four limbs']);
	assert.equal(mrca(v.nodes, id('Lamprey'), id('Bird')), 0);
	const p = layoutTree(TREES.primates.root);
	/** @param {string} n */
	const pid = (n) => p.nodes.findIndex((x) => x.name === n);
	assert.deepEqual(tipsUnder(p.nodes, mrca(p.nodes, pid('Human'), pid('Chimpanzee'))).toSorted(), ['Chimpanzee', 'Human']);
	assert.deepEqual(tipsUnder(p.nodes, mrca(p.nodes, pid('Human'), pid('Gorilla'))).length, 3);
	const d = layoutTree(TREES.domains.root);
	/** @param {string} n */
	const did = (n) => d.nodes.findIndex((x) => x.name === n);
	assert.deepEqual(tipsUnder(d.nodes, mrca(d.nodes, did('Archaea'), did('Eukarya'))).toSorted(), ['Archaea', 'Eukarya']);
	assert.ok(v.nodes.filter((n) => n.tip).every((n) => n.x === v.depth));
});

test('energy pyramid', () => {
	const l = pyramidLevels(10000, 10);
	assert.deepEqual(l.map((x) => Math.round(x.energy * 1e6) / 1e6), [10000, 1000, 100, 10]);
	assert.equal(pyramidLevels(10000, 20).length, 5);
	near(pyramidLevels(10000, 20)[4].energy, 16, 1e-9);
	assert.equal(pyramidLevels(10000, 5).length, 4);
});
