// Pure logic for the structure, logic and electronics visuals: finite
// automata, search trees and heaps, hash tables, the square of opposition,
// quantifier worlds, concept-map layout, resistor colour codes and rectifiers.
// Nothing here mutates its inputs; every function returns new values.

import { fnv1a32 } from './csviz.js';

// ───────────────────────── Finite automata ─────────────────────────

/**
 * @typedef {{ id: string, label: string, x: number, y: number }} DfaState
 * @typedef {{
 *   name: string, description: string, alphabet: string[], sample: string,
 *   states: DfaState[], start: string, accept: string[],
 *   delta: Record<string, Record<string, string>>
 * }} Dfa
 */

/** The three demo machines, with state positions for a 600 × 300 picture. */
export const MACHINES = Object.freeze({
	'even-ones': {
		name: 'Even number of 1s',
		description: 'Accepts binary strings with an even number of 1s (zero counts as even).',
		alphabet: ['0', '1'],
		sample: '1011',
		states: [
			{ id: 'even', label: 'even', x: 190, y: 170 },
			{ id: 'odd', label: 'odd', x: 410, y: 170 }
		],
		start: 'even',
		accept: ['even'],
		delta: { even: { 0: 'even', 1: 'odd' }, odd: { 0: 'odd', 1: 'even' } }
	},
	'ends-in-ab': {
		name: 'Ends in ab',
		description: 'Accepts strings of a and b whose last two letters are ab.',
		alphabet: ['a', 'b'],
		sample: 'abab',
		states: [
			{ id: 'q0', label: 'q0', x: 120, y: 150 },
			{ id: 'q1', label: 'q1: a', x: 300, y: 150 },
			{ id: 'q2', label: 'q2: ab', x: 480, y: 150 }
		],
		start: 'q0',
		accept: ['q2'],
		delta: { q0: { a: 'q1', b: 'q0' }, q1: { a: 'q1', b: 'q2' }, q2: { a: 'q1', b: 'q0' } }
	},
	'divisible-by-3': {
		name: 'Binary divisible by 3',
		description: 'Reads a binary number from the left; the state is the remainder so far, and each bit sends r to (2r + bit) mod 3.',
		alphabet: ['0', '1'],
		sample: '110',
		states: [
			{ id: 'r0', label: 'r = 0', x: 120, y: 150 },
			{ id: 'r1', label: 'r = 1', x: 300, y: 150 },
			{ id: 'r2', label: 'r = 2', x: 480, y: 150 }
		],
		start: 'r0',
		accept: ['r0'],
		delta: { r0: { 0: 'r0', 1: 'r1' }, r1: { 0: 'r2', 1: 'r0' }, r2: { 0: 'r1', 1: 'r2' } }
	}
});

/**
 * Run a DFA over an input string. Spaces are ignored.
 * @param {Dfa} machine the automaton to run
 * @param {string} input the symbols to read, left to right
 * @returns {{ ok: boolean, error: string, symbols: string[], states: string[], accepted: boolean }}
 *   ok is false (with error naming the bad symbol and its position) when a symbol is outside the
 *   alphabet; states[i] is the state after reading i symbols, so states[0] is the start state
 */
export function dfaRun(machine, input) {
	const symbols = Array.from(String(input ?? '')).filter((s) => !/\s/.test(s));
	const bad = symbols.findIndex((s) => !machine.alphabet.includes(s));
	if (bad >= 0)
		return {
			ok: false,
			error: `“${symbols[bad]}” (symbol ${bad + 1}) is not in the alphabet {${machine.alphabet.join(', ')}}`,
			symbols,
			states: [machine.start],
			accepted: false
		};
	const states = symbols.reduce((acc, s) => [...acc, machine.delta[acc[acc.length - 1]][s]], [machine.start]);
	return { ok: true, error: '', symbols, states, accepted: machine.accept.includes(states[states.length - 1]) };
}

/**
 * Group a DFA's transitions into one arrow per (from, to) pair.
 * @param {Dfa} machine the automaton
 * @returns {{ from: string, to: string, symbols: string[], reverse: boolean }[]}
 *   each arrow with the symbols that take it, and whether an arrow runs the other way too
 */
export function dfaArrows(machine) {
	const pairs = machine.states.flatMap((s) =>
		machine.alphabet.map((a) => ({ from: s.id, to: machine.delta[s.id][a], a }))
	);
	const keys = [...new Set(pairs.map((p) => `${p.from}>${p.to}`))];
	return keys.map((k) => {
		const [from, to] = k.split('>');
		return {
			from,
			to,
			symbols: pairs.filter((p) => p.from === from && p.to === to).map((p) => p.a),
			reverse: from !== to && pairs.some((p) => p.from === to && p.to === from)
		};
	});
}

