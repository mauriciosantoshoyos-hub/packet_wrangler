// Pure logic behind the chemistry and biology visuals: 3-D molecules, orbital
// filling, phase diagrams, titration curves, osmosis, cladograms and energy
// pyramids. Nothing here touches the DOM or mutates its inputs, so every piece
// can be tested with node:test.

import { superscript } from '../expr.js';

// ================================================================ vectors

/** @typedef {[number, number, number]} Vec3 */

/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param {Vec3} a @param {number} k @returns {Vec3} */
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
/** @param {Vec3} a @param {Vec3} b @returns {number} */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** @param {Vec3} a @param {Vec3} b @returns {Vec3} */
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** @param {Vec3} a @returns {Vec3} */
const unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
const DEG = Math.PI / 180;

/**
 * Angle in degrees between two directions.
 * @param {Vec3} a the first direction
 * @param {Vec3} b the second direction
 * @returns {number} the angle in degrees, 0 to 180
 */
export function angleBetween(a, b) {
	const c = dot(unit(a), unit(b));
	return Math.acos(Math.max(-1, Math.min(1, c))) / DEG;
}

/**
 * The two remaining tetrahedral directions at an atom that already has bonds
 * along U1 and U2 (they sit in the plane bisecting U1 and U2, 109.5° apart).
 * @param {Vec3} u1 direction of the first existing bond
 * @param {Vec3} u2 direction of the second existing bond
 * @returns {[Vec3, Vec3]}
 */
function otherTwo(u1, u2) {
	const m = unit(mul(add(unit(u1), unit(u2)), -1));
	const n = unit(cross(u1, u2));
	const h = (109.4712 / 2) * DEG;
	return [add(mul(m, Math.cos(h)), mul(n, Math.sin(h))), add(mul(m, Math.cos(h)), mul(n, -Math.sin(h)))];
}

// ================================================================ molecules

/**
 * @typedef {{ el: string, p: Vec3 }} Atom3
 * @typedef {{ a: number, b: number, order: number }} Bond3
 * @typedef {{ at: number, dir: Vec3 }} LonePair3
 * @typedef {{
 *   id: string, name: string, formula: string, shape: string, angles: string,
 *   lonePairs: string, note: string, atoms: Atom3[], bonds: Bond3[], lps: LonePair3[],
 *   ring?: { center: Vec3, radius: number, normal: Vec3 }, mirror?: boolean, view: [number, number]
 * }} Molecule
 */

/** Display radius of each element's ball, in ångström-like units. */
export const ATOM_RADIUS = Object.freeze(
	/** @type {Record<string, number>} */ ({ H: 0.25, C: 0.38, N: 0.36, O: 0.35, F: 0.33, Cl: 0.45, Br: 0.5, B: 0.36, P: 0.46, S: 0.45 })
);

/**
 * CPK-like element colours (fill, outline, label colour). These are the one
 * place a visual uses fixed colours: chemists recognise them on sight.
 */
export const CPK = Object.freeze(
	/** @type {Record<string, { fill: string, stroke: string, text: string }>} */ ({
		H: { fill: '#ffffff', stroke: '#6b7280', text: '#111111' },
		C: { fill: '#404040', stroke: '#1a1a1a', text: '#ffffff' },
		O: { fill: '#e02424', stroke: '#8a1010', text: '#ffffff' },
		N: { fill: '#3050f8', stroke: '#16288f', text: '#ffffff' },
		F: { fill: '#90e050', stroke: '#4f8a22', text: '#111111' },
		Cl: { fill: '#1fbf1f', stroke: '#0f6b0f', text: '#111111' },
		Br: { fill: '#a62929', stroke: '#5c1111', text: '#ffffff' },
		B: { fill: '#ffb5b5', stroke: '#b56d6d', text: '#111111' },
		P: { fill: '#ff8000', stroke: '#a35200', text: '#111111' },
		S: { fill: '#f0d020', stroke: '#9c8510', text: '#111111' }
	})
);

/**
 * A central atom with ligands of one element along the given directions.
 * @param {string} center the central element
 * @param {string} ligand the outer element
 * @param {Vec3[]} dirs unit directions of the bonds
 * @param {number} length the bond length
 * @param {number} order the bond order
 * @returns {{ atoms: Atom3[], bonds: Bond3[] }}
 */
function star(center, ligand, dirs, length, order) {
	return {
		atoms: [{ el: center, p: [0, 0, 0] }, ...dirs.map((d) => ({ el: ligand, p: mul(unit(d), length) }))],
		bonds: dirs.map((_, i) => ({ a: 0, b: i + 1, order }))
	};
}

/** @param {number} deg @returns {Vec3} a unit vector in the x–z plane */
const inXZ = (deg) => [Math.cos(deg * DEG), 0, Math.sin(deg * DEG)];
/** @param {number} deg @returns {Vec3} a unit vector in the x–y plane */
const inXY = (deg) => [Math.cos(deg * DEG), Math.sin(deg * DEG), 0];

/** @type {Vec3[]} */
const TETRA = [unit([1, 1, 1]), unit([1, -1, -1]), unit([-1, 1, -1]), unit([-1, -1, 1])];

/** @returns {Molecule} */
function water() {
	const h = (104.5 / 2) * DEG;
	/** @type {Vec3[]} */
	const dirs = [[Math.sin(h), -Math.cos(h), 0], [-Math.sin(h), -Math.cos(h), 0]];
	const [l1, l2] = otherTwo(dirs[0], dirs[1]);
	return {
		id: 'water', name: 'Water', formula: 'H₂O', shape: 'Bent', angles: 'H–O–H 104.5°', lonePairs: '2 on O',
		note: 'Four electron groups around O (2 bonds + 2 lone pairs) point roughly tetrahedrally; the lone pairs push the H atoms closer, from 109.5° to 104.5°.',
		...star('O', 'H', dirs, 0.96, 1), lps: [{ at: 0, dir: l1 }, { at: 0, dir: l2 }], view: [0.5, 0.25]
	};
}

/** @returns {Molecule} */
function ammonia() {
	const theta = 107 * DEG;
	const ca = Math.sqrt((2 * Math.cos(theta) + 1) / 3);
	const sa = Math.sqrt(1 - ca * ca);
	/** @type {Vec3[]} */
	const dirs = [90, 210, 330].map((f) => /** @type {Vec3} */ ([sa * Math.cos(f * DEG), -ca, sa * Math.sin(f * DEG)]));
	return {
		id: 'ammonia', name: 'Ammonia', formula: 'NH₃', shape: 'Trigonal pyramidal', angles: 'H–N–H 107°', lonePairs: '1 on N',
		note: 'Four electron groups (3 bonds + 1 lone pair); the lone pair squeezes the bonds from 109.5° to 107°.',
		...star('N', 'H', dirs, 1.01, 1), lps: [{ at: 0, dir: [0, 1, 0] }], view: [0.4, 0.35]
	};
}

