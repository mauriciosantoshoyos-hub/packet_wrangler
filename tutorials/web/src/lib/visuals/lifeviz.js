// Pure logic behind the science, logic and history visuals: atoms, gases,
// genetics, circuits, arguments and timelines. Nothing here touches the DOM
// or mutates its inputs, so every piece can be tested with node:test.

import { formatNumber } from '../expr.js';

// ---------------------------------------------------------------- atoms

/**
 * @typedef {{ z: number, symbol: string, name: string, mass: number }} Element
 */

/** Elements 1–20 with the mass number of their most common isotope. */
export const ELEMENTS = Object.freeze(
	/** @type {Element[]} */ ([
		['H', 'Hydrogen', 1], ['He', 'Helium', 4], ['Li', 'Lithium', 7], ['Be', 'Beryllium', 9],
		['B', 'Boron', 11], ['C', 'Carbon', 12], ['N', 'Nitrogen', 14], ['O', 'Oxygen', 16],
		['F', 'Fluorine', 19], ['Ne', 'Neon', 20], ['Na', 'Sodium', 23], ['Mg', 'Magnesium', 24],
		['Al', 'Aluminium', 27], ['Si', 'Silicon', 28], ['P', 'Phosphorus', 31], ['S', 'Sulfur', 32],
		['Cl', 'Chlorine', 35], ['Ar', 'Argon', 40], ['K', 'Potassium', 39], ['Ca', 'Calcium', 40]
	].map(([symbol, name, mass], i) => Object.freeze({ z: i + 1, symbol, name, mass })))
);

/**
 * Electrons per Bohr shell for an element up to calcium (2, 8, 8, 2).
 * @param {number} z the atomic number, 1 to 20
 * @returns {number[]} electrons in each shell, innermost first
 */
export function bohrShells(z) {
	const caps = [2, 8, 8, 2];
	/** @type {number[]} */
	const out = [];
	let left = Math.max(0, Math.round(z));
	for (const cap of caps) {
		if (left <= 0) break;
		const n = Math.min(cap, left);
		out.push(n);
		left -= n;
	}
	return out;
}

/**
 * Valence electrons in the Bohr picture: those in the outermost shell.
 * @param {number} z the atomic number, 1 to 20
 * @returns {number}
 */
export function valenceElectrons(z) {
	const s = bohrShells(z);
	return s.length ? s[s.length - 1] : 0;
}

// ---------------------------------------------------------------- gases

/**
 * @typedef {{ x: number, y: number, vx: number, vy: number }} Particle
 */

/**
 * A small seeded random number generator (mulberry32).
 * @param {number} seed any integer; the same seed gives the same sequence
 * @returns {() => number} a function returning numbers in [0, 1)
 */