/**
 * Geometry of a curved arrow between two circles.
 * @param {[number, number]} a the centre of the circle the arrow leaves
 * @param {[number, number]} b the centre of the circle the arrow enters
 * @param {number} bend how far the curve bows sideways (to the left of a → b), in SVG units
 * @param {number} r the circle radius, so the arrow starts and ends on the rims
 * @returns {{ d: string, label: [number, number] }} the SVG path and a point beside its middle for the label
 */
export function curvedArrow(a, b, bend, r) {
	const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
	const len = Math.hypot(dx, dy) || 1;
	const [nx, ny] = [dy / len, -dx / len];
	const c = [(a[0] + b[0]) / 2 + nx * bend * 2, (a[1] + b[1]) / 2 + ny * bend * 2];
	/** @param {[number, number]} p @param {number[]} q */
	const rim = (p, q) => {
		const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
		return [p[0] + ((q[0] - p[0]) / l) * r, p[1] + ((q[1] - p[1]) / l) * r];
	};
	const s = rim(a, c);
	const e = rim(b, c);
	const mid = [(a[0] + b[0]) / 2 + nx * bend, (a[1] + b[1]) / 2 + ny * bend];
	const side = bend === 0 ? 14 : Math.sign(bend) * 14;
	return {
		d: `M${s[0].toFixed(1)} ${s[1].toFixed(1)} Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${e[0].toFixed(1)} ${e[1].toFixed(1)}`,
		label: [mid[0] + nx * side, mid[1] + ny * side]
	};
}

// ───────────────────────── Binary search trees ─────────────────────────

/** @typedef {{ value: number, left: Bst, right: Bst } | null} Bst */

/**
 * Insert a value into a binary search tree, recording the comparisons made.
 * @param {Bst} tree the tree to insert into (left unchanged)
 * @param {number} value the value to add; an equal value already present is ignored
 * @returns {{ tree: Bst, path: number[], duplicate: boolean, notes: string[] }}
 *   the new tree, the values compared on the way down, whether the value was already there,
 *   and one sentence per comparison
 */
export function bstInsert(tree, value) {
	if (tree === null) return { tree: { value, left: null, right: null }, path: [], duplicate: false, notes: [] };
	if (value === tree.value)
		return { tree, path: [tree.value], duplicate: true, notes: [`${value} = ${tree.value}: already in the tree, ignored`] };
	const goLeft = value < tree.value;
	const sub = bstInsert(goLeft ? tree.left : tree.right, value);
	const note = `${value} ${goLeft ? '<' : '>'} ${tree.value}: go ${goLeft ? 'left' : 'right'}`;
	return {
		tree: sub.duplicate ? tree : goLeft ? { ...tree, left: sub.tree } : { ...tree, right: sub.tree },
		path: [tree.value, ...sub.path],
		duplicate: sub.duplicate,
		notes: [note, ...sub.notes]
	};
}

/**
 * Build a binary search tree by inserting values in order.
 * @param {number[]} values the values, first one becomes the root
 * @returns {Bst}
 */
export function bstFromValues(values) {
	return values.reduce((t, v) => bstInsert(t, v).tree, /** @type {Bst} */ (null));
}

/**
 * List a tree's values in order (left, node, right), which is sorted for a BST.
 * @param {Bst} tree the tree
 * @returns {number[]}
 */
export function bstInOrder(tree) {
	return tree === null ? [] : [...bstInOrder(tree.left), tree.value, ...bstInOrder(tree.right)];
}

/**
 * Count the nodes of a tree.
 * @param {Bst} tree the tree
 * @returns {number}
 */
export function bstSize(tree) {
	return tree === null ? 0 : 1 + bstSize(tree.left) + bstSize(tree.right);
}

/**
 * Height of a tree in edges: one node is 0, an empty tree is −1.
 * @param {Bst} tree the tree
 * @returns {number}
 */
export function bstHeight(tree) {
	return tree === null ? -1 : 1 + Math.max(bstHeight(tree.left), bstHeight(tree.right));
}

/**
 * Tidy layout: each node's column is its in-order position and its row its depth.
 * @param {Bst} tree the tree
 * @returns {{ value: number, order: number, depth: number, parent: number | null }[]}
 */
export function bstLayout(tree) {
	/** @param {Bst} t @param {number} depth @param {number | null} parent @param {number} offset */
	const walk = (t, depth, parent, offset) => {
		if (t === null) return /** @type {{ value: number, order: number, depth: number, parent: number | null }[]} */ ([]);
		const left = walk(t.left, depth + 1, t.value, offset);
		const me = { value: t.value, order: offset + left.length, depth, parent };
		return [...left, me, ...walk(t.right, depth + 1, t.value, offset + left.length + 1)];
	};
	return walk(tree, 0, null, 0);
}

// ───────────────────────── Min-heaps ─────────────────────────

/** @typedef {{ array: number[], active: number[], note: string }} HeapStep */

/**
 * @param {number[]} a @param {number} i @param {number} j
 * @returns {number[]}
 */
const swapped = (a, i, j) => a.map((v, k) => (k === i ? a[j] : k === j ? a[i] : v));