/** @returns {Molecule} */
function methane() {
	return {
		id: 'methane', name: 'Methane', formula: 'CH₄', shape: 'Tetrahedral', angles: 'H–C–H 109.5°', lonePairs: '0 on C',
		note: 'Four bonding pairs spread as far apart as possible in 3-D: a tetrahedron.',
		...star('C', 'H', TETRA, 1.09, 1), lps: [], view: [0.5, 0.3]
	};
}

/** @returns {Molecule} */
function carbonDioxide() {
	return {
		id: 'carbon-dioxide', name: 'Carbon dioxide', formula: 'CO₂', shape: 'Linear', angles: 'O=C=O 180°', lonePairs: '0 on C',
		note: 'Two electron groups (two double bonds) around C sit on opposite sides: a straight line.',
		...star('C', 'O', [[1, 0, 0], [-1, 0, 0]], 1.16, 2), lps: [], view: [0.5, 0.3]
	};
}

/** @returns {Molecule} */
function boronTrifluoride() {
	return {
		id: 'boron-trifluoride', name: 'Boron trifluoride', formula: 'BF₃', shape: 'Trigonal planar', angles: 'F–B–F 120°', lonePairs: '0 on B',
		note: 'Three bonding pairs and no lone pairs: flat, 120° apart. Boron has only 6 valence electrons here.',
		...star('B', 'F', [90, 210, 330].map(inXY), 1.31, 1), lps: [], view: [0.3, 0.5]
	};
}

/** @returns {Molecule} */
function phosphorusPentachloride() {
	return {
		id: 'phosphorus-pentachloride', name: 'Phosphorus pentachloride', formula: 'PCl₅', shape: 'Trigonal bipyramidal',
		angles: '90° axial–equatorial, 120° equatorial, 180° axial', lonePairs: '0 on P',
		note: 'Five bonding pairs: three around the "equator" at 120°, two on the axis at 90° to them.',
		...star('P', 'Cl', [[0, 1, 0], [0, -1, 0], ...[0, 120, 240].map(inXZ)], 2.04, 1), lps: [], view: [0.35, 0.25]
	};
}

/** @returns {Molecule} */
function sulfurHexafluoride() {
	return {
		id: 'sulfur-hexafluoride', name: 'Sulfur hexafluoride', formula: 'SF₆', shape: 'Octahedral', angles: 'F–S–F 90° (180° opposite)', lonePairs: '0 on S',
		note: 'Six bonding pairs point along ±x, ±y and ±z: every neighbouring pair is 90° apart.',
		...star('S', 'F', [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], 1.56, 1), lps: [], view: [0.45, 0.35]
	};
}

/** @returns {Molecule} */
function ethene() {
	const c = 0.67;
	/** @type {Atom3[]} */
	const atoms = [
		{ el: 'C', p: [-c, 0, 0] }, { el: 'C', p: [c, 0, 0] },
		...[[-1, 1], [-1, -1], [1, 1], [1, -1]].map(([sx, sy]) => ({ el: 'H', p: /** @type {Vec3} */ ([sx * (c + 1.09 * 0.5), sy * 1.09 * Math.sin(60 * DEG), 0]) }))
	];
	return {
		id: 'ethene', name: 'Ethene (ethylene)', formula: 'C₂H₄', shape: 'Trigonal planar at each C; whole molecule flat',
		angles: '≈120° (H–C–H 117°, H–C=C 121.5°)', lonePairs: '0 on each C',
		note: 'The C=C double bond is one σ bond plus one π bond; the π bond keeps all six atoms in one plane and stops rotation.',
		atoms, bonds: [{ a: 0, b: 1, order: 2 }, { a: 0, b: 2, order: 1 }, { a: 0, b: 3, order: 1 }, { a: 1, b: 4, order: 1 }, { a: 1, b: 5, order: 1 }],
		lps: [], view: [0.45, 0.6]
	};
}

/** @returns {Molecule} */
function ethyne() {
	const c = 0.6;
	return {
		id: 'ethyne', name: 'Ethyne (acetylene)', formula: 'C₂H₂', shape: 'Linear', angles: 'H–C≡C 180°', lonePairs: '0 on each C',
		note: 'A C≡C triple bond (one σ + two π) and one C–H bond per carbon: two electron groups each, so a straight line.',
		atoms: [{ el: 'C', p: [-c, 0, 0] }, { el: 'C', p: [c, 0, 0] }, { el: 'H', p: [-c - 1.06, 0, 0] }, { el: 'H', p: [c + 1.06, 0, 0] }],
		bonds: [{ a: 0, b: 1, order: 3 }, { a: 0, b: 2, order: 1 }, { a: 1, b: 3, order: 1 }],
		lps: [], view: [0.5, 0.3]
	};
}

/** @returns {Molecule} */
function benzene() {
	const ks = [0, 1, 2, 3, 4, 5];
	return {
		id: 'benzene', name: 'Benzene', formula: 'C₆H₆', shape: 'Planar hexagon', angles: 'C–C–C 120°', lonePairs: '0 on each C',
		note: 'All six C–C bonds are the same length (1.40 Å): the π electrons are shared around the whole ring, drawn as the circle.',
		atoms: [
			...ks.map((k) => ({ el: 'C', p: mul(inXY(60 * k + 30), 1.4) })),
			...ks.map((k) => ({ el: 'H', p: mul(inXY(60 * k + 30), 2.48) }))
		],
		bonds: [...ks.map((k) => ({ a: k, b: (k + 1) % 6, order: 1.5 })), ...ks.map((k) => ({ a: k, b: k + 6, order: 1 }))],
		ring: { center: [0, 0, 0], radius: 0.85, normal: [0, 0, 1] },
		lps: [], view: [0.3, 0.75]
	};
}