export function seededRandom(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * Place N particles at random in a box, with random directions and a spread
 * of speeds (2-D Maxwell–Boltzmann) for the reference temperature.
 * The first k particles are the same for any N ≥ k, so adding particles
 * doesn't reshuffle the ones already there.
 * @param {number} n how many particles
 * @param {number} w the box width
 * @param {number} h the box height
 * @param {number} speed the typical speed at the reference temperature
 * @param {number} [seed] seed for the random placement
 * @returns {Particle[]}
 */
export function makeParticles(n, w, h, speed, seed = 7) {
	const rnd = seededRandom(seed);
	return Array.from({ length: Math.max(0, Math.round(n)) }, () => {
		const x = rnd() * w;
		const y = rnd() * h;
		const angle = rnd() * 2 * Math.PI;
		// Rayleigh-distributed speed: the 2-D Maxwell–Boltzmann distribution.
		const s = speed * Math.sqrt(-2 * Math.log(1 - rnd() * 0.999)) / Math.SQRT2;
		return { x, y, vx: s * Math.cos(angle), vy: s * Math.sin(angle) };
	});
}

/**
 * Move every particle for DT seconds, bouncing off the walls of [r, w−r] × [r, h−r].
 * Velocities are stored at the reference temperature and multiplied by
 * SCALE (√(T/T₀)) as they move, so temperature changes take effect at once.
 * @param {readonly Particle[]} ps the particles now
 * @param {number} dt the time step in seconds
 * @param {number} scale the speed multiplier, √(T/T₀)
 * @param {number} w the box width (the moving wall's position)
 * @param {number} h the box height
 * @param {number} r the particle radius
 * @returns {Particle[]} the particles after the step
 */
export function stepGas(ps, dt, scale, w, h, r) {
	return ps.map((p) => {
		let { x, y, vx, vy } = p;
		x += vx * scale * dt;
		y += vy * scale * dt;
		if (x < r) [x, vx] = [2 * r - x, Math.abs(vx)];
		if (x > w - r) [x, vx] = [2 * (w - r) - x, -Math.abs(vx)];
		if (y < r) [y, vy] = [2 * r - y, Math.abs(vy)];
		if (y > h - r) [y, vy] = [2 * (h - r) - y, -Math.abs(vy)];
		return { x: Math.min(Math.max(x, r), w - r), y: Math.min(Math.max(y, r), h - r), vx, vy };
	});
}

/**
 * Ideal-gas pressure relative to a starting state: P ∝ N·T/V.
 * @param {{ n: number, t: number, v: number }} now particles, kelvin and volume now
 * @param {{ n: number, t: number, v: number }} start the same at the start
 * @returns {number} P / P₀
 */
export function relativePressure(now, start) {
	return (now.n * now.t * start.v) / (start.n * start.t * now.v);
}

// ---------------------------------------------------------------- genetics

/**
 * @typedef {{ letter: string, dominant: 0 | 1 | 2 }} Gene
 *   letter is the upper-case gene letter; dominant counts its upper-case alleles
 */

/**
 * Read a genotype such as "Aa" or "AaBb" (one or two genes).
 * @param {string} text the genotype; each gene is two copies of one letter
 * @returns {{ ok: true, genes: Gene[] } | { ok: false, error: string }}
 */
export function parseGenotype(text) {
	const s = String(text ?? '').replace(/\s+/g, '');
	if (!/^([A-Za-z]{2}){1,2}$/.test(s)) return { ok: false, error: 'use two letters per gene, e.g. "Aa" or "AaBb"' };
	/** @type {Gene[]} */
	const genes = [];
	for (let i = 0; i < s.length; i += 2) {
		const pair = s.slice(i, i + 2);
		if (pair[0].toUpperCase() !== pair[1].toUpperCase()) return { ok: false, error: `"${pair}" mixes two genes` };
		const dominant = /** @type {0|1|2} */ ([...pair].filter((c) => c === c.toUpperCase()).length);
		genes.push({ letter: pair[0].toUpperCase(), dominant });
	}
	if (genes.length === 2 && genes[0].letter === genes[1].letter) return { ok: false, error: 'the two genes need different letters' };
	return { ok: true, genes };
}

/**
 * Write genes as a genotype, dominant allele first: "Aa", "AABb".
 * @param {readonly Gene[]} genes
 * @returns {string}
 */
export function genotypeString(genes) {
	return genes.map((g) => alleles(g).join('')).join('');
}

/**
 * The two alleles of a gene, upper case first.
 * @param {Gene} g
 * @returns {[string, string]}
 */
function alleles(g) {
	const up = g.letter;
	const low = g.letter.toLowerCase();
	return g.dominant === 2 ? [up, up] : g.dominant === 1 ? [up, low] : [low, low];
}

/**
 * Every gamete a parent can make, one allele per gene, in Punnett order
 * (duplicates kept so each square of the grid is equally likely).
 * @param {readonly Gene[]} genes the parent's genotype
 * @returns {string[]} e.g. ["AB", "Ab", "aB", "ab"] for AaBb
 */
export function gametes(genes) {
	return genes.reduce((acc, g) => acc.flatMap((prefix) => alleles(g).map((a) => prefix + a)), ['']);
}

/**
 * Join two gametes into an offspring genotype, dominant allele first per gene.
 * @param {string} a a gamete from parent 1, e.g. "Ab"
 * @param {string} b a gamete from parent 2, same genes in the same order
 * @returns {string} e.g. "AaBb"
 */
export function fuse(a, b) {
	return [...a].map((x, i) => [x, b[i]].sort((p, q) => (p === p.toUpperCase() ? 0 : 1) - (q === q.toUpperCase() ? 0 : 1)).join('')).join('');
}

/**
 * The phenotype class of a genotype: "A_" shows the dominant trait, "aa" the recessive.
 * @param {string} genotype e.g. "AaBb"
 * @returns {string} e.g. "A_B_"
 */
export function phenotypeOf(genotype) {
	let out = '';
	for (let i = 0; i < genotype.length; i += 2) {
		const pair = genotype.slice(i, i + 2);
		out += /[A-Z]/.test(pair) ? pair[0].toUpperCase() + '_' : pair;
	}
	return out;
}

/**
 * Greatest common divisor of whole numbers.
 * @param {readonly number[]} ns
 * @returns {number}
 */
export function gcd(ns) {
	/** @type {(a: number, b: number) => number} */
	const g = (a, b) => (b === 0 ? a : g(b, a % b));
	return ns.reduce((a, b) => g(a, b), 0) || 1;
}

/**
 * Divide counts by their common factor: [4, 8, 4] → [1, 2, 1].
 * @param {readonly number[]} counts whole-number counts
 * @returns {number[]}
 */
export function reduceRatio(counts) {
	const d = gcd(counts);
	return counts.map((c) => c / d);
}

/**
 * @typedef {{ label: string, count: number, ratio: number }} RatioPart
 */

/**
 * A full Punnett cross between two parents with the same genes.
 * @param {readonly Gene[]} p1 parent 1's genes
 * @param {readonly Gene[]} p2 parent 2's genes (same letters, same order)
 * @returns {{ rows: string[], cols: string[], cells: string[][], genotypes: RatioPart[], phenotypes: RatioPart[] }}
 *   rows are parent 1's gametes, cols parent 2's; cells[i][j] is the offspring genotype;
 *   genotypes and phenotypes list each class with its count and reduced ratio, dominant first
 */
export function punnett(p1, p2) {
	const rows = gametes(p1);
	const cols = gametes(p2);
	const cells = rows.map((a) => cols.map((b) => fuse(a, b)));
	const flat = cells.flat();
	/** @param {string} s smaller sorts first: more dominant alleles, earlier genes first */
	const key = (s) => [...s].map((c) => (c === c.toUpperCase() ? '0' : c === '_' ? '0' : '1')).join('');
	/** @param {string[]} labels */
	const tally = (labels) => {
		const uniq = [...new Set(labels)].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
		const counts = uniq.map((u) => labels.filter((l) => l === u).length);
		const ratios = reduceRatio(counts);
		return uniq.map((label, i) => ({ label, count: counts[i], ratio: ratios[i] }));
	};
	return { rows, cols, cells, genotypes: tally(flat), phenotypes: tally(flat.map(phenotypeOf)) };
}

// ---------------------------------------------------------------- genetic code

/**
 * @typedef {{ one: string, three: string, name: string }} AminoAcid
 */

/** Amino acids by one-letter code; "*" is a stop codon. */
export const AMINO_ACIDS = Object.freeze(
	/** @type {Record<string, AminoAcid>} */ (Object.fromEntries(
		[
			['A', 'Ala', 'Alanine'], ['R', 'Arg', 'Arginine'], ['N', 'Asn', 'Asparagine'],
			['D', 'Asp', 'Aspartic acid'], ['C', 'Cys', 'Cysteine'], ['Q', 'Gln', 'Glutamine'],
			['E', 'Glu', 'Glutamic acid'], ['G', 'Gly', 'Glycine'], ['H', 'His', 'Histidine'],
			['I', 'Ile', 'Isoleucine'], ['L', 'Leu', 'Leucine'], ['K', 'Lys', 'Lysine'],
			['M', 'Met', 'Methionine'], ['F', 'Phe', 'Phenylalanine'], ['P', 'Pro', 'Proline'],
			['S', 'Ser', 'Serine'], ['T', 'Thr', 'Threonine'], ['W', 'Trp', 'Tryptophan'],
			['Y', 'Tyr', 'Tyrosine'], ['V', 'Val', 'Valine'], ['*', 'Stop', 'Stop']
		].map(([one, three, name]) => [one, Object.freeze({ one, three, name })])
	))
);

/** The standard genetic code: mRNA codon → one-letter amino acid ("*" = stop). */
export const GENETIC_CODE = Object.freeze(
	/** @type {Record<string, string>} */ ((() => {
		const b = 'UCAG';
		const aas = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
		/** @type {Record<string, string>} */
		const out = {};
		for (let i = 0; i < 64; i++) out[b[i >> 4] + b[(i >> 2) & 3] + b[i & 3]] = aas[i];
		return out;
	})())
);

/**
 * Keep only DNA bases from typed text, upper case (U is read as T).
 * @param {string} text what the learner typed
 * @returns {string}
 */
export function cleanDna(text) {
	return String(text ?? '').toUpperCase().replace(/U/g, 'T').replace(/[^ACGT]/g, '');
}

/**
 * Transcribe a DNA coding strand to mRNA: same sequence with U for T.
 * @param {string} dna the coding (sense) strand, 5′→3′
 * @returns {string}
 */
export function transcribe(dna) {
	return dna.replace(/T/g, 'U');
}

/**
 * @typedef {{ codon: string, at: number, aa: AminoAcid, afterStop: boolean }} Codon
 */

/**
 * Transcribe and translate a DNA coding strand.
 * Reading starts at the first ATG (AUG) if there is one, otherwise at the
 * first base; translation ends at the first stop codon.
 * @param {string} dna the coding strand; non-bases are ignored
 * @returns {{ dna: string, mrna: string, start: number, lead: string, codons: Codon[], tail: string, stopped: boolean, protein: string }}
 *   start is the 0-based index of AUG or −1; lead is the mRNA before the frame;
 *   tail is 1–2 leftover bases; protein is the one-letter chain up to the stop
 */
export function translate(dna) {
	const clean = cleanDna(dna);
	const mrna = transcribe(clean);
	const start = mrna.indexOf('AUG');
	const from = Math.max(0, start);
	const body = mrna.slice(from);
	const n = Math.floor(body.length / 3);
	/** @type {Codon[]} */
	const codons = [];
	let stopIndex = -1;
	for (let i = 0; i < n; i++) {
		const codon = body.slice(3 * i, 3 * i + 3);
		const one = GENETIC_CODE[codon];
		codons.push({ codon, at: from + 3 * i, aa: AMINO_ACIDS[one], afterStop: stopIndex >= 0 });
		if (one === '*' && stopIndex < 0) stopIndex = i;
	}
	const upTo = stopIndex >= 0 ? codons.slice(0, stopIndex) : codons;
	return {
		dna: clean,
		mrna,
		start,
		lead: mrna.slice(0, from),
		codons,
		tail: body.slice(3 * n),
		stopped: stopIndex >= 0,
		protein: upTo.map((c) => c.aa.one).join('')
	};
}

// ---------------------------------------------------------------- circuits

const PREFIXES = [
	[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'μ'], [1e-9, 'n'], [1e-12, 'p']
];

/**
 * Write a value with an SI prefix and unit: 4700 Ω → "4.7 kΩ".
 * @param {number} value the value in base units
 * @param {string} unit the unit symbol, e.g. "Ω", "F", "Hz"
 * @param {number} [digits] significant digits
 * @returns {string}
 */
export function formatSI(value, unit, digits = 3) {
	if (!Number.isFinite(value) || value === 0) return `${formatNumber(value, digits)} ${unit}`;
	const abs = Math.abs(value);
	const [f, p] = /** @type {[number, string]} */ (PREFIXES.find(([f]) => abs >= f * 0.9995) ?? PREFIXES[PREFIXES.length - 1]);
	return `${formatNumber(value / f, digits)} ${p}${unit}`;
}

/**
 * Round to a few significant digits, so log sliders land on tidy part values.
 * @param {number} v
 * @param {number} [digits]
 * @returns {number}
 */
export function roundSig(v, digits = 2) {
	return v === 0 || !Number.isFinite(v) ? v : Number(v.toPrecision(digits));
}

/**
 * Two resistors in series on a battery.
 * @param {number} v the battery voltage (V)
 * @param {number} r1 the first resistance (Ω)
 * @param {number} r2 the second resistance (Ω)
 * @returns {{ r: number, i: number, v1: number, v2: number, p1: number, p2: number, p: number }}
 *   total resistance, current, voltage across and power in each resistor, total power
 */
export function seriesCircuit(v, r1, r2) {
	const r = r1 + r2;
	const i = v / r;
	return { r, i, v1: i * r1, v2: i * r2, p1: i * i * r1, p2: i * i * r2, p: v * i };
}

/**
 * Two resistors in parallel on a battery.
 * @param {number} v the battery voltage (V)
 * @param {number} r1 the first resistance (Ω)
 * @param {number} r2 the second resistance (Ω)
 * @returns {{ r: number, i: number, i1: number, i2: number, p1: number, p2: number, p: number }}
 *   total resistance and current, branch currents, power in each resistor, total power
 */
export function parallelCircuit(v, r1, r2) {
	const r = (r1 * r2) / (r1 + r2);
	const i1 = v / r1;
	const i2 = v / r2;
	return { r, i: i1 + i2, i1, i2, p1: v * i1, p2: v * i2, p: v * (i1 + i2) };
}

/**
 * An unloaded voltage divider: Vout across R2.
 * @param {number} v the input voltage (V)
 * @param {number} r1 the top resistor (Ω)
 * @param {number} r2 the bottom resistor (Ω), across which Vout is taken
 * @returns {{ vout: number, i: number, ratio: number }} output volts, current, Vout/V
 */
export function dividerCircuit(v, r1, r2) {
	const ratio = r2 / (r1 + r2);
	return { vout: v * ratio, i: v / (r1 + r2), ratio };
}

/**
 * Cutoff (−3 dB) frequency of an RC low-pass filter, 1/(2πRC).
 * @param {number} r resistance (Ω)
 * @param {number} c capacitance (F)
 * @returns {number} hertz
 */
export function rcCutoff(r, c) {
	return 1 / (2 * Math.PI * r * c);
}

/**
 * Gain of a first-order RC low-pass filter at frequency F.
 * @param {number} f the signal frequency (Hz)
 * @param {number} fc the cutoff frequency (Hz)
 * @returns {{ ratio: number, db: number }} |Vout/Vin| and the same in decibels
 */
export function rcGain(f, fc) {
	const ratio = 1 / Math.sqrt(1 + (f / fc) ** 2);
	return { ratio, db: 20 * Math.log10(ratio) };
}

/**
 * Resonant frequency of an LC tank, 1/(2π√(LC)).
 * @param {number} l inductance (H)
 * @param {number} c capacitance (F)
 * @returns {number} hertz
 */
export function lcResonance(l, c) {
	return 1 / (2 * Math.PI * Math.sqrt(l * c));
}

/**
 * An ideal op-amp amplifier whose output can't pass its supply rails.
 * @param {'inverting' | 'noninverting'} kind the circuit
 * @param {number} vin the input voltage (V)
 * @param {number} r1 the input (inverting) or ground-leg (non-inverting) resistor (Ω)
 * @param {number} r2 the feedback resistor (Ω)
 * @param {number} rail the supply, ±rail volts
 * @returns {{ gain: number, ideal: number, vout: number, clipped: boolean }}
 *   gain, unclipped output, actual output and whether it hit a rail
 */
export function opamp(kind, vin, r1, r2, rail) {
	const gain = kind === 'inverting' ? -r2 / r1 : 1 + r2 / r1;
	const ideal = gain * vin;
	const vout = Math.min(rail, Math.max(-rail, ideal));
	return { gain, ideal, vout, clipped: Math.abs(ideal) > rail };
}

/**
 * Tick values for a log axis: powers of ten in [min, max].
 * @param {number} min the lowest value (> 0)
 * @param {number} max the highest value
 * @returns {number[]}
 */
export function logTicks(min, max) {
	const out = [];
	for (let e = Math.ceil(Math.log10(min) - 1e-9); e <= Math.floor(Math.log10(max) + 1e-9); e++) out.push(10 ** e);
	return out;
}

/**
 * @typedef {[number, number]} Pt
 */

/**
 * Unit vector and length from A to B, and its normal.
 * @param {Pt} a
 * @param {Pt} b
 */
function frame(a, b) {
	const dx = b[0] - a[0];
	const dy = b[1] - a[1];
	const len = Math.hypot(dx, dy) || 1;
	const u = [dx / len, dy / len];
	return { len, u, n: [-u[1], u[0]] };
}

/**
 * SVG path for a resistor (zigzag) drawn on the wire from A to B.
 * @param {Pt} a one end
 * @param {Pt} b the other end
 * @param {number} [body] length of the zigzag part
 * @returns {string} the path's d attribute
 */
export function resistorPath(a, b, body = 60) {
	const { len, u, n } = frame(a, b);
	const lead = (len - body) / 2;
	/** @param {number} s @param {number} off */
	const at = (s, off) => `${(a[0] + u[0] * s + n[0] * off).toFixed(1)} ${(a[1] + u[1] * s + n[1] * off).toFixed(1)}`;
	const zig = Array.from({ length: 6 }, (_, i) => `L${at(lead + (body / 6) * (i + 0.5), i % 2 ? -8 : 8)}`).join(' ');
	return `M${at(0, 0)} L${at(lead, 0)} ${zig} L${at(lead + body, 0)} L${at(len, 0)}`;
}

/**
 * SVG path for an inductor (four coil loops) on the wire from A to B.
 * @param {Pt} a one end
 * @param {Pt} b the other end
 * @param {number} [body] length of the coil part
 * @returns {string}
 */
export function inductorPath(a, b, body = 60) {
	const { len, u, n } = frame(a, b);
	const lead = (len - body) / 2;
	/** @param {number} s @param {number} off */
	const at = (s, off) => `${(a[0] + u[0] * s + n[0] * off).toFixed(1)} ${(a[1] + u[1] * s + n[1] * off).toFixed(1)}`;
	const r = body / 8;
	// Sweep direction 1 bulges the loops to the left of the travel direction.
	const loops = Array.from({ length: 4 }, (_, i) => `A${r} ${r} 0 0 1 ${at(lead + (i + 1) * 2 * r, 0)}`).join(' ');
	return `M${at(0, 0)} L${at(lead, 0)} ${loops} L${at(len, 0)}`;
}

/**
 * SVG path for a capacitor (two plates) on the wire from A to B.
 * @param {Pt} a one end
 * @param {Pt} b the other end
 * @param {number} [gap] distance between the plates
 * @param {number} [plate] plate length
 * @returns {string}
 */
export function capacitorPath(a, b, gap = 10, plate = 34) {
	const { len, u, n } = frame(a, b);
	const m1 = (len - gap) / 2;
	const m2 = m1 + gap;
	/** @param {number} s @param {number} off */
	const at = (s, off) => `${(a[0] + u[0] * s + n[0] * off).toFixed(1)} ${(a[1] + u[1] * s + n[1] * off).toFixed(1)}`;
	const h = plate / 2;
	return `M${at(0, 0)} L${at(m1, 0)} M${at(m1, -h)} L${at(m1, h)} M${at(m2, -h)} L${at(m2, h)} M${at(m2, 0)} L${at(len, 0)}`;
}

/**
 * SVG paths for a battery on the wire from A (+ end) to B (− end).
 * @param {Pt} a the positive end
 * @param {Pt} b the negative end
 * @returns {{ wires: string, long: string, short: string, plus: Pt }}
 *   leads, the long (+) plate, the short thick (−) plate and where to put the "+"
 */
export function batteryPaths(a, b) {
	const { len, u, n } = frame(a, b);
	const m1 = len / 2 - 5;
	const m2 = len / 2 + 5;
	/** @param {number} s @param {number} off @returns {Pt} */
	const pt = (s, off) => [a[0] + u[0] * s + n[0] * off, a[1] + u[1] * s + n[1] * off];
	/** @param {Pt} p */
	const f = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
	return {
		wires: `M${f(pt(0, 0))} L${f(pt(m1, 0))} M${f(pt(m2, 0))} L${f(pt(len, 0))}`,
		long: `M${f(pt(m1, -18))} L${f(pt(m1, 18))}`,
		short: `M${f(pt(m2, -9))} L${f(pt(m2, 9))}`,
		plus: pt(m1 - 2, -24)
	};
}

/**
 * SVG path for a ground symbol hanging below point P.
 * @param {Pt} p where the ground wire starts
 * @returns {string}
 */
export function groundPath([x, y]) {
	return `M${x} ${y} L${x} ${y + 14} M${x - 14} ${y + 14} L${x + 14} ${y + 14} M${x - 9} ${y + 20} L${x + 9} ${y + 20} M${x - 4} ${y + 26} L${x + 4} ${y + 26}`;
}

/**
 * The point a fraction T of the way round a closed loop of straight segments.
 * @param {readonly Pt[]} loop the corners, in order; the last joins back to the first
 * @param {number} t how far round, 0 to 1 (wraps)
 * @returns {Pt}
 */
export function pointAlong(loop, t) {
	const segs = loop.map((p, i) => [p, loop[(i + 1) % loop.length]]);
	const lens = segs.map(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1]));
	const total = lens.reduce((s, l) => s + l, 0) || 1;
	let d = (((t % 1) + 1) % 1) * total;
	for (let i = 0; i < segs.length; i++) {
		if (d <= lens[i] || i === segs.length - 1) {
			const [p, q] = segs[i];
			const k = lens[i] ? Math.min(1, d / lens[i]) : 0;
			return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
		}
		d -= lens[i];
	}
	return loop[0];
}