/**
 * @param {number[]} a @param {number} i
 * @returns {HeapStep[]}
 */
const siftUp = (a, i) => {
	if (i === 0) return [{ array: a, active: [0], note: `${a[0]} is at the root: done` }];
	const p = (i - 1) >> 1;
	if (a[i] < a[p]) {
		const b = swapped(a, i, p);
		return [{ array: b, active: [p, i], note: `${a[i]} < parent ${a[p]}: swap up` }, ...siftUp(b, p)];
	}
	return [{ array: a, active: [i, p], note: `${a[i]} ≥ parent ${a[p]}: done` }];
};

/**
 * @param {number[]} a @param {number} i
 * @returns {HeapStep[]}
 */
const siftDown = (a, i) => {
	const kids = [2 * i + 1, 2 * i + 2].filter((c) => c < a.length);
	if (!kids.length) return [{ array: a, active: [i], note: `${a[i]} has no children: done` }];
	const c = kids.reduce((m, k) => (a[k] < a[m] ? k : m));
	if (a[c] < a[i]) {
		const b = swapped(a, i, c);
		return [{ array: b, active: [i, c], note: `${a[i]} > smaller child ${a[c]}: swap down` }, ...siftDown(b, c)];
	}
	return [{ array: a, active: [i, c], note: `${a[i]} ≤ smaller child ${a[c]}: done` }];
};

/**
 * Insert into a min-heap stored as an array, step by step.
 * @param {number[]} heap the heap (index 0 is the root; children of i are 2i+1 and 2i+2)
 * @param {number} value the value to add
 * @returns {{ heap: number[], steps: HeapStep[] }} the new heap and each step's array, highlighted indexes and note
 */
export function heapInsert(heap, value) {
	const a = [...heap, value];
	const steps = [{ array: a, active: [a.length - 1], note: `Add ${value} at the end (index ${a.length - 1})` }, ...siftUp(a, a.length - 1)];
	return { heap: steps[steps.length - 1].array, steps };
}

/**
 * Remove the smallest value (the root) from a min-heap, step by step.
 * @param {number[]} heap the heap
 * @returns {{ heap: number[], min: number | null, steps: HeapStep[] }}
 *   the new heap, the value removed (null if the heap was empty) and the steps
 */
export function heapRemoveMin(heap) {
	if (!heap.length) return { heap: [], min: null, steps: [{ array: [], active: [], note: 'The heap is empty' }] };
	const min = heap[0];
	if (heap.length === 1) return { heap: [], min, steps: [{ array: [], active: [], note: `Remove ${min}: the heap is now empty` }] };
	const last = heap[heap.length - 1];
	const a = [last, ...heap.slice(1, -1)];
	const steps = [{ array: a, active: [0], note: `Remove ${min}; move the last value ${last} to the root` }, ...siftDown(a, 0)];
	return { heap: steps[steps.length - 1].array, min, steps };
}

/**
 * Build a min-heap by inserting values in order.
 * @param {number[]} values the values
 * @returns {number[]}
 */
export function heapFromValues(values) {
	return values.reduce((h, v) => heapInsert(h, v).heap, /** @type {number[]} */ ([]));
}

/**
 * Check the min-heap rule: every parent ≤ its children.
 * @param {number[]} heap the array to check
 * @returns {boolean}
 */
export function isMinHeap(heap) {
	return heap.every((v, i) => i === 0 || heap[(i - 1) >> 1] <= v);
}

/**
 * Where heap index I sits in the drawn tree.
 * @param {number} i the array index
 * @returns {{ depth: number, x: number }} its level and its horizontal position in (0, 1)
 */
export function heapPosition(i) {
	const depth = Math.floor(Math.log2(i + 1));
	const across = i + 1 - 2 ** depth;
	return { depth, x: (across + 0.5) / 2 ** depth };
}

// ───────────────────────── Hash tables ─────────────────────────

/** @typedef {{ size: number, buckets: string[][] }} HashTable */

/**
 * Which bucket a key belongs in: FNV-1a 32-bit hash mod the bucket count.
 * @param {string} key the key
 * @param {number} size the number of buckets
 * @returns {{ hash: number, bucket: number }}
 */
export function hashBucket(key, size) {
	const hash = fnv1a32(key);
	return { hash, bucket: hash % size };
}

/**
 * An empty table.
 * @param {number} size the number of buckets
 * @returns {HashTable}
 */
export function htEmpty(size) {
	return { size, buckets: Array.from({ length: size }, () => []) };
}

/**
 * Insert a key, chaining it onto the end of its bucket's list.
 * @param {HashTable} table the table (left unchanged)
 * @param {string} key the key to add; one already present is not added twice
 * @returns {{ table: HashTable, hash: number, bucket: number, duplicate: boolean, collisions: number }}
 *   the new table, the key's hash and bucket, whether it was already there, and how many other keys share the bucket
 */