/** @returns {Molecule} */
function ethanol() {
	const h = (109.4712 / 2) * DEG;
	const s = Math.sin(h);
	const c = Math.cos(h);
	/** @type {Vec3} */ const up = [s, c, 0];
	/** @type {Vec3} */ const down = [s, -c, 0];
	/** @type {Vec3} */ const c1 = [-1.2, -0.3, 0];
	const c2 = add(c1, mul(up, 1.53));
	const o = add(c2, mul(down, 1.43));
	const ho = add(o, mul(up, 0.96));
	const toPrevC1 = mul(down, -1); // C1's in-plane H continues the zig-zag
	const [h1a, h1b] = otherTwo(toPrevC1, up);
	const [h2a, h2b] = otherTwo(mul(up, -1), down);
	const [lpa, lpb] = otherTwo(mul(down, -1), up);
	/** @type {Atom3[]} */
	const atoms = [
		{ el: 'C', p: c1 }, { el: 'C', p: c2 }, { el: 'O', p: o }, { el: 'H', p: ho },
		{ el: 'H', p: add(c1, mul(toPrevC1, 1.09)) }, { el: 'H', p: add(c1, mul(h1a, 1.09)) }, { el: 'H', p: add(c1, mul(h1b, 1.09)) },
		{ el: 'H', p: add(c2, mul(h2a, 1.09)) }, { el: 'H', p: add(c2, mul(h2b, 1.09)) }
	];
	return {
		id: 'ethanol', name: 'Ethanol', formula: 'C₂H₅OH', shape: 'Tetrahedral at each C; bent at O',
		angles: '≈109.5° around each C; C–O–H ≈108.5°', lonePairs: '2 on O',
		note: 'Every C has four single bonds (tetrahedral); O has two bonds and two lone pairs, so the C–O–H part is bent like water.',
		atoms,
		bonds: [{ a: 0, b: 1, order: 1 }, { a: 1, b: 2, order: 1 }, { a: 2, b: 3, order: 1 }, ...[4, 5, 6].map((b) => ({ a: 0, b, order: 1 })), ...[7, 8].map((b) => ({ a: 1, b, order: 1 }))],
		lps: [{ at: 2, dir: lpa }, { at: 2, dir: lpb }], view: [0.35, 0.3]
	};
}

/** @returns {Molecule} */
function chiralPair() {
	const els = ['H', 'F', 'Cl', 'Br'];
	const len = /** @type {Record<string, number>} */ ({ H: 1.09, F: 1.35, Cl: 1.77, Br: 1.94 });
	/** @type {Vec3[]} */
	const dirs = [[0, 1, 0], ...[90, 210, 330].map((f) => /** @type {Vec3} */ ([0.9428 * Math.cos(f * DEG), -1 / 3, 0.9428 * Math.sin(f * DEG)]))];
	return {
		id: 'chiral-pair', name: 'Bromochlorofluoromethane (mirror pair)', formula: 'CHFClBr', shape: 'Tetrahedral, chiral centre',
		angles: '≈109.5°', lonePairs: '0 on C',
		note: 'Four different groups on one carbon: the two mirror images (enantiomers) cannot be turned to match, like left and right hands.',
		atoms: [{ el: 'C', p: [0, 0, 0] }, ...els.map((el, i) => ({ el, p: mul(dirs[i], len[el]) }))],
		bonds: els.map((_, i) => ({ a: 0, b: i + 1, order: 1 })),
		lps: [], mirror: true, view: [0.3, 0.2]
	};
}

/** Every molecule the viewer offers, in picker order. */
export const MOLECULES = Object.freeze([
	water(), carbonDioxide(), methane(), ammonia(), boronTrifluoride(), phosphorusPentachloride(),
	sulfurHexafluoride(), ethene(), ethyne(), benzene(), ethanol(), chiralPair()
]);

/**
 * Look up a molecule by id, falling back to water.
 * @param {string} id the molecule's id, such as "methane"
 * @returns {Molecule}
 */
export function moleculeById(id) {
	return MOLECULES.find((m) => m.id === id) ?? MOLECULES[0];
}

/**
 * Angle in degrees at atom B between bonds B–A and B–C.
 * @param {Molecule} mol the molecule
 * @param {number} a index of the first outer atom
 * @param {number} b index of the vertex atom
 * @param {number} c index of the second outer atom
 * @returns {number}
 */
export function bondAngle(mol, a, b, c) {
	return angleBetween(sub(mol.atoms[a].p, mol.atoms[b].p), sub(mol.atoms[c].p, mol.atoms[b].p));
}

/**
 * R or S label (Cahn–Ingold–Prelog) of a stereocentre, from 3-D positions.
 * @param {Molecule} mol the molecule
 * @param {number} center index of the stereocentre
 * @param {number[]} byPriority indices of its four neighbours, highest priority first
 * @returns {'R' | 'S'}
 */
export function chirality(mol, center, byPriority) {
	const c = mol.atoms[center].p;
	const [v1, v2, v3] = byPriority.slice(0, 3).map((i) => sub(mol.atoms[i].p, c));
	// Seen with the lowest priority pointing away, 1 → 2 → 3 clockwise is R.
	return dot(cross(v1, v2), v3) < 0 ? 'R' : 'S';
}

/**
 * Turn a point by YAW about the vertical axis, then PITCH about the horizontal one.
 * @param {Vec3} p the point
 * @param {number} yaw radians about y
 * @param {number} pitch radians about x
 * @returns {Vec3} the turned point (z points at the viewer)
 */
export function rotatePoint(p, yaw, pitch) {
	const [x, y, z] = p;
	const x1 = x * Math.cos(yaw) + z * Math.sin(yaw);
	const z1 = -x * Math.sin(yaw) + z * Math.cos(yaw);
	return [x1, y * Math.cos(pitch) - z1 * Math.sin(pitch), y * Math.sin(pitch) + z1 * Math.cos(pitch)];
}

/**
 * @typedef {{ kind: 'atom', z: number, x: number, y: number, r: number, el: string }} AtomItem
 * @typedef {{ kind: 'bond', z: number, lines: [number, number, number, number][], width: number }} BondItem
 * @typedef {{ kind: 'lp', z: number, x: number, y: number, r: number, ux: number, uy: number }} LonePairItem
 * @typedef {{ kind: 'ring', z: number, points: string, width: number }} RingItem
 * @typedef {AtomItem | BondItem | LonePairItem | RingItem} DrawItem
 */

/**
 * Project a molecule into screen space with perspective, sorted far to near
 * (painter's order) so drawing in order hides the back correctly. A mirror
 * pair is drawn twice, the right copy the mirror image of the left.
 * @param {Molecule} mol the molecule
 * @param {number} yaw turn about the vertical axis, radians
 * @param {number} pitch turn about the horizontal axis, radians
 * @param {{ width: number, height: number, lonePairs?: boolean }} view the drawing size and whether to draw lone pairs
 * @returns {DrawItem[]}
 */