// ---------------------------------------------------------------- arguments

/**
 * Whether a conclusion is still guaranteed.
 * @param {boolean} valid whether the argument's form is deductively valid
 * @param {readonly boolean[]} doubted which premises the learner doubts
 * @returns {'follows' | 'doubted' | 'invalid'}
 */
export function argumentStatus(valid, doubted) {
	if (!valid) return 'invalid';
	return doubted.some(Boolean) ? 'doubted' : 'follows';
}

/**
 * Break text into lines of at most MAX characters, at spaces where possible.
 * @param {string} text the text
 * @param {number} max the longest line, in characters
 * @returns {string[]}
 */
export function wrapText(text, max) {
	const words = String(text ?? '').split(/\s+/).filter(Boolean)
		.flatMap((w) => (w.length <= max ? [w] : Array.from({ length: Math.ceil(w.length / max) }, (_, i) => w.slice(i * max, (i + 1) * max))));
	return words.reduce((lines, w) => {
		const last = lines[lines.length - 1];
		return last !== undefined && (last + ' ' + w).length <= max ? [...lines.slice(0, -1), last + ' ' + w] : [...lines, w];
	}, /** @type {string[]} */ ([]));
}

// ---------------------------------------------------------------- timelines

/**
 * Write a year for people: −428 → "428 BC", 354 → "AD 354", 1905 → "1905".
 * Year 0 (not a real calendar year) is the BC/AD boundary.
 * @param {number} year negative for BC
 * @returns {string}
 */