export function htInsert(table, key) {
	const { hash, bucket } = hashBucket(key, table.size);
	const chain = table.buckets[bucket];
	const duplicate = chain.includes(key);
	const buckets = duplicate ? table.buckets : table.buckets.map((c, i) => (i === bucket ? [...c, key] : c));
	return { table: { size: table.size, buckets }, hash, bucket, duplicate, collisions: chain.filter((k) => k !== key).length };
}

/**
 * Remove a key.
 * @param {HashTable} table the table (left unchanged)
 * @param {string} key the key to remove
 * @returns {{ table: HashTable, bucket: number, found: boolean }} the new table, the bucket looked in, and whether the key was there
 */
export function htRemove(table, key) {
	const { bucket } = hashBucket(key, table.size);
	const found = table.buckets[bucket].includes(key);
	const buckets = table.buckets.map((c, i) => (i === bucket ? c.filter((k) => k !== key) : c));
	return { table: { size: table.size, buckets }, bucket, found };
}

/**
 * Build a table from keys inserted in order.
 * @param {string[]} keys the keys
 * @param {number} size the number of buckets
 * @returns {HashTable}
 */
export function htFromKeys(keys, size) {
	return keys.reduce((t, k) => htInsert(t, k).table, htEmpty(size));
}

/**
 * All keys, bucket by bucket and in chain order.
 * @param {HashTable} table the table
 * @returns {string[]}
 */
export function htKeys(table) {
	return table.buckets.flat();
}

/**
 * Load factor: keys per bucket.
 * @param {HashTable} table the table
 * @returns {number}
 */
export function htLoad(table) {
	return htKeys(table).length / table.size;
}

/**
 * Double the bucket count and rehash every key into the new buckets.
 * @param {HashTable} table the table (left unchanged)
 * @returns {HashTable}
 */
export function htResize(table) {
	return htFromKeys(htKeys(table), table.size * 2);
}

// ───────────────────────── Square of opposition ─────────────────────────

/** @typedef {'A' | 'E' | 'I' | 'O'} Corner */
/** @typedef {{ value: boolean | null, why: string }} Inference */

/** The four corners in reading order. */
export const CORNERS = /** @type {readonly Corner[]} */ (Object.freeze(['A', 'E', 'I', 'O']));

/** The relations of the traditional square. For subalterns, a is the universal and b the particular below it. */
export const SQUARE_RELATIONS = Object.freeze([
	{ kind: 'contradictory', a: 'A', b: 'O' },
	{ kind: 'contradictory', a: 'E', b: 'I' },
	{ kind: 'contrary', a: 'A', b: 'E' },
	{ kind: 'subcontrary', a: 'I', b: 'O' },
	{ kind: 'subaltern', a: 'A', b: 'I' },
	{ kind: 'subaltern', a: 'E', b: 'O' }
]);

/**
 * Write a corner's statement in plain English.
 * @param {Corner} corner which form: A, E, I or O
 * @param {string} subject the S term, e.g. "dogs"
 * @param {string} predicate the P term, e.g. "mammals"
 * @returns {string}
 */
export function squareSentence(corner, subject, predicate) {
	const s = String(subject ?? '').trim() || 'S';
	const p = String(predicate ?? '').trim() || 'P';
	return { A: `All ${s} are ${p}.`, E: `No ${s} are ${p}.`, I: `Some ${s} are ${p}.`, O: `Some ${s} are not ${p}.` }[corner];
}

/**
 * What one relation lets us conclude about the other corner, given one known corner.
 * @param {{ kind: string, a: string, b: string }} rel the relation
 * @param {string} known the corner whose truth is known
 * @param {boolean} v its truth value
 * @returns {{ corner: string, value: boolean, why: string } | null}
 */
const conclude = (rel, known, v) => {
	const other = known === rel.a ? rel.b : rel.a;
	if (rel.kind === 'contradictory') return { corner: other, value: !v, why: `${rel.a} and ${rel.b} are contradictories: exactly one is true` };
	if (rel.kind === 'contrary' && v) return { corner: other, value: false, why: `${rel.a} and ${rel.b} are contraries: they can't both be true` };
	if (rel.kind === 'subcontrary' && !v) return { corner: other, value: true, why: `${rel.a} and ${rel.b} are subcontraries: they can't both be false` };
	if (rel.kind === 'subaltern' && known === rel.a && v) return { corner: other, value: true, why: `${rel.a} true makes its subaltern ${rel.b} true (truth flows down)` };
	if (rel.kind === 'subaltern' && known === rel.b && !v) return { corner: other, value: false, why: `${rel.b} false makes ${rel.a} false (falsity flows up)` };
	return null;
};

/**
 * Assume one corner true or false and work out the other three.
 * @param {Corner} corner the corner assumed
 * @param {boolean} value whether it is assumed true or false
 * @param {boolean} modern true for the modern (Boolean) reading, where only contradictories hold
 *   because S may be empty; false for the traditional reading, which assumes some S exist
 * @returns {Record<Corner, Inference>} each corner's value (null = undetermined) and the reason
 */