export function projectMolecule(mol, yaw, pitch, { width, height, lonePairs = true }) {
	const reach = Math.max(...mol.atoms.map((a) => Math.hypot(...a.p) + (ATOM_RADIUS[a.el] ?? 0.4)), 1);
	const copies = mol.mirror ? [-1, 1] : [0];
	const span = mol.mirror ? Math.min(width / 2, height) : Math.min(width, height);
	const scale = (0.36 * span) / reach;
	const camera = 4 * reach;
	/** @param {Vec3} p @param {number} side @returns {{ x: number, y: number, z: number, s: number }} */
	const toScreen = (p, side) => {
		const q = rotatePoint(p, yaw, pitch);
		const m = side === 1 ? [-q[0], q[1], q[2]] : q;
		const s = camera / (camera - m[2]);
		const cx = width / 2 + side * (width / 4);
		return { x: cx + m[0] * scale * s, y: height / 2 - m[1] * scale * s, z: m[2], s };
	};
	return copies
		.flatMap((side) => {
			const pts = mol.atoms.map((a) => toScreen(a.p, side));
			/** @type {DrawItem[]} */
			const atoms = mol.atoms.map((a, i) => ({ kind: 'atom', z: pts[i].z, x: pts[i].x, y: pts[i].y, r: (ATOM_RADIUS[a.el] ?? 0.4) * scale * pts[i].s, el: a.el }));
			// Each bond is drawn as two halves, each just behind its own atom, so a
			// stick seems to come out of the ball's edge instead of crossing it.
			/** @type {DrawItem[]} */
			const bonds = mol.bonds.flatMap((b) => {
				const [p, q] = [pts[b.a], pts[b.b]];
				const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
				const [nx, ny] = [-(q.y - p.y) / len, (q.x - p.x) / len];
				const gap = 0.09 * scale * ((p.s + q.s) / 2);
				const offs = b.order === 3 ? [-gap, 0, gap] : b.order === 2 ? [-gap / 2, gap / 2] : [0];
				const width = (b.order >= 2 ? 0.05 : 0.08) * scale * ((p.s + q.s) / 2);
				const [mx, my] = [(p.x + q.x) / 2, (p.y + q.y) / 2];
				return [p, q].map((end) => ({
					kind: /** @type {const} */ ('bond'), z: end.z - 1e-6, width,
					lines: offs.map((o) => /** @type {[number, number, number, number]} */ ([end.x + nx * o, end.y + ny * o, mx + nx * o, my + ny * o]))
				}));
			});
			/** @type {DrawItem[]} */
			const lps = lonePairs
				? mol.lps.map((lp) => {
						const base = pts[lp.at];
						const tip = toScreen(add(mol.atoms[lp.at].p, mul(unit(lp.dir), 0.68)), side);
						const len = Math.hypot(tip.x - base.x, tip.y - base.y);
						return { kind: 'lp', z: tip.z, x: tip.x, y: tip.y, r: 0.17 * scale * tip.s, ux: len > 1e-6 ? (tip.x - base.x) / len : 1, uy: len > 1e-6 ? (tip.y - base.y) / len : 0 };
					})
				: [];
			/** @type {DrawItem[]} */
			const ring = mol.ring
				? (() => {
						const r = mol.ring;
						const e1 = unit(Math.abs(r.normal[0]) < 0.9 ? cross(r.normal, [1, 0, 0]) : cross(r.normal, [0, 1, 0]));
						const e2 = unit(cross(r.normal, e1));
						const ring3 = Array.from({ length: 49 }, (_, k) => add(r.center, add(mul(e1, r.radius * Math.cos((k / 48) * 2 * Math.PI)), mul(e2, r.radius * Math.sin((k / 48) * 2 * Math.PI)))));
						const sp = ring3.map((p) => toScreen(p, side));
						return [{ kind: /** @type {const} */ ('ring'), z: toScreen(r.center, side).z, width: 0.05 * scale, points: sp.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') }];
					})()
				: [];
			return [...bonds, ...ring, ...lps, ...atoms];
		})
		.toSorted((a, b) => a.z - b.z);
}

// ================================================================ orbitals

/** Symbols and names of elements 1–36 (hydrogen to krypton). */
export const ELEMENTS_36 = Object.freeze(
	[
		['H', 'Hydrogen'], ['He', 'Helium'], ['Li', 'Lithium'], ['Be', 'Beryllium'], ['B', 'Boron'], ['C', 'Carbon'],
		['N', 'Nitrogen'], ['O', 'Oxygen'], ['F', 'Fluorine'], ['Ne', 'Neon'], ['Na', 'Sodium'], ['Mg', 'Magnesium'],
		['Al', 'Aluminium'], ['Si', 'Silicon'], ['P', 'Phosphorus'], ['S', 'Sulfur'], ['Cl', 'Chlorine'], ['Ar', 'Argon'],
		['K', 'Potassium'], ['Ca', 'Calcium'], ['Sc', 'Scandium'], ['Ti', 'Titanium'], ['V', 'Vanadium'], ['Cr', 'Chromium'],
		['Mn', 'Manganese'], ['Fe', 'Iron'], ['Co', 'Cobalt'], ['Ni', 'Nickel'], ['Cu', 'Copper'], ['Zn', 'Zinc'],
		['Ga', 'Gallium'], ['Ge', 'Germanium'], ['As', 'Arsenic'], ['Se', 'Selenium'], ['Br', 'Bromine'], ['Kr', 'Krypton']
	].map(([symbol, name], i) => Object.freeze({ z: i + 1, symbol, name }))
);

/**
 * @typedef {{ name: string, n: number, l: number, capacity: number }} Subshell
 * @typedef {Subshell & { electrons: number }} FilledSubshell
 */

/** Subshells up to 4p in Aufbau (filling) order. */
export const AUFBAU = Object.freeze(
	/** @type {Subshell[]} */ ([
		['1s', 1, 0], ['2s', 2, 0], ['2p', 2, 1], ['3s', 3, 0], ['3p', 3, 1], ['4s', 4, 0], ['3d', 3, 2], ['4p', 4, 1]
	].map(([name, n, l]) => Object.freeze({ name: String(name), n: Number(n), l: Number(l), capacity: 2 * (2 * Number(l) + 1) })))
);

/** Ground-state exceptions in this range: a half-full or full 3d set is extra stable. */
const EXCEPTIONS = Object.freeze(/** @type {Record<number, Record<string, number>>} */ ({ 24: { '4s': 1, '3d': 5 }, 29: { '4s': 1, '3d': 10 } }));

/**
 * Electrons in each subshell of a neutral ground-state atom, Z 1 to 36,
 * following the Aufbau order with the chromium and copper exceptions.
 * @param {number} z the atomic number
 * @returns {FilledSubshell[]} every subshell up to 4p in Aufbau order, with its electron count (0 if empty)
 */
export function electronConfiguration(z) {
	const total = Math.max(0, Math.min(36, Math.round(z)));
	const fix = EXCEPTIONS[total] ?? {};
	return AUFBAU.reduce(
		(acc, s) => {
			const placed = acc.reduce((t, x) => t + x.electrons, 0);
			const e = s.name in fix ? fix[s.name] : Math.min(s.capacity, total - placed);
			return [...acc, { ...s, electrons: Math.max(0, e) }];
		},
		/** @type {FilledSubshell[]} */ ([])
	);
}

/**
 * Whether Z is one of the exceptions to simple Aufbau filling (Cr, Cu).
 * @param {number} z the atomic number
 * @returns {boolean}
 */
export function isAufbauException(z) {
	return Math.round(z) in EXCEPTIONS;
}

/**
 * Arrows in each orbital box of a subshell by Hund's rule: one up-spin
 * electron per orbital first, then pairing with down spins (Pauli: at most two).
 * @param {number} electrons electrons in the subshell
 * @param {number} l the subshell's l (0 s, 1 p, 2 d)
 * @returns {{ up: boolean, down: boolean }[]} one entry per orbital
 */
export function orbitalBoxes(electrons, l) {
	const m = 2 * l + 1;
	return Array.from({ length: m }, (_, i) => ({ up: i < electrons, down: i < electrons - m }));
}

/**
 * Unpaired electrons in the whole atom.
 * @param {number} z the atomic number
 * @returns {number}
 */
export function unpairedElectrons(z) {
	return electronConfiguration(z).reduce((t, s) => t + orbitalBoxes(s.electrons, s.l).filter((b) => b.up !== b.down).length, 0);
}

const NOBLE = [[36, 'Kr'], [18, 'Ar'], [10, 'Ne'], [2, 'He']];

/**
 * Written electron configuration, subshells in n-then-l order (3d before 4s).
 * @param {number} z the atomic number
 * @param {boolean} [shorthand] true to start with the previous noble gas, as "[Ar] 3d⁶ 4s²"
 * @returns {string}
 */
export function configString(z, shorthand = false) {
	const filled = electronConfiguration(z)
		.filter((s) => s.electrons > 0)
		.toSorted((a, b) => a.n - b.n || a.l - b.l);
	const core = shorthand ? NOBLE.find(([nz]) => nz < Math.round(z)) : undefined;
	const coreFill = core ? electronConfiguration(Number(core[0])) : [];
	const rest = filled.filter((s) => s.electrons !== (coreFill.find((c) => c.name === s.name)?.electrons ?? 0));
	const body = rest.map((s) => s.name + superscript(s.electrons)).join(' ');
	return core ? `[${core[1]}]${body ? ' ' + body : ''}` : body;
}

// ================================================================ phase diagrams

/**
 * @typedef {{
 *   id: string, name: string, triple: { t: number, p: number }, critical: { t: number, p: number },
 *   tRange: [number, number], pRange: [number, number], unit: 'Pa' | 'atm',
 *   sublimation: (t: number) => number, vaporization: (t: number) => number, melting: (t: number) => number,
 *   meltRange: [number, number]
 * }} Substance
 * Temperatures in °C, pressures in Pa.
 */

export const ATM = 101325;

/** @type {Substance} */
const WATER = {
	id: 'water', name: 'Water',
	triple: { t: 0.01, p: 611.657 }, critical: { t: 373.946, p: 22.064e6 },
	tRange: [-80, 500], pRange: [1, 1e8], unit: 'Pa',
	// IAPWS sublimation of ice Ih.
	sublimation: (t) => {
		const th = (t + 273.15) / 273.16;
		const s = -21.2144006 * th ** 0.00333333333 + 27.3203819 * th ** 1.20666667 - 6.1059813 * th ** 1.70333333;
		return 611.657 * Math.exp(s / th);
	},
	// Wagner–Pruss saturation pressure (IAPWS-95 auxiliary equation).
	vaporization: (t) => {
		const T = t + 273.15;
		const tau = 1 - T / 647.096;
		const s = -7.85951783 * tau + 1.84408259 * tau ** 1.5 - 11.7866497 * tau ** 3 + 22.6807411 * tau ** 3.5 - 15.9618719 * tau ** 4 + 1.80122502 * tau ** 7.5;
		return 22.064e6 * Math.exp((647.096 / T) * s);
	},
	// IAPWS melting of ice Ih: pressure rises as temperature falls (negative slope).
	melting: (t) => {
		const th = (t + 273.15) / 273.16;
		return 611.657 * (1 - 0.626e6 * (1 - th ** -3) + 0.197135e6 * (1 - th ** 21.2));
	},
	meltRange: [-21.985, 0.01]
};

/** @type {Substance} */
const CO2 = {
	id: 'carbon-dioxide', name: 'Carbon dioxide',
	triple: { t: -56.558, p: 0.51795e6 }, critical: { t: 30.978, p: 7.3773e6 },
	tRange: [-120, 60], pRange: [0.01 * ATM, 1000 * ATM], unit: 'atm',
	// Span–Wagner auxiliary equations.
	sublimation: (t) => {
		const T = t + 273.15;
		const x = 1 - T / 216.592;
		return 0.51795e6 * Math.exp((216.592 / T) * (-14.740846 * x + 2.4327015 * x ** 1.9 - 5.3061778 * x ** 2.9));
	},
	vaporization: (t) => {
		const T = t + 273.15;
		const x = 1 - T / 304.1282;
		return 7.3773e6 * Math.exp((304.1282 / T) * (-7.0602087 * x + 1.9391218 * x ** 1.5 - 1.6463597 * x ** 2 - 3.2995634 * x ** 4));
	},
	melting: (t) => {
		const x = (t + 273.15) / 216.592 - 1;
		return 0.51795e6 * (1 + 1955.539 * x + 2055.4593 * x * x);
	},
	meltRange: [-56.558, 20]
};

/** The substances the phase diagram offers. */
export const SUBSTANCES = Object.freeze({ water: WATER, 'carbon-dioxide': CO2 });

/**
 * Look up a substance by id, falling back to water.
 * @param {string} id "water" or "carbon-dioxide"
 * @returns {Substance}
 */
export function substanceById(id) {
	return id === 'carbon-dioxide' ? CO2 : WATER;
}

/**
 * Melting temperature at pressure P, found by bisection on the melting curve.
 * @param {Substance} s the substance
 * @param {number} p the pressure in Pa (at or above the triple point)
 * @returns {number} the temperature in °C
 */
export function meltingTemperature(s, p) {
	const [a, b] = s.meltRange;
	const rising = s.melting(b) > s.melting(a);
	let lo = a;
	let hi = b;
	for (let i = 0; i < 60; i++) {
		const mid = (lo + hi) / 2;
		if (s.melting(mid) < p === rising) lo = mid;
		else hi = mid;
	}
	return (lo + hi) / 2;
}

/**
 * Temperature at which the vapour pressure (or sublimation pressure) equals P.
 * @param {Substance} s the substance
 * @param {number} p the pressure in Pa
 * @returns {number} the temperature in °C: boiling point above the triple-point pressure, sublimation point below it
 */
export function boilingTemperature(s, p) {
	const below = p < s.triple.p;
	const f = below ? s.sublimation : s.vaporization;
	let lo = below ? s.tRange[0] - 100 : s.triple.t;
	let hi = below ? s.triple.t : s.critical.t;
	for (let i = 0; i < 60; i++) {
		const mid = (lo + hi) / 2;
		if (f(mid) < p) lo = mid;
		else hi = mid;
	}
	return (lo + hi) / 2;
}

/**
 * @typedef {'solid' | 'liquid' | 'gas' | 'supercritical'} Phase
 */

/**
 * The phase of a substance at temperature T and pressure P.
 * @param {Substance} s the substance
 * @param {number} t the temperature in °C
 * @param {number} p the pressure in Pa
 * @returns {Phase}
 */
export function phaseAt(s, t, p) {
	if (p < s.triple.p) return t < s.triple.t && p > s.sublimation(t) ? 'solid' : 'gas';
	if (t < meltingTemperature(s, p)) return 'solid';
	if (t >= s.critical.t) return p >= s.critical.p ? 'supercritical' : 'gas';
	if (t < s.triple.t) return 'liquid';
	return p >= s.vaporization(t) ? 'liquid' : 'gas';
}

/**
 * Which boundary (if any) the state is on, within a tolerance.
 * @param {Substance} s the substance
 * @param {number} t the temperature in °C
 * @param {number} p the pressure in Pa
 * @param {number} [tolT] how close in °C counts as on the melting line
 * @param {number} [tolLog] how close in log₁₀ pressure counts as on a curve
 * @returns {string} '' when not on a boundary, else a short description
 */
export function boundaryAt(s, t, p, tolT = 1.5, tolLog = 0.04) {
	const lg = Math.log10;
	if (Math.abs(t - s.triple.t) < tolT && Math.abs(lg(p) - lg(s.triple.p)) < tolLog * 2) return 'Triple point: solid, liquid and gas coexist';
	if (Math.abs(t - s.critical.t) < tolT * 2 && Math.abs(lg(p) - lg(s.critical.p)) < tolLog * 2) return 'Critical point: liquid and gas become identical';
	if (t < s.triple.t && p < s.triple.p && Math.abs(lg(p) - lg(s.sublimation(t))) < tolLog) return 'On the sublimation line: solid ⇌ gas';
	if (p >= s.triple.p && Math.abs(t - meltingTemperature(s, p)) < tolT) return 'On the melting line: solid ⇌ liquid';
	if (t >= s.triple.t && t < s.critical.t && Math.abs(lg(p) - lg(s.vaporization(t))) < tolLog) return 'On the boiling line: liquid ⇌ gas';
	return '';
}

/**
 * Points along each phase boundary, clipped to the diagram's ranges.
 * @param {Substance} s the substance
 * @param {number} [n] points per curve
 * @returns {{ sublimation: [number, number][], vaporization: [number, number][], melting: [number, number][] }} [°C, Pa] pairs
 */
export function phaseCurves(s, n = 80) {
	const [t0] = s.tRange;
	const [p0, p1] = s.pRange;
	const tSub0 = Math.max(t0, boilingTemperature(s, p0));
	/** @type {(a: number, b: number, f: (t: number) => number) => [number, number][]} */
	const along = (a, b, f) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n).map((t) => /** @type {[number, number]} */ ([t, f(t)]));
	const lp0 = Math.log10(s.triple.p);
	const lp1 = Math.log10(p1);
	return {
		sublimation: along(tSub0, s.triple.t, s.sublimation),
		vaporization: along(s.triple.t, s.critical.t, s.vaporization),
		melting: Array.from({ length: n + 1 }, (_, i) => 10 ** (lp0 + ((lp1 - lp0) * i) / n)).map((p) => /** @type {[number, number]} */ ([meltingTemperature(s, p), p]))
	};
}

// ================================================================ titration

/**
 * @typedef {{ acid: 'strong' | 'weak', pKa?: number, va?: number, ca?: number, cb?: number }} TitrationSetup
 * acid volume va in mL and concentrations in mol/L; defaults 25 mL, 0.1 M acid, 0.1 M NaOH.
 */

const KW = 1e-14;

/**
 * pH after adding VB mL of NaOH, from the exact charge balance.
 * Strong acid: [H⁺] − [OH⁻] = excess acid, solved as a quadratic.
 * Weak acid: [H⁺] + [Na⁺] = [OH⁻] + [A⁻], solved by bisection on log [H⁺].
 * @param {TitrationSetup} setup the acid and the concentrations
 * @param {number} vb the volume of base added, in mL
 * @returns {number} the pH
 */
export function titrationPH({ acid, pKa = 4.76, va = 25, ca = 0.1, cb = 0.1 }, vb) {
	const vt = va + vb;
	const acidC = (ca * va) / vt;
	const na = (cb * vb) / vt;
	if (acid === 'strong') {
		const d = acidC - na;
		const root = Math.sqrt(d * d + 4 * KW);
		const h = d > 0 ? (d + root) / 2 : (2 * KW) / (root - d);
		return -Math.log10(h);
	}
	const ka = 10 ** -pKa;
	/** @param {number} h */
	const f = (h) => h + na - KW / h - (acidC * ka) / (ka + h);
	let lo = -15;
	let hi = 1;
	for (let i = 0; i < 80; i++) {
		const mid = (lo + hi) / 2;
		if (f(10 ** mid) < 0) lo = mid;
		else hi = mid;
	}
	return -(lo + hi) / 2;
}

/**
 * Volume of base at the equivalence point (moles base = moles acid).
 * @param {TitrationSetup} setup the acid and the concentrations
 * @returns {number} mL of base
 */
export function equivalenceVolume({ va = 25, ca = 0.1, cb = 0.1 }) {
	return (ca * va) / cb;
}

/**
 * Points of the whole titration curve.
 * @param {TitrationSetup} setup the acid and the concentrations
 * @param {number} vMax the largest base volume, in mL
 * @param {number} [steps] how many intervals
 * @returns {[number, number][]} [mL, pH] pairs
 */
export function titrationCurve(setup, vMax, steps = 250) {
	return Array.from({ length: steps + 1 }, (_, i) => (vMax * i) / steps).map((v) => /** @type {[number, number]} */ ([v, titrationPH(setup, v)]));
}

/**
 * A one-line description of the stage of a titration.
 * @param {TitrationSetup} setup the acid and the concentrations
 * @param {number} vb the volume of base added, in mL
 * @returns {string}
 */
export function titrationStage(setup, vb) {
	const veq = equivalenceVolume(setup);
	const tol = veq * 0.01;
	if (vb < tol) return setup.acid === 'weak' ? 'Start: only the weak acid HA, partly ionised' : 'Start: the strong acid is fully ionised, pH = −log 0.1 = 1';
	if (Math.abs(vb - veq) < tol) return setup.acid === 'weak' ? 'Equivalence: all HA became A⁻, a weak base, so pH > 7' : 'Equivalence: only salt and water, pH = 7';
	if (vb > veq) return 'Past equivalence: excess OH⁻ sets the pH';
	if (setup.acid === 'weak' && Math.abs(vb - veq / 2) < tol) return 'Half-equivalence: [HA] = [A⁻], so pH = pKa';
	return setup.acid === 'weak' ? 'Buffer region: HA and A⁻ together resist pH change' : 'Before equivalence: leftover H⁺ sets the pH';
}

/**
 * @typedef {{ name: string, lo: number, hi: number, acidColor: [number, number, number, number], baseColor: [number, number, number, number], acidName: string, baseName: string }} Indicator
 */

/** Acid–base indicators: colour-change range and the two colours (RGBA). */
export const INDICATORS = Object.freeze(
	/** @type {Record<string, Indicator>} */ ({
		phenolphthalein: { name: 'Phenolphthalein', lo: 8.2, hi: 10, acidColor: [255, 255, 255, 0], baseColor: [232, 40, 150, 0.85], acidName: 'colourless', baseName: 'pink' },
		'methyl-orange': { name: 'Methyl orange', lo: 3.1, hi: 4.4, acidColor: [220, 40, 30, 0.85], baseColor: [240, 200, 20, 0.85], acidName: 'red', baseName: 'yellow' },
		'bromothymol-blue': { name: 'Bromothymol blue', lo: 6.0, hi: 7.6, acidColor: [235, 205, 30, 0.85], baseColor: [30, 90, 220, 0.85], acidName: 'yellow', baseName: 'blue' }
	})
);

/**
 * Colour of an indicator at a pH, blending across its change range.
 * @param {Indicator} ind the indicator
 * @param {number} pH the pH of the solution
 * @returns {{ css: string, name: string, t: number }} CSS rgba colour, a colour word and how far through the change it is (0 to 1)
 */
export function indicatorColor(ind, pH) {
	const t = Math.max(0, Math.min(1, (pH - ind.lo) / (ind.hi - ind.lo)));
	const [r, g, b, a] = ind.acidColor.map((c, i) => c + (ind.baseColor[i] - c) * t);
	const name = t <= 0 ? ind.acidName : t >= 1 ? ind.baseName : ind.name === 'Bromothymol blue' && t > 0.3 && t < 0.7 ? 'green (changing)' : `changing (${ind.acidName} → ${ind.baseName})`;
	return { css: `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(2)})`, name, t };
}

// ================================================================ osmosis

/**
 * @typedef {'hypotonic' | 'isotonic' | 'hypertonic'} Tonicity
 * @typedef {{ water: 'in' | 'out' | 'none', size: number, result: string, explain: string }} OsmosisState
 */

/**
 * What happens to a cell placed in a solution.
 * @param {'animal' | 'plant'} cell the kind of cell
 * @param {Tonicity} solution the outside solution compared with the cell's contents
 * @returns {OsmosisState} net water direction, relative size of the cell contents (1 = normal), the outcome and a one-line reason
 */
export function osmosisState(cell, solution) {
	const water = solution === 'hypotonic' ? 'in' : solution === 'hypertonic' ? 'out' : 'none';
	if (cell === 'plant') {
		return solution === 'hypotonic'
			? { water, size: 1, result: 'Turgid (firm)', explain: 'Water moves in and the vacuole swells; the wall pushes back, so the cell is firm instead of bursting.' }
			: solution === 'isotonic'
				? { water, size: 0.93, result: 'Flaccid (limp)', explain: 'No net water flow, so nothing presses on the wall: the cell goes limp and the plant wilts.' }
				: { water, size: 0.62, result: 'Plasmolysed', explain: 'Water leaves the vacuole and the membrane pulls away from the cell wall.' };
	}
	return solution === 'hypotonic'
		? { water, size: 1.3, result: 'Swells and bursts (lysis)', explain: 'Fewer solutes outside, so water rushes in; with no wall the membrane stretches until it bursts.' }
		: solution === 'isotonic'
			? { water, size: 1, result: 'Normal', explain: 'Equal solute concentration inside and out: water crosses both ways at the same rate.' }
			: { water, size: 0.78, result: 'Shrivels (crenation)', explain: 'More solutes outside, so water leaves and the cell shrinks into a spiky shape.' };
}

// ================================================================ cladograms

/**
 * @typedef {{ name?: string, clade?: string, trait?: string, children?: TreeSpec[] }} TreeSpec
 * @typedef {{ id: number, parent: number, depth: number, x: number, y: number, name: string, clade: string, trait: string, tip: boolean }} TreeNode
 */

/** Cladograms of living groups; trait = shared derived trait gained on the branch into that node. */
export const TREES = Object.freeze(
	/** @type {Record<string, { title: string, root: TreeSpec }>} */ ({
		vertebrates: {
			title: 'Vertebrates',
			root: {
				clade: 'Vertebrates', trait: 'backbone',
				children: [
					{ name: 'Lamprey' },
					{
						clade: 'Jawed vertebrates', trait: 'jaws',
						children: [
							{ name: 'Shark' },
							{
								clade: 'Bony vertebrates', trait: 'bony skeleton',
								children: [
									{ name: 'Ray-finned fish' },
									{
										clade: 'Tetrapods', trait: 'four limbs',
										children: [
											{ name: 'Frog' },
											{
												clade: 'Amniotes', trait: 'amniotic egg',
												children: [
													{ name: 'Mammal', trait: 'hair' },
													{
														clade: 'Reptiles (birds included)',
														children: [
															{ name: 'Lizard' },
															{ clade: 'Archosaurs', children: [{ name: 'Crocodile' }, { name: 'Bird', trait: 'feathers' }] }
														]
													}
												]
											}
										]
									}
								]
							}
						]
					}
				]
			}
		},
		primates: {
			title: 'Primates',
			root: {
				clade: 'Primates', trait: 'grasping hands',
				children: [
					{ name: 'Lemur' },
					{
						clade: 'Haplorhines', trait: 'dry nose',
						children: [
							{ name: 'Tarsier' },
							{
								clade: 'Anthropoids', trait: 'closed eye sockets',
								children: [
									{ name: 'Monkey (Old World)' },
									{
										clade: 'Apes', trait: 'no tail',
										children: [
											{ name: 'Gibbon' },
											{
												clade: 'Great apes',
												children: [
													{ name: 'Orangutan' },
													{
														clade: 'African apes',
														children: [{ name: 'Gorilla' }, { clade: 'Chimps + humans', children: [{ name: 'Chimpanzee' }, { name: 'Human', trait: 'upright walking' }] }]
													}
												]
											}
										]
									}
								]
							}
						]
					}
				]
			}
		},
		domains: {
			title: 'Three domains of life',
			root: {
				clade: 'All life (last universal common ancestor)', trait: 'DNA, ribosomes',
				children: [
					{ name: 'Bacteria', trait: 'peptidoglycan wall' },
					{
						clade: 'Archaea + Eukarya', trait: 'histone proteins',
						children: [{ name: 'Archaea', trait: 'ether-linked lipids' }, { name: 'Eukarya', trait: 'nucleus' }]
					}
				]
			}
		}
	})
);

/**
 * Lay a tree out as a cladogram: tips evenly spaced and all at the right
 * edge; each inner node at its depth and halfway between its children.
 * @param {TreeSpec} root the tree
 * @returns {{ nodes: TreeNode[], tips: number, depth: number }} nodes in depth-first order (root is 0); x and y are in steps (depth and tip index)
 */
export function layoutTree(root) {
	/** @param {TreeSpec} t @returns {number} */
	const height = (t) => (t.children?.length ? 1 + Math.max(...t.children.map(height)) : 0);
	const depth = height(root);
	/**
	 * @param {TreeSpec} t @param {number} parent @param {number} d @param {number} firstId @param {number} firstTip
	 * @returns {{ nodes: TreeNode[], tips: number }}
	 */
	const walk = (t, parent, d, firstId, firstTip) => {
		if (!t.children?.length) {
			return { nodes: [{ id: firstId, parent, depth: d, x: depth, y: firstTip, name: t.name ?? '', clade: t.clade ?? '', trait: t.trait ?? '', tip: true }], tips: 1 };
		}
		const kids = t.children.reduce(
			(acc, c) => {
				const r = walk(c, firstId, d + 1, firstId + 1 + acc.nodes.length, firstTip + acc.tips);
				return { nodes: [...acc.nodes, ...r.nodes], tips: acc.tips + r.tips, ys: [...acc.ys, r.nodes[0].y] };
			},
			{ nodes: /** @type {TreeNode[]} */ ([]), tips: 0, ys: /** @type {number[]} */ ([]) }
		);
		const self = { id: firstId, parent, depth: d, x: d, y: (Math.min(...kids.ys) + Math.max(...kids.ys)) / 2, name: t.name ?? '', clade: t.clade ?? '', trait: t.trait ?? '', tip: false };
		return { nodes: [self, ...kids.nodes], tips: kids.tips };
	};
	const r = walk(root, -1, 0, 0, 0);
	return { nodes: r.nodes, tips: r.tips, depth };
}

/**
 * A node and all its ancestors, nearest first.
 * @param {TreeNode[]} nodes the laid-out tree
 * @param {number} id the starting node
 * @returns {number[]}
 */
export function ancestry(nodes, id) {
	/** @type {number[]} */
	const out = [];
	for (let k = id; k >= 0; k = nodes[k].parent) out.push(k);
	return out;
}

/**
 * The most recent common ancestor of two nodes.
 * @param {TreeNode[]} nodes the laid-out tree
 * @param {number} a the first node
 * @param {number} b the second node
 * @returns {number} the id of the deepest node that is an ancestor of both (a node counts as its own ancestor)
 */
export function mrca(nodes, a, b) {
	const up = new Set(ancestry(nodes, a));
	return ancestry(nodes, b).find((k) => up.has(k)) ?? 0;
}

/**
 * Names of the tips descended from a node.
 * @param {TreeNode[]} nodes the laid-out tree
 * @param {number} id the node
 * @returns {string[]}
 */
export function tipsUnder(nodes, id) {
	return nodes.filter((n) => n.tip && ancestry(nodes, n.id).includes(id)).map((n) => n.name);
}

/**
 * Traits inherited by everything below a node: those on its own branch and
 * on every branch above it, oldest first.
 * @param {TreeNode[]} nodes the laid-out tree
 * @param {number} id the node
 * @returns {string[]}
 */
export function sharedTraits(nodes, id) {
	return ancestry(nodes, id).toReversed().map((k) => nodes[k].trait).filter(Boolean);
}

// ================================================================ energy pyramid

/**
 * @typedef {{ level: number, name: string, example: string, energy: number, percent: number }} TrophicLevel
 */

const LEVELS = [
	['Producers', 'grass'], ['Primary consumers', 'grasshopper'], ['Secondary consumers', 'frog'],
	['Tertiary consumers', 'snake'], ['Quaternary consumers', 'hawk']
];

/**
 * Energy at each trophic level: producer × efficiency^level. Producers to
 * tertiary consumers are always listed; quaternary consumers only when at
 * least 0.05% of the producers' energy reaches them.
 * @param {number} producer energy captured by producers, in kJ
 * @param {number} efficiency percent of energy passed up each level
 * @returns {TrophicLevel[]} levels from producers upward
 */
export function pyramidLevels(producer, efficiency) {
	const f = efficiency / 100;
	return LEVELS.map(([name, example], level) => ({ level, name, example, energy: producer * f ** level, percent: 100 * f ** level })).filter(
		(l) => l.level < 4 || l.percent >= 0.05
	);
}