export function formatYear(year) {
	const y = Math.round(year);
	/** @param {number} n */
	const big = (n) => (n >= 10000 ? n.toLocaleString('en-US') : String(n));
	if (y < 0) return `${big(-y)} BC`;
	if (y === 0) return 'BC | AD';
	return y < 1000 ? `AD ${y}` : big(y);
}

/**
 * @typedef {{ year: number, label: string, detail?: string }} TimelineEvent
 * @typedef {TimelineEvent & { index: number, x: number, labelX: number, side: 1 | -1, lane: number }} PlacedEvent
 *   index is the event's place in the input; side 1 is above the axis, −1 below
 */

/**
 * Place events along a horizontal axis: sorted by year, alternating above and
 * below, and pushed out to further lanes where labels would overlap.
 * @param {readonly TimelineEvent[]} events the events, in any order
 * @param {number} x0 the left end of the axis in SVG units
 * @param {number} x1 the right end
 * @param {number} [charWidth] the rough width of one label character
 * @param {number} [maxLanes] how many lanes each side may use
 * @returns {{ domain: [number, number], items: PlacedEvent[], lanes: number }}
 *   the padded year range, the placed events and the most lanes any side used
 */
export function layoutTimeline(events, x0, x1, charWidth = 6, maxLanes = 3) {
	const ok = events
		.map((e, index) => ({ ...e, index }))
		.filter((e) => Number.isFinite(e.year) && typeof e.label === 'string')
		.sort((a, b) => a.year - b.year || a.index - b.index);
	if (!ok.length) return { domain: [0, 1], items: [], lanes: 0 };
	const lo = ok[0].year;
	const hi = ok[ok.length - 1].year;
	const pad = (hi - lo || Math.max(1, Math.abs(lo) * 0.1)) * 0.06;
	/** @type {[number, number]} */
	const domain = [lo - pad, hi + pad];
	const k = (x1 - x0) / (domain[1] - domain[0]);
	/** @type {Record<string, number[]>} */
	const ends = { '1': [], '-1': [] };
	/** @type {PlacedEvent[]} */
	const items = [];
	let lanes = 0;
	ok.forEach((e, i) => {
		const side = /** @type {1|-1} */ (i % 2 === 0 ? 1 : -1);
		const x = x0 + (e.year - domain[0]) * k;
		const half = (Math.min(e.label.length, 26) * charWidth) / 2 + 4;
		const labelX = Math.min(Math.max(x, x0 + half - 20), x1 - half + 20);
		const used = ends[String(side)];
		let lane = used.findIndex((end) => end < labelX - half);
		if (lane < 0) lane = used.length < maxLanes ? used.length : used.indexOf(Math.min(...used));
		ends[String(side)] = used.length > lane ? used.map((end, j) => (j === lane ? labelX + half : end)) : [...used, labelX + half];
		lanes = Math.max(lanes, lane + 1);
		items.push({ ...e, x, labelX, side, lane });
	});
	return { domain, items, lanes };
}