export function squareInfer(corner, value, modern) {
	const rels = SQUARE_RELATIONS.filter((r) => !modern || r.kind === 'contradictory');
	/** @param {Record<string, Inference>} known @returns {Record<string, Inference>} */
	const grow = (known) => {
		const found = Object.entries(known)
			.filter(([, inf]) => inf.value !== null)
			.flatMap(([c, inf]) => rels.filter((r) => r.a === c || r.b === c).map((r) => conclude(r, c, /** @type {boolean} */ (inf.value))))
			.find((x) => x !== null && !(x.corner in known));
		return found ? grow({ ...known, [found.corner]: { value: found.value, why: found.why } }) : known;
	};
	const known = grow({ [corner]: { value, why: 'assumed' } });
	const none = modern ? 'not fixed: on the modern reading only contradictories hold (there may be no S)' : 'not fixed by the square';
	return /** @type {Record<Corner, Inference>} */ (
		Object.fromEntries(CORNERS.map((c) => [c, known[c] ?? { value: null, why: none }]))
	);
}

// ───────────────────────── Quantifier world ─────────────────────────

/**
 * @typedef {'circle' | 'square' | 'triangle'} Shape
 * @typedef {'red' | 'blue' | 'green'} Colour
 * @typedef {{ shape: Shape, colour: Colour } | null} Cell
 * @typedef {{ value: boolean, role: 'witness' | 'counterexample' | null, cells: number[], note: string }} Verdict
 */

/** Grid side length. */
export const WORLD_SIDE = 4;
export const SHAPES = /** @type {readonly Shape[]} */ (Object.freeze(['circle', 'square', 'triangle']));
export const COLOURS = /** @type {readonly Colour[]} */ (Object.freeze(['red', 'blue', 'green']));

/** @param {Shape} shape @param {Colour} colour @returns {Cell} */
const cell = (shape, colour) => ({ shape, colour });

/** The starting world, row by row (index = row × 4 + column). */
export const DEFAULT_WORLD = Object.freeze([
	cell('circle', 'red'), null, cell('square', 'blue'), null,
	cell('square', 'red'), cell('triangle', 'green'), cell('triangle', 'blue'), null,
	null, cell('circle', 'red'), null, cell('square', 'blue'),
	cell('square', 'green'), cell('triangle', 'red'), cell('square', 'blue'), null
]);

/**
 * The next state when a cell is clicked: empty → red, blue, green circle → … square → … triangle → empty.
 * @param {Cell} c the cell now
 * @returns {Cell}
 */
export function cycleCell(c) {
	const all = SHAPES.flatMap((s) => COLOURS.map((col) => `${s} ${col}`));
	const i = c === null ? -1 : all.indexOf(`${c.shape} ${c.colour}`);
	if (i + 1 >= all.length) return null;
	const [shape, colour] = all[i + 1].split(' ');
	return { shape: /** @type {Shape} */ (shape), colour: /** @type {Colour} */ (colour) };
}

/**
 * Name a cell's place for people.
 * @param {number} i the cell index
 * @returns {string} e.g. "row 2, column 3"
 */
export function cellPlace(i) {
	return `row ${Math.floor(i / WORLD_SIDE) + 1}, column ${(i % WORLD_SIDE) + 1}`;
}

/** @param {Cell[]} w @returns {number[]} */
const filled = (w) => w.map((_, i) => i).filter((i) => w[i] !== null);
/** @param {Cell} c */
const nameOf = (c) => (c === null ? 'empty' : `${c.colour} ${c.shape}`);
/** @param {Cell[]} w @param {number} i */
const at = (w, i) => `the ${nameOf(w[i])} at ${cellPlace(i)}`;

/**
 * @param {Cell[]} w the world
 * @param {(c: NonNullable<Cell>) => boolean} restrictor which things the claim is about
 * @param {(c: NonNullable<Cell>) => boolean} scope what must hold of each
 * @param {string} plural what the restrictor things are called, e.g. "circles"
 * @returns {Verdict}
 */
const every = (w, restrictor, scope, plural) => {
	const range = filled(w).filter((i) => restrictor(/** @type {NonNullable<Cell>} */ (w[i])));
	const bad = range.find((i) => !scope(/** @type {NonNullable<Cell>} */ (w[i])));
	if (bad !== undefined) return { value: false, role: 'counterexample', cells: [bad], note: `False: counterexample is ${at(w, bad)}.` };
	if (!range.length) return { value: true, role: null, cells: [], note: `True, vacuously: there are no ${plural}, so none breaks the rule.` };
	return { value: true, role: null, cells: [], note: `True: all ${range.length} ${plural} checked, none breaks it.` };
};

/**
 * @param {Cell[]} w @param {(c: NonNullable<Cell>) => boolean} test @param {string} what
 * @returns {Verdict}
 */
const some = (w, test, what) => {
	const hit = filled(w).find((i) => test(/** @type {NonNullable<Cell>} */ (w[i])));
	return hit !== undefined
		? { value: true, role: 'witness', cells: [hit], note: `True: witness is ${at(w, hit)}.` }
		: { value: false, role: null, cells: [], note: `False: there is no ${what} anywhere.` };
};

/** Cells to the right of I in the same row. @param {number} i @returns {number[]} */
const rightOf = (i) => Array.from({ length: WORLD_SIDE - 1 - (i % WORLD_SIDE) }, (_, k) => i + k + 1);

/**
 * @typedef {{ formal: string, english: string, evaluate: (w: Cell[]) => Verdict }} QuantStatement
 */

/** The statements the reader can pick, each with its formal and English form. */
export const QUANT_STATEMENTS = /** @type {readonly QuantStatement[]} */ (Object.freeze([
	{
		formal: '∀x (Circle(x) → Red(x))',
		english: 'Every circle is red.',
		evaluate: (w) => every(w, (c) => c.shape === 'circle', (c) => c.colour === 'red', 'circles')
	},
	{
		formal: '∃x (Square(x) ∧ Blue(x))',
		english: 'Some square is blue.',
		evaluate: (w) => some(w, (c) => c.shape === 'square' && c.colour === 'blue', 'blue square')
	},
	{
		formal: '¬∃x Triangle(x)',
		english: 'There are no triangles.',
		evaluate: (w) => {
			const s = some(w, (c) => c.shape === 'triangle', 'triangle');
			return s.value
				? { value: false, role: 'counterexample', cells: s.cells, note: `False: ${at(w, s.cells[0])} is a triangle.` }
				: { value: true, role: null, cells: [], note: 'True: no cell holds a triangle.' };
		}
	},
	{
		formal: '∀x (Red(x) → ∃y (Blue(y) ∧ RightOf(y, x)))',
		english: 'Every red thing has a blue thing to its right (same row).',
		evaluate: (w) => {
			const reds = filled(w).filter((i) => w[i]?.colour === 'red');
			const pairs = reds.map((i) => ({ i, j: rightOf(i).find((j) => w[j]?.colour === 'blue') }));
			const bad = pairs.find((p) => p.j === undefined);
			if (bad) return { value: false, role: 'counterexample', cells: [bad.i], note: `False: ${at(w, bad.i)} has nothing blue to its right.` };
			if (!reds.length) return { value: true, role: null, cells: [], note: 'True, vacuously: there is nothing red.' };
			return {
				value: true,
				role: 'witness',
				cells: [...new Set(pairs.flatMap((p) => [p.i, /** @type {number} */ (p.j)]))],
				note: `True: each of the ${reds.length} red things has a blue witness y to its right.`
			};
		}
	},
	{
		formal: '∀x (Square(x) → ¬Green(x))',
		english: 'No square is green.',
		evaluate: (w) => every(w, (c) => c.shape === 'square', (c) => c.colour !== 'green', 'squares')
	},
	{
		formal: '∃x (Triangle(x) ∧ Green(x))',
		english: 'Some triangle is green.',
		evaluate: (w) => some(w, (c) => c.shape === 'triangle' && c.colour === 'green', 'green triangle')
	},
	{
		formal: '∀x ∀y ((Circle(x) ∧ Circle(y)) → SameColour(x, y))',
		english: 'All circles are the same colour.',
		evaluate: (w) => {
			const circles = filled(w).filter((i) => w[i]?.shape === 'circle');
			const j = circles.find((k) => w[k]?.colour !== w[circles[0]]?.colour);
			if (j !== undefined)
				return { value: false, role: 'counterexample', cells: [circles[0], j], note: `False: counterexample pair x = ${at(w, circles[0])}, y = ${at(w, j)}.` };
			return { value: true, role: null, cells: [], note: circles.length ? `True: all ${circles.length} circles are ${w[circles[0]]?.colour}.` : 'True, vacuously: there are no circles.' };
		}
	}
]));

// ───────────────────────── Concept maps ─────────────────────────

/** @typedef {{ id: string, label?: string, detail?: string }} MapNode */
/** @typedef {{ from: string, to: string, label?: string }} MapEdge */

/**
 * Lay out a directed graph in columns: each node's column is the length of the longest
 * path reaching it from a node with no incoming arrows. Within a column nodes are ordered
 * by the average row of their predecessors, which keeps arrows short and uncrossed.
 * @param {MapNode[]} nodes the boxes
 * @param {MapEdge[]} edges the arrows between them, by node id
 * @returns {{ ok: true, layer: Record<string, number>, columns: string[][] } | { ok: false, error: string }}
 *   each node's column and the node ids in each column top to bottom, or an error naming
 *   a duplicate or unknown id or a cycle
 */
export function layerLayout(nodes, edges) {
	const ids = nodes.map((n) => n.id);
	const dup = ids.find((id, i) => ids.indexOf(id) !== i);
	if (dup !== undefined) return { ok: false, error: `Two nodes share the id “${dup}”.` };
	const unknown = edges.flatMap((e) => [e.from, e.to]).find((id) => !ids.includes(id));
	if (unknown !== undefined) return { ok: false, error: `An edge names “${unknown}”, which is not a node id.` };
	const preds = /** @type {Record<string, string[]>} */ (Object.fromEntries(ids.map((id) => [id, edges.filter((e) => e.to === id).map((e) => e.from)])));

	/** Assign layers in topological waves; whatever is left at the end lies on a cycle. */
	/** @param {Record<string, number>} done @returns {Record<string, number>} */
	const wave = (done) => {
		const ready = ids.filter((id) => !(id in done) && preds[id].every((p) => p in done));
		if (!ready.length) return done;
		return wave({ ...done, ...Object.fromEntries(ready.map((id) => [id, preds[id].reduce((m, p) => Math.max(m, done[p] + 1), 0)])) });
	};
	const layer = wave({});
	const stuck = ids.filter((id) => !(id in layer));
	if (stuck.length) return { ok: false, error: `The arrows form a cycle through: ${stuck.join(', ')}. A concept map must flow one way.` };

	const count = Math.max(0, ...Object.values(layer)) + 1;
	/** @param {string[][]} cols @param {number} c @returns {string[][]} */
	const order = (cols, c) => {
		if (c >= count) return cols;
		/** Height of an already placed node, 0 (top) to 1 (bottom). @param {string} id */
		const rowOf = (id) => {
			const col = cols[layer[id]];
			return (col.indexOf(id) + 0.5) / col.length;
		};
		/** Sources keep the order they were given in; others sit near their predecessors. @param {string} id */
		const score = (id) => (preds[id].length ? preds[id].reduce((s, p) => s + rowOf(p), 0) / preds[id].length : (ids.indexOf(id) + 0.5) / ids.length);
		const sorted = ids.filter((id) => layer[id] === c).sort((x, y) => score(x) - score(y) || ids.indexOf(x) - ids.indexOf(y));
		return order([...cols, sorted], c + 1);
	};
	return { ok: true, layer, columns: order([], 0) };
}

// ───────────────────────── Resistor colour code ─────────────────────────

/** Digit colours 0–9 (band colours are real-world colours, not theme colours). */
export const DIGIT_COLOURS = Object.freeze([
	{ name: 'black', hex: '#000000' },
	{ name: 'brown', hex: '#7b4a1e' },
	{ name: 'red', hex: '#d62828' },
	{ name: 'orange', hex: '#f77f00' },
	{ name: 'yellow', hex: '#f5d000' },
	{ name: 'green', hex: '#2a9d4b' },
	{ name: 'blue', hex: '#1f5fd1' },
	{ name: 'violet', hex: '#8338ec' },
	{ name: 'grey', hex: '#8d8d8d' },
	{ name: 'white', hex: '#ffffff' }
]);

/** Multiplier bands as powers of ten, −2 (silver, ×0.01) to 9 (white, ×10⁹). */
export const MULTIPLIERS = Object.freeze([
	{ exp: -2, name: 'silver', hex: '#c0c0c0' },
	{ exp: -1, name: 'gold', hex: '#c9a227' },
	...DIGIT_COLOURS.map((c, i) => ({ exp: i, name: c.name, hex: c.hex }))
]);

/** Tolerance bands in percent. */
export const TOLERANCES = Object.freeze([
	{ pct: 1, name: 'brown', hex: '#7b4a1e' },
	{ pct: 2, name: 'red', hex: '#d62828' },
	{ pct: 0.5, name: 'green', hex: '#2a9d4b' },
	{ pct: 0.25, name: 'blue', hex: '#1f5fd1' },
	{ pct: 0.1, name: 'violet', hex: '#8338ec' },
	{ pct: 0.05, name: 'grey', hex: '#8d8d8d' },
	{ pct: 5, name: 'gold', hex: '#c9a227' },
	{ pct: 10, name: 'silver', hex: '#c0c0c0' }
]);

/**
 * The resistance a 4-band code reads as.
 * @param {number} d1 the first digit band, 0–9
 * @param {number} d2 the second digit band, 0–9
 * @param {number} exp the multiplier band as a power of ten, −2 to 9
 * @returns {number} ohms
 */
export function resistorValue(d1, d2, exp) {
	return Number(`${10 * d1 + d2}e${exp}`);
}

/**
 * The 4-band code for a resistance, rounded to the 2 significant figures the code can show.
 * @param {number} ohms the resistance wanted
 * @returns {{ ok: true, d1: number, d2: number, exp: number, value: number, rounded: boolean } | { ok: false, error: string }}
 *   the digit and multiplier bands, the value they show and whether that differs from the input,
 *   or an error when the value is outside 0.10 Ω to 99 GΩ
 */
export function resistorCode(ohms) {
	if (!(Number.isFinite(ohms) && ohms > 0)) return { ok: false, error: 'Type a resistance above 0 Ω.' };
	const r = Number(ohms.toPrecision(2));
	const guess = Math.floor(Math.log10(r)) - 1;
	const n0 = Math.round(Number(`${r}e${-guess}`));
	const exp = n0 >= 100 ? guess + 1 : n0 < 10 ? guess - 1 : guess;
	const n = Math.round(Number(`${r}e${-exp}`));
	if (exp < -2) return { ok: false, error: 'Below 0.10 Ω: too small for the 4-band code.' };
	if (exp > 9) return { ok: false, error: 'Above 99 GΩ: too large for the 4-band code.' };
	const value = resistorValue(Math.floor(n / 10), n % 10, exp);
	return { ok: true, d1: Math.floor(n / 10), d2: n % 10, exp, value, rounded: value !== ohms };
}

/**
 * Read a typed resistance: "4700", "4.7k", "4k7", "2M2", "0R47", "10 Ω". k = kilo, M = mega, G = giga, R marks the decimal point.
 * @param {string} text what was typed
 * @returns {{ ok: true, value: number } | { ok: false, error: string }}
 */
export function parseOhms(text) {
	const s = String(text ?? '').replace(/\s+|Ω|ohms?/gi, '');
	const mult = /** @type {Record<string, number>} */ ({ '': 1, R: 1, r: 1, k: 1e3, K: 1e3, M: 1e6, G: 1e9, g: 1e9 });
	const inner = s.match(/^(\d+)([RrkKMGg])(\d+)$/);
	if (inner) return { ok: true, value: Number(`${inner[1]}.${inner[3]}`) * mult[inner[2]] };
	const plain = s.match(/^(\d+\.?\d*|\.\d+)([RrkKMGg]?)$/);
	if (plain) return { ok: true, value: Number(plain[1]) * mult[plain[2]] };
	if (/m$/.test(s)) return { ok: false, error: 'Use a capital M for megohms (lower-case m means milli).' };
	return { ok: false, error: `“${text}” is not a resistance. Try 4700, 4.7k or 4k7.` };
}

// ───────────────────────── Rectifier ─────────────────────────

/**
 * Simulate a diode rectifier with a smoothing capacitor across its load.
 * The capacitor charges to the rectified voltage whenever that is higher (ideal source),
 * and otherwise discharges through the load: v → v·e^(−dt/RC).
 * @param {{ mode: 'half' | 'full', c: number, load: number, vp?: number, f?: number, cycles?: number, samples?: number }} p
 *   mode: half-wave (one diode, 0.7 V drop) or full-wave bridge (two diodes, 1.4 V);
 *   c: capacitance in farads; load: resistance in ohms; vp: input peak volts (12);
 *   f: mains frequency in Hz (50); cycles: input cycles shown (3); samples: points in the window
 * @returns {{ t: number[], vin: number[], rect: number[], smooth: number[], vpk: number, drop: number,
 *   ripple: number, rippleEstimate: number, avg: number, current: number, rippleFreq: number }}
 *   time (s) and the three waveforms (V) over the window after one warm-up cycle, the peak output,
 *   the diode drop, simulated peak-to-peak ripple, the I/(fC) estimate, mean output, load current and ripple frequency
 */
export function rectifierSim({ mode, c, load, vp = 12, f = 50, cycles = 3, samples = 900 }) {
	const drop = mode === 'half' ? 0.7 : 1.4;
	const T = cycles / f;
	const dt = T / (samples - 1);
	const decay = Math.exp(-dt / (load * c));
	/** @param {number} t */
	const vinAt = (t) => vp * Math.sin(2 * Math.PI * f * t);
	/** @param {number} t */
	const rectAt = (t) => Math.max(0, (mode === 'half' ? vinAt(t) : Math.abs(vinAt(t))) - drop);
	/** @param {number} v @param {number} r */
	const next = (v, r) => Math.max(r, v * decay);
	const warmN = Math.ceil(1 / f / dt);
	const v0 = Array.from({ length: warmN }, (_, k) => rectAt((k - warmN) * dt)).reduce(next, 0);
	const t = Array.from({ length: samples }, (_, k) => k * dt);
	const rect = t.map(rectAt);
	const smooth = rect.reduce((acc, r) => [...acc, next(acc.length ? acc[acc.length - 1] : v0, r)], /** @type {number[]} */ ([]));
	const avg = smooth.reduce((s, v) => s + v, 0) / samples;
	const rippleFreq = mode === 'half' ? f : 2 * f;
	const current = avg / load;
	return {
		t,
		vin: t.map(vinAt),
		rect,
		smooth,
		vpk: vp - drop,
		drop,
		ripple: Math.max(...smooth) - Math.min(...smooth),
		rippleEstimate: current / (rippleFreq * c),
		avg,
		current,
		rippleFreq
	};
}
