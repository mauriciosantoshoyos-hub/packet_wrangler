// Pure logic behind the computer-science, cryptography and logic visuals:
// bits and gates, sorting and searching, graph search, a tiny CPU, a
// perceptron, classical ciphers, hashing, modular arithmetic, truth tables
// and Venn regions. Nothing here touches the page; the components only draw
// what these functions return. No function mutates its inputs.

// ───────────────────────── Random numbers ─────────────────────────

/**
 * Return pseudo-random numbers from a seed, so "new array" buttons can be
 * reproduced and tested (mulberry32).
 * @param {number} seed any integer; the same seed gives the same numbers
 * @param {number} count how many numbers to return
 * @returns {number[]} COUNT numbers in [0, 1)
 */
export function randoms(seed, count) {
	let a = seed >>> 0;
	const out = [];
	for (let i = 0; i < count; i++) {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		out.push(((t ^ (t >>> 14)) >>> 0) / 4294967296);
	}
	return out;
}

// ───────────────────────── Bits ─────────────────────────

/**
 * Keep a bit width between 1 and 32.
 * @param {number} bits the width asked for
 * @returns {number} a whole number from 1 to 32
 */
export function clampBits(bits) {
	return Math.min(32, Math.max(1, Math.round(Number(bits) || 8)));
}

/**
 * Wrap any whole number into the unsigned range of BITS bits.
 * @param {number} value the number to wrap (negative values wrap round)
 * @param {number} bits the width
 * @returns {number} a value from 0 to 2^bits − 1
 */
export function wrapUnsigned(value, bits) {
	const m = 2 ** bits;
	return (((Math.round(value) || 0) % m) + m) % m;
}

/**
 * Split an unsigned value into its bits, most significant first.
 * @param {number} value the unsigned value
 * @param {number} bits how many bits to return
 * @returns {number[]} 0s and 1s, index 0 is the highest place value
 */
export function toBits(value, bits) {
	return Array.from({ length: bits }, (_, i) => Math.floor(value / 2 ** (bits - 1 - i)) % 2);
}

/**
 * Join bits (most significant first) into an unsigned value.
 * @param {readonly number[]} bits 0s and 1s
 * @returns {number} the unsigned value
 */
export function fromBits(bits) {
	return bits.reduce((v, b) => v * 2 + (b ? 1 : 0), 0);
}

/**
 * Read an unsigned value as two's complement.
 * @param {number} value the unsigned value
 * @param {number} bits the width
 * @returns {number} the signed value, from −2^(bits−1) to 2^(bits−1) − 1
 */
export function toSigned(value, bits) {
	return value >= 2 ** (bits - 1) ? value - 2 ** bits : value;
}

/**
 * Flip one bit of a value.
 * @param {number} value the unsigned value
 * @param {number} bits the width
 * @param {number} index which bit, 0 being the most significant
 * @returns {number} the new unsigned value
 */
export function flipBit(value, bits, index) {
	return fromBits(toBits(value, bits).map((b, i) => (i === index ? 1 - b : b)));
}

/**
 * Write a value in hexadecimal, padded to the width.
 * @param {number} value the unsigned value
 * @param {number} bits the width, which sets the number of hex digits
 * @returns {string} upper-case hex digits
 */
export function toHex(value, bits) {
	return value.toString(16).toUpperCase().padStart(Math.ceil(bits / 4), '0');
}

// ───────────────────────── Logic gates ─────────────────────────

/** Gates the LogicGates visual can show. */
export const GATE_NAMES = Object.freeze(['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', 'HALF_ADDER', 'FULL_ADDER']);

/**
 * Name the inputs of a gate.
 * @param {string} gate one of GATE_NAMES
 * @returns {string[]} input names, e.g. ["A", "B"]
 */
export function gateInputNames(gate) {
	if (gate === 'NOT') return ['A'];
	if (gate === 'FULL_ADDER') return ['A', 'B', 'Cin'];
	return ['A', 'B'];
}

/**
 * Name the outputs of a gate.
 * @param {string} gate one of GATE_NAMES
 * @returns {string[]} output names, e.g. ["S", "C"] for a half adder
 */
export function gateOutputNames(gate) {
	if (gate === 'HALF_ADDER') return ['S', 'C'];
	if (gate === 'FULL_ADDER') return ['S', 'Cout'];
	return ['Q'];
}

/**
 * Apply one basic gate to one or two bits.
 * @param {string} type AND, OR, NOT, NAND, NOR or XOR
 * @param {number} a first input bit
 * @param {number} [b] second input bit (ignored by NOT)
 * @returns {number} the output bit
 */
export function gateBit(type, a, b = 0) {
	switch (type) {
		case 'AND': return a & b;
		case 'OR': return a | b;
		case 'NOT': return 1 - a;
		case 'NAND': return 1 - (a & b);
		case 'NOR': return 1 - (a | b);
		case 'XOR': return a ^ b;
		default: return 0;
	}
}

/**
 * Work out every wire of a full adder built from two half adders and an OR.
 * @param {number} a input bit A
 * @param {number} b input bit B
 * @param {number} cin carry-in bit
 * @returns {{ x1: number, s: number, c1: number, c2: number, cout: number }}
 *   x1 = A XOR B, s = x1 XOR Cin, c1 = A AND B, c2 = x1 AND Cin, cout = c1 OR c2
 */
export function fullAdder(a, b, cin) {
	const x1 = a ^ b;
	const c1 = a & b;
	const c2 = x1 & cin;
	return { x1, s: x1 ^ cin, c1, c2, cout: c1 | c2 };
}

/**
 * Evaluate a gate or adder on its inputs.
 * @param {string} gate one of GATE_NAMES
 * @param {readonly number[]} inputs input bits in gateInputNames order
 * @returns {number[]} output bits in gateOutputNames order
 */
export function evalGate(gate, inputs) {
	const [a = 0, b = 0, c = 0] = inputs;
	if (gate === 'HALF_ADDER') return [a ^ b, a & b];
	if (gate === 'FULL_ADDER') {
		const f = fullAdder(a, b, c);
		return [f.s, f.cout];
	}
	return [gateBit(gate, a, b)];
}

/**
 * List every combination of N input bits in counting order (00, 01, 10, 11…).
 * @param {number} n how many inputs
 * @returns {number[][]} 2^n rows, each with N bits, most significant first
 */
export function binaryRows(n) {
	return Array.from({ length: 2 ** n }, (_, i) => toBits(i, n));
}

// ───────────────────────── Sorting ─────────────────────────

/**
 * @typedef {{
 *   arr: number[], active: number[], pivot: number | null,
 *   range: [number, number] | null, done: number[],
 *   cmp: number, moves: number, note: string
 * }} SortFrame
 * arr is the array at this moment; active the indices being compared or
 * written; pivot the quicksort pivot's index; range the part being worked on
 * (inclusive); done the indices in the sorted part; cmp and moves the counts
 * so far; note a one-line explanation.
 */

/** Sorting algorithms SortViz knows, with their display names. */
export const SORT_ALGORITHMS = Object.freeze({
	bubble: 'Bubble sort',
	insertion: 'Insertion sort',
	selection: 'Selection sort',
	merge: 'Merge sort',
	quick: 'Quicksort'
});

/**
 * Make an array of distinct-looking random bar heights.
 * @param {number} n how many values
 * @param {number} seed the random seed
 * @returns {number[]} N whole numbers from 5 to 100
 */
export function randomArray(n, seed) {
	return randoms(seed, n).map((r) => 5 + Math.floor(r * 96));
}

/**
 * Run a sort and record every comparison and swap or write as a frame.
 * @param {string} algorithm a key of SORT_ALGORITHMS
 * @param {readonly number[]} input the array to sort (not changed)
 * @returns {SortFrame[]} frames from the starting array to the sorted one
 */
export function sortFrames(algorithm, input) {
	const a = [...input];
	const n = a.length;
	/** @type {SortFrame[]} */
	const frames = [];
	const done = new Set();
	let cmp = 0;
	let moves = 0;
	/**
	 * @param {number[]} active
	 * @param {string} note
	 * @param {number | null} [pivot]
	 * @param {[number, number] | null} [range]
	 */
	const snap = (active, note, pivot = null, range = null) =>
		frames.push({ arr: [...a], active, pivot, range, done: [...done].sort((x, y) => x - y), cmp, moves, note });
	/** @param {number} i @param {number} j */
	const swap = (i, j) => {
		[a[i], a[j]] = [a[j], a[i]];
		moves++;
	};
	snap([], 'Starting array');

	if (algorithm === 'bubble') {
		for (let i = 0; i < n - 1; i++) {
			let swapped = false;
			for (let j = 0; j < n - 1 - i; j++) {
				cmp++;
				snap([j, j + 1], `Compare ${a[j]} and ${a[j + 1]}`);
				if (a[j] > a[j + 1]) {
					swap(j, j + 1);
					swapped = true;
					snap([j, j + 1], `${a[j + 1]} > ${a[j]}, so swap them`);
				}
			}
			done.add(n - 1 - i);
			if (!swapped) break;
		}
	} else if (algorithm === 'insertion') {
		done.add(0);
		for (let i = 1; i < n; i++) {
			snap([i], `Insert ${a[i]} into the sorted part`);
			for (let j = i; j > 0; j--) {
				cmp++;
				snap([j - 1, j], `Compare ${a[j - 1]} and ${a[j]}`);
				if (a[j - 1] <= a[j]) break;
				swap(j - 1, j);
				snap([j - 1, j], `${a[j]} > ${a[j - 1]}, so shift it right`);
			}
			done.add(i);
		}
	} else if (algorithm === 'selection') {
		for (let i = 0; i < n - 1; i++) {
			let min = i;
			for (let j = i + 1; j < n; j++) {
				cmp++;
				snap([min, j], `Smallest so far is ${a[min]}; compare with ${a[j]}`);
				if (a[j] < a[min]) min = j;
			}
			if (min !== i) {
				swap(i, min);
				snap([i, min], `Move the smallest, ${a[i]}, to position ${i}`);
			}
			done.add(i);
		}
	} else if (algorithm === 'merge') {
		/** @param {number} lo @param {number} hi exclusive */
		const sort = (lo, hi) => {
			if (hi - lo < 2) return;
			const mid = Math.floor((lo + hi) / 2);
			sort(lo, mid);
			sort(mid, hi);
			const left = a.slice(lo, mid);
			const right = a.slice(mid, hi);
			/** @type {[number, number]} */
			const range = [lo, hi - 1];
			const what = hi - lo <= 8 ? `[${left.join(', ')}] with [${right.join(', ')}]` : `the sorted halves of positions ${lo}–${hi - 1}`;
			snap([], `Merge ${what}`, null, range);
			let i = 0;
			let j = 0;
			let k = lo;
			while (i < left.length || j < right.length) {
				let take;
				if (i < left.length && j < right.length) {
					cmp++;
					take = left[i] <= right[j] ? left[i++] : right[j++];
				} else take = i < left.length ? left[i++] : right[j++];
				a[k] = take;
				moves++;
				snap([k], `Write ${take} at position ${k}`, null, range);
				k++;
			}
		};
		sort(0, n);
	} else if (algorithm === 'quick') {
		/** @param {number} lo @param {number} hi inclusive */
		const sort = (lo, hi) => {
			if (lo > hi) return;
			if (lo === hi) {
				done.add(lo);
				return;
			}
			const pivot = a[hi];
			/** @type {[number, number]} */
			const range = [lo, hi];
			let i = lo;
			for (let j = lo; j < hi; j++) {
				cmp++;
				snap([j], `Is ${a[j]} smaller than the pivot ${pivot}?`, hi, range);
				if (a[j] < pivot) {
					if (i !== j) {
						swap(i, j);
						snap([i, j], `Yes: swap it into the left part`, hi, range);
					}
					i++;
				}
			}
			if (i !== hi) swap(i, hi);
			done.add(i);
			snap([i], `Pivot ${pivot} goes to its final place, ${i}`, i, range);
			sort(lo, i - 1);
			sort(i + 1, hi);
		};
		sort(0, n - 1);
	}
	for (let i = 0; i < n; i++) done.add(i);
	snap([], 'Sorted');
	return frames;
}

// ───────────────────────── Searching ─────────────────────────

/**
 * Make a sorted list of distinct whole numbers with random gaps.
 * @param {number} n how many numbers
 * @param {number} seed the random seed
 * @returns {number[]} N increasing numbers starting near 2
 */
export function sortedList(n, seed) {
	return randoms(seed, n).reduce((acc, r) => [...acc, (acc.length ? acc[acc.length - 1] : 0) + 1 + Math.floor(r * 4)], /** @type {number[]} */ ([]));
}

/**
 * @typedef {{ low: number, high: number, mid: number | null, found: boolean | null, cmp: number, note: string }} SearchFrame
 * low and high bound the range still possible; mid is the index being
 * checked; found is true or false once the search ends; cmp the comparisons.
 */

/**
 * Record each step of a binary search.
 * @param {readonly number[]} list a sorted list
 * @param {number} target the value to look for
 * @returns {SearchFrame[]} the first frame is before any comparison; each
 *   later frame is one comparison, and the last says found or not
 */
export function binarySearchFrames(list, target) {
	/** @type {SearchFrame[]} */
	const frames = [{ low: 0, high: list.length - 1, mid: null, found: null, cmp: 0, note: `Look for ${target} anywhere in the list` }];
	let low = 0;
	let high = list.length - 1;
	let cmp = 0;
	while (low <= high) {
		const mid = Math.floor((low + high) / 2);
		const v = list[mid];
		cmp++;
		if (v === target) {
			frames.push({ low, high, mid, found: true, cmp, note: `Middle is ${v}: found it at position ${mid}` });
			return frames;
		}
		const note = v < target ? `Middle is ${v} < ${target}: drop the left half` : `Middle is ${v} > ${target}: drop the right half`;
		frames.push({ low, high, mid, found: null, cmp, note });
		if (v < target) low = mid + 1;
		else high = mid - 1;
	}
	frames.push({ low, high, mid: null, found: false, cmp, note: `Nothing left to check: ${target} is not in the list` });
	return frames;
}

/**
 * Count the comparisons a linear search makes, checking from the left.
 * @param {readonly number[]} list the list
 * @param {number} target the value to look for
 * @returns {{ cmp: number, index: number }} comparisons made, and the index found (−1 if none)
 */
export function linearSearch(list, target) {
	const index = list.indexOf(target);
	return { cmp: index === -1 ? list.length : index + 1, index };
}

// ───────────────────────── Graph search ─────────────────────────

/**
 * @typedef {{ nodes: { id: string, x: number, y: number }[], edges: [string, string][] }} Graph
 * @typedef {{
 *   current: string | null, frontier: string[], visited: string[],
 *   seen: string[], parent: Record<string, string>, note: string
 * }} GraphFrame
 * frontier is in storage order (queue: front first; stack: bottom first);
 * visited lists nodes in the order they were visited; seen are nodes ever
 * added to the frontier; parent maps a node to the node that reached it.
 */

/** A fixed nine-node graph laid out in a 600 × 360 box. */
export const DEMO_GRAPH = Object.freeze({
	nodes: [
		{ id: 'A', x: 70, y: 180 }, { id: 'B', x: 190, y: 80 }, { id: 'C', x: 190, y: 280 },
		{ id: 'D', x: 320, y: 50 }, { id: 'E', x: 320, y: 180 }, { id: 'F', x: 320, y: 310 },
		{ id: 'G', x: 450, y: 90 }, { id: 'H', x: 450, y: 270 }, { id: 'I', x: 545, y: 180 }
	],
	edges: /** @type {[string, string][]} */ ([
		['A', 'B'], ['A', 'C'], ['B', 'D'], ['B', 'E'], ['C', 'E'], ['C', 'F'],
		['D', 'G'], ['E', 'G'], ['E', 'H'], ['F', 'H'], ['G', 'I'], ['H', 'I']
	])
});

/**
 * List a node's neighbours in alphabetical order.
 * @param {readonly [string, string][]} edges undirected edges
 * @param {string} id the node
 * @returns {string[]} the neighbours, sorted
 */
export function neighbours(edges, id) {
	return edges.flatMap(([u, v]) => (u === id ? [v] : v === id ? [u] : [])).sort();
}

/**
 * Run breadth-first (queue) or depth-first (stack) search and record each step.
 * Neighbours are taken in alphabetical order.
 * @param {Graph} graph the graph
 * @param {string} start the node to start from
 * @param {'bfs' | 'dfs'} mode which search
 * @returns {GraphFrame[]} the first frame has only START in the frontier; each
 *   later frame visits one node; the last has an empty frontier
 */
export function graphSearchFrames(graph, start, mode) {
	/** @type {GraphFrame[]} */
	const frames = [];
	/** @type {string[]} */
	let frontier = [start];
	/** @type {string[]} */
	const visited = [];
	const seen = new Set([start]);
	/** @type {Record<string, string>} */
	const parent = {};
	/** @type {Record<string, string>} */
	const pushedBy = {};
	const word = mode === 'bfs' ? 'queue' : 'stack';
	frames.push({ current: null, frontier: [...frontier], visited: [], seen: [...seen], parent: {}, note: `Put ${start} in the ${word}` });
	while (frontier.length) {
		/** @type {string} */
		let node;
		const skipped = [];
		if (mode === 'bfs') {
			node = frontier[0];
			frontier = frontier.slice(1);
		} else {
			node = frontier[frontier.length - 1];
			frontier = frontier.slice(0, -1);
			while (visited.includes(node) && frontier.length) {
				skipped.push(node);
				node = frontier[frontier.length - 1];
				frontier = frontier.slice(0, -1);
			}
			if (visited.includes(node)) {
				skipped.push(node);
				frames.push({ current: null, frontier: [], visited: [...visited], seen: [...seen], parent: { ...parent }, note: `Skip ${skipped.join(', ')} (already visited). The stack is empty: done` });
				break;
			}
			if (pushedBy[node]) parent[node] = pushedBy[node];
		}
		visited.push(node);
		const fresh = neighbours(graph.edges, node).filter((m) => (mode === 'bfs' ? !seen.has(m) : !visited.includes(m)));
		if (mode === 'bfs') {
			for (const m of fresh) {
				seen.add(m);
				parent[m] = node;
			}
			frontier = [...frontier, ...fresh];
		} else {
			for (const m of fresh) {
				seen.add(m);
				pushedBy[m] = node;
			}
			frontier = [...frontier, ...[...fresh].reverse()];
		}
		const skip = skipped.length ? `Skip ${skipped.join(', ')} (already visited). ` : '';
		const take = mode === 'bfs' ? 'Take' : 'Pop';
		const add = fresh.length ? `add ${fresh.join(', ')}` : 'nothing new to add';
		const end = frontier.length ? '' : `. The ${word} is empty: done`;
		frames.push({ current: node, frontier: [...frontier], visited: [...visited], seen: [...seen], parent: { ...parent }, note: `${skip}${take} ${node}, visit it, ${add}${end}` });
	}
	return frames;
}

// ───────────────────────── Stack and queue ─────────────────────────

/**
 * Add an item at the end (push onto a stack or enqueue at the back of a queue).
 * @template T
 * @param {readonly T[]} list the stack or queue
 * @param {T} item the item to add
 * @returns {T[]} a new list with ITEM last
 */
export function pushItem(list, item) {
	return [...list, item];
}

/**
 * Remove the item a stack gives back: the last one in.
 * @template T
 * @param {readonly T[]} list the stack, bottom first
 * @returns {{ list: T[], item: T | undefined }} the new stack and the item removed
 */
export function popItem(list) {
	return { list: list.slice(0, -1), item: list[list.length - 1] };
}

/**
 * Remove the item a queue gives back: the first one in.
 * @template T
 * @param {readonly T[]} list the queue, front first
 * @returns {{ list: T[], item: T | undefined }} the new queue and the item removed
 */
export function dequeueItem(list) {
	return { list: list.slice(1), item: list[0] };
}

// ───────────────────────── Tiny CPU ─────────────────────────

/** Opcodes; an instruction word is opcode × 100 + address. */
export const OPCODES = Object.freeze(['HALT', 'LOAD', 'ADD', 'SUB', 'STORE', 'JUMP', 'JZ', 'OUT']);

/** What each instruction does, in a few words. */
export const OPCODE_HELP = Object.freeze({
	HALT: 'stop',
	LOAD: 'ACC ← memory[addr]',
	ADD: 'ACC ← ACC + memory[addr]',
	SUB: 'ACC ← ACC − memory[addr]',
	STORE: 'memory[addr] ← ACC',
	JUMP: 'PC ← addr',
	JZ: 'if ACC = 0 then PC ← addr',
	OUT: 'print ACC'
});

/**
 * Build an instruction word.
 * @param {string} op one of OPCODES
 * @param {number} [addr] the address operand (0 to 99)
 * @returns {number} op × 100 + addr
 */
export function encode(op, addr = 0) {
	return OPCODES.indexOf(op) * 100 + addr;
}

/**
 * Split an instruction word into opcode and address.
 * @param {number} word the instruction word
 * @returns {{ op: string | null, addr: number }} op is null for an unknown opcode
 */
export function decode(word) {
	const code = Math.floor(word / 100);
	return { op: OPCODES[code] ?? null, addr: word % 100 };
}

/**
 * Write an instruction word as assembly, e.g. 108 → "LOAD 8".
 * @param {number} word the instruction word
 * @returns {string} the mnemonic and operand
 */
export function disassemble(word) {
	const { op, addr } = decode(word);
	if (op === null) return `? ${word}`;
	return op === 'HALT' || op === 'OUT' ? op : `${op} ${addr}`;
}

/**
 * @typedef {{ title: string, mem: number[], code: number, comments: Record<number, string> }} CpuProgram
 * code is how many cells at the start hold instructions; the rest are data.
 */

/** @type {Readonly<Record<string, CpuProgram>>} */
export const CPU_PROGRAMS = Object.freeze({
	add: {
		title: 'Add two numbers',
		mem: [encode('LOAD', 5), encode('ADD', 6), encode('STORE', 7), encode('OUT'), encode('HALT'), 7, 5, 0],
		code: 5,
		comments: { 0: 'ACC ← first number', 1: 'add the second', 2: 'save the sum', 3: 'print it', 4: 'stop', 5: 'first number', 6: 'second number', 7: 'the sum goes here' }
	},
	countdown: {
		title: 'Count down to zero',
		mem: [encode('LOAD', 8), encode('OUT'), encode('JZ', 6), encode('SUB', 9), encode('STORE', 8), encode('JUMP', 1), encode('HALT'), 0, 3, 1],
		code: 7,
		comments: { 0: 'ACC ← counter', 1: 'print it', 2: 'zero? then stop', 3: 'subtract one', 4: 'save counter', 5: 'loop back', 6: 'stop', 8: 'counter', 9: 'the constant 1' }
	}
});

/**
 * @typedef {{
 *   mem: number[], pc: number, ir: number | null, op: string | null, addr: number | null,
 *   acc: number, phase: 'ready' | 'fetch' | 'decode' | 'execute' | 'halted',
 *   out: number[], note: string, read: number | null, wrote: number | null, cycles: number
 * }} CpuState
 * phase is the phase just done; read and wrote are the memory cells touched
 * by it; cycles counts finished instructions.
 */

/**
 * Make a CPU ready to run a program.
 * @param {CpuProgram} program the program and its data
 * @returns {CpuState} PC at 0, everything else empty
 */
export function cpuInit(program) {
	return { mem: [...program.mem], pc: 0, ir: null, op: null, addr: null, acc: 0, phase: 'ready', out: [], note: 'Ready. Press Step to fetch the first instruction.', read: null, wrote: null, cycles: 0 };
}

/**
 * Do one phase of the fetch–decode–execute cycle.
 * @param {CpuState} s the CPU now
 * @returns {CpuState} the CPU after the next phase (unchanged once halted)
 */
export function cpuStep(s) {
	if (s.phase === 'halted') return s;
	const base = { ...s, read: null, wrote: null };
	if (s.phase === 'ready' || s.phase === 'execute') {
		if (s.pc < 0 || s.pc >= s.mem.length) return { ...base, phase: 'halted', note: `PC ${s.pc} is outside memory: stop` };
		const ir = s.mem[s.pc];
		return { ...base, phase: 'fetch', ir, op: null, addr: null, pc: s.pc + 1, read: s.pc, note: `Fetch: copy memory[${s.pc}] = ${ir} into IR, then PC → ${s.pc + 1}` };
	}
	if (s.phase === 'fetch') {
		const { op, addr } = decode(s.ir ?? 0);
		if (op === null) return { ...base, phase: 'halted', note: `Decode: ${s.ir} is not an instruction: stop` };
		const what = op === 'HALT' || op === 'OUT' ? op : `${op} ${addr}`;
		return { ...base, phase: 'decode', op, addr, note: `Decode: ${s.ir} means ${what} (${OPCODE_HELP[/** @type {keyof typeof OPCODE_HELP} */ (op)].replace('addr', String(addr))})` };
	}
	// decode → execute
	const addr = s.addr ?? 0;
	const exec = { ...base, phase: /** @type {const} */ ('execute'), cycles: s.cycles + 1 };
	const at = (/** @type {number} */ i) => s.mem[i] ?? 0;
	switch (s.op) {
		case 'LOAD':
			return { ...exec, acc: at(addr), read: addr, note: `Execute: ACC ← memory[${addr}] = ${at(addr)}` };
		case 'ADD':
			return { ...exec, acc: s.acc + at(addr), read: addr, note: `Execute: ACC ← ${s.acc} + ${at(addr)} = ${s.acc + at(addr)}` };
		case 'SUB':
			return { ...exec, acc: s.acc - at(addr), read: addr, note: `Execute: ACC ← ${s.acc} − ${at(addr)} = ${s.acc - at(addr)}` };
		case 'STORE':
			return { ...exec, mem: s.mem.map((v, i) => (i === addr ? s.acc : v)), wrote: addr, note: `Execute: memory[${addr}] ← ACC = ${s.acc}` };
		case 'JUMP':
			return { ...exec, pc: addr, note: `Execute: PC ← ${addr}` };
		case 'JZ':
			return s.acc === 0
				? { ...exec, pc: addr, note: `Execute: ACC is 0, so jump: PC ← ${addr}` }
				: { ...exec, note: `Execute: ACC is ${s.acc}, not 0, so no jump` };
		case 'OUT':
			return { ...exec, out: [...s.out, s.acc], note: `Execute: print ACC = ${s.acc}` };
		default:
			return { ...exec, phase: 'halted', note: 'Execute: HALT. The program has finished.' };
	}
}

// ───────────────────────── Perceptron ─────────────────────────

/**
 * @typedef {{ x: number, y: number, label: 0 | 1 }} Point
 * @typedef {{ w1: number, w2: number, b: number }} Weights
 * @typedef {{ xmin: number, xmax: number, ymin: number, ymax: number }} Box
 */

/**
 * Make 2-D points of two classes inside [−1, 1]².
 * @param {boolean} separable true: a straight line splits the classes, with a
 *   margin; false: two overlapping clouds
 * @param {number} seed the random seed
 * @param {number} [count] how many points
 * @returns {Point[]} the points with labels 0 or 1
 */
export function makePoints(separable, seed, count = 40) {
	const r = randoms(seed, count * 8);
	if (separable) {
		/** @type {Point[]} */
		const out = [];
		for (let i = 0; i + 1 < r.length && out.length < count; i += 2) {
			const x = r[i] * 2 - 1;
			const y = r[i + 1] * 2 - 1;
			const d = y - (0.5 * x + 0.1);
			if (Math.abs(d) >= 0.12) out.push({ x, y, label: d > 0 ? 1 : 0 });
		}
		return out;
	}
	return Array.from({ length: count }, (_, i) => {
		const label = /** @type {0 | 1} */ (i % 2);
		const u1 = Math.max(r[4 * i], 1e-9);
		const u2 = r[4 * i + 1];
		const rad = Math.sqrt(-2 * Math.log(u1)) * 0.33;
		const [cx, cy] = label ? [0.3, 0.3] : [-0.3, -0.25];
		const clip = (/** @type {number} */ v) => Math.max(-0.97, Math.min(0.97, v));
		return { x: clip(cx + rad * Math.cos(2 * Math.PI * u2)), y: clip(cy + rad * Math.sin(2 * Math.PI * u2)), label };
	});
}

/**
 * Classify a point with a perceptron: 1 if w1·x + w2·y + b ≥ 0, else 0.
 * @param {Weights} w the weights and bias
 * @param {{ x: number, y: number }} p the point
 * @returns {0 | 1} the predicted class
 */
export function predict(w, p) {
	return w.w1 * p.x + w.w2 * p.y + w.b >= 0 ? 1 : 0;
}

/**
 * Measure the share of points classified correctly.
 * @param {Weights} w the weights and bias
 * @param {readonly Point[]} points the labelled points
 * @returns {number} from 0 to 1 (1 for no points)
 */
export function accuracy(w, points) {
	if (!points.length) return 1;
	return points.filter((p) => predict(w, p) === p.label).length / points.length;
}

/**
 * Apply the perceptron rule w ← w + η(y − ŷ)x to the next misclassified point.
 * @param {Weights} w the weights now
 * @param {readonly Point[]} points the labelled points
 * @param {number} eta the learning rate η
 * @param {number} start the index to start looking from (wraps round)
 * @returns {{ w: Weights, index: number }} the new weights and the point used;
 *   index is −1 and w unchanged when every point is already right
 */
export function trainStep(w, points, eta, start) {
	const n = points.length;
	for (let k = 0; k < n; k++) {
		const index = (((start + k) % n) + n) % n;
		const p = points[index];
		const err = p.label - predict(w, p);
		if (err !== 0) return { w: { w1: w.w1 + eta * err * p.x, w2: w.w2 + eta * err * p.y, b: w.b + eta * err }, index };
	}
	return { w, index: -1 };
}

/**
 * Find where the line w1·x + w2·y + b = 0 crosses a box.
 * @param {Weights} w the weights and bias
 * @param {Box} box the visible area
 * @returns {[number, number][] | null} two end points, or null if the line misses the box
 */
export function lineInBox(w, box) {
	/** @type {[number, number][]} */
	const pts = [];
	/** @param {number} x @param {number} y */
	const add = (x, y) => {
		const inside = x >= box.xmin - 1e-9 && x <= box.xmax + 1e-9 && y >= box.ymin - 1e-9 && y <= box.ymax + 1e-9;
		if (inside && !pts.some(([a, b]) => Math.abs(a - x) < 1e-9 && Math.abs(b - y) < 1e-9)) pts.push([x + 0, y + 0]); // + 0 turns −0 into 0
	};
	if (Math.abs(w.w2) > 1e-12) for (const x of [box.xmin, box.xmax]) add(x, -(w.w1 * x + w.b) / w.w2);
	if (Math.abs(w.w1) > 1e-12) for (const y of [box.ymin, box.ymax]) add(-(w.w2 * y + w.b) / w.w1, y);
	return pts.length >= 2 ? [pts[0], pts[1]] : null;
}

/**
 * Cut a box down to the side where w1·x + w2·y + b ≥ 0 (the class-1 side).
 * @param {Weights} w the weights and bias
 * @param {Box} box the visible area
 * @returns {[number, number][]} the polygon's corners (empty if none of the box is on that side)
 */
export function halfPlane(w, box) {
	/** @type {[number, number][]} */
	const corners = [[box.xmin, box.ymin], [box.xmax, box.ymin], [box.xmax, box.ymax], [box.xmin, box.ymax]];
	const f = (/** @type {[number, number]} */ [x, y]) => w.w1 * x + w.w2 * y + w.b;
	/** @type {[number, number][]} */
	const out = [];
	corners.forEach((p, i) => {
		const q = corners[(i + 1) % 4];
		const fp = f(p);
		const fq = f(q);
		if (fp >= 0) out.push(p);
		if ((fp >= 0) !== (fq >= 0)) {
			const t = fp / (fp - fq);
			out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
		}
	});
	return out;
}

// ───────────────────────── Classical ciphers ─────────────────────────

/** English letter frequencies A–Z, in percent. */
export const ENGLISH_FREQ = Object.freeze([
	8.167, 1.492, 2.782, 4.253, 12.702, 2.228, 2.015, 6.094, 6.966, 0.153, 0.772, 4.025, 2.406,
	6.749, 7.507, 1.929, 0.095, 5.987, 6.327, 9.056, 2.758, 0.978, 2.36, 0.15, 1.974, 0.074
]);

/**
 * Shift one character through the alphabet, keeping its case; other characters pass through.
 * @param {string} ch one character
 * @param {number} k how far to shift (any whole number; negative goes back)
 * @returns {string} the shifted character
 */
export function shiftLetter(ch, k) {
	const c = ch.charCodeAt(0);
	const s = ((k % 26) + 26) % 26;
	if (c >= 65 && c <= 90) return String.fromCharCode(65 + ((c - 65 + s) % 26));
	if (c >= 97 && c <= 122) return String.fromCharCode(97 + ((c - 97 + s) % 26));
	return ch;
}

/**
 * Caesar cipher: shift every letter by the same amount.
 * @param {string} text the text
 * @param {number} shift the shift (use the negative to decrypt)
 * @returns {string} the shifted text
 */
export function caesar(text, shift) {
	return Array.from(text, (ch) => shiftLetter(ch, shift)).join('');
}

/**
 * Vigenère cipher: shift each letter by the matching key letter (A = 0).
 * The key moves on only at letters, so spaces and punctuation are kept.
 * @param {string} text the text
 * @param {string} key the key; non-letters in it are ignored
 * @param {boolean} [decrypt] true to undo the cipher
 * @returns {string} the result (TEXT unchanged if the key has no letters)
 */
export function vigenere(text, key, decrypt = false) {
	const shifts = Array.from(key.toUpperCase()).filter((c) => c >= 'A' && c <= 'Z').map((c) => c.charCodeAt(0) - 65);
	if (!shifts.length) return text;
	let i = 0;
	return Array.from(text, (ch) => {
		if (!/[A-Za-z]/.test(ch)) return ch;
		const k = shifts[i++ % shifts.length];
		return shiftLetter(ch, decrypt ? -k : k);
	}).join('');
}

/**
 * Count each letter A–Z, ignoring case and other characters.
 * @param {string} text the text
 * @returns {number[]} 26 counts
 */
export function letterCounts(text) {
	return Array.from(text.toUpperCase()).reduce((acc, ch) => {
		const i = ch.charCodeAt(0) - 65;
		return i >= 0 && i < 26 ? acc.map((v, j) => (j === i ? v + 1 : v)) : acc;
	}, Array(26).fill(0));
}

/**
 * Turn counts into percentages of the total.
 * @param {readonly number[]} counts the counts
 * @returns {number[]} percentages (all 0 when the total is 0)
 */
export function percentages(counts) {
	const total = counts.reduce((a, b) => a + b, 0);
	return counts.map((c) => (total ? (100 * c) / total : 0));
}

/**
 * Score how far letter counts are from English (chi-squared; lower is more English-like).
 * @param {readonly number[]} counts 26 letter counts
 * @returns {number} the chi-squared statistic (0 for no letters)
 */
export function chiSquared(counts) {
	const total = counts.reduce((a, b) => a + b, 0);
	if (!total) return 0;
	return counts.reduce((sum, obs, i) => {
		const exp = (total * ENGLISH_FREQ[i]) / 100;
		return sum + (obs - exp) ** 2 / exp;
	}, 0);
}

/**
 * Break a Caesar cipher by trying all 26 shifts and keeping the most English-looking.
 * @param {string} ciphertext the encrypted text
 * @returns {{ shift: number, scores: number[], plaintext: string }} the shift that
 *   was used to encrypt, the chi-squared score of undoing each shift 0–25, and the decrypted text
 */
export function crackCaesar(ciphertext) {
	const scores = Array.from({ length: 26 }, (_, s) => chiSquared(letterCounts(caesar(ciphertext, -s))));
	const shift = scores.reduce((best, v, i) => (v < scores[best] ? i : best), 0);
	return { shift, scores, plaintext: caesar(ciphertext, -shift) };
}

// ───────────────────────── Hashing ─────────────────────────

/**
 * Encode text as UTF-8 bytes.
 * @param {string} text the text
 * @returns {number[]} byte values 0–255
 */
export function utf8Bytes(text) {
	return Array.from(new TextEncoder().encode(text));
}

/**
 * FNV-1a 32-bit hash of text's UTF-8 bytes.
 * @param {string} text the text
 * @returns {number} an unsigned 32-bit hash
 */
export function fnv1a32(text) {
	return utf8Bytes(text).reduce((h, byte) => Math.imul(h ^ byte, 16777619) >>> 0, 2166136261);
}

/**
 * Write a 32-bit value as 8 hex digits.
 * @param {number} n the unsigned value
 * @returns {string} e.g. "4F9F2CAB"
 */
export function hex32(n) {
	return (n >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

/**
 * Count the bits that differ between two 32-bit values.
 * @param {number} a one value
 * @param {number} b the other
 * @returns {number} from 0 to 32
 */
export function bitDiff(a, b) {
	return toBits((a ^ b) >>> 0, 32).reduce((s, v) => s + v, 0);
}

// ───────────────────────── Modular arithmetic ─────────────────────────

/**
 * Compute base^exp mod m by repeated squaring.
 * @param {number | bigint} base the base
 * @param {number | bigint} exp the exponent (0 or more)
 * @param {number | bigint} mod the modulus (1 or more)
 * @returns {bigint} the result, from 0 to mod − 1
 */
export function modPow(base, exp, mod) {
	const m = BigInt(mod);
	if (m === 1n) return 0n;
	let b = ((BigInt(base) % m) + m) % m;
	let e = BigInt(exp);
	let r = 1n;
	while (e > 0n) {
		if (e & 1n) r = (r * b) % m;
		b = (b * b) % m;
		e >>= 1n;
	}
	return r;
}

/**
 * Greatest common divisor.
 * @param {number | bigint} a one number
 * @param {number | bigint} b the other
 * @returns {bigint} gcd(a, b), never negative
 */
export function gcd(a, b) {
	let x = BigInt(a) < 0n ? -BigInt(a) : BigInt(a);
	let y = BigInt(b) < 0n ? -BigInt(b) : BigInt(b);
	while (y) [x, y] = [y, x % y];
	return x;
}

/**
 * Inverse of a modulo m, by the extended Euclidean algorithm.
 * @param {number | bigint} a the number to invert
 * @param {number | bigint} m the modulus
 * @returns {{ ok: true, value: bigint } | { ok: false, error: string }} the d with a·d ≡ 1 (mod m), or why there is none
 */
export function modInverse(a, m) {
	const M = BigInt(m);
	let [r0, r1] = [((BigInt(a) % M) + M) % M, M];
	let [s0, s1] = [1n, 0n];
	while (r1) {
		const q = r0 / r1;
		[r0, r1] = [r1, r0 - q * r1];
		[s0, s1] = [s1, s0 - q * s1];
	}
	if (r0 !== 1n) return { ok: false, error: `${a} has no inverse mod ${m} (they share the factor ${r0})` };
	return { ok: true, value: ((s0 % M) + M) % M };
}

/**
 * Test whether a small whole number is prime.
 * @param {number} n the number
 * @returns {boolean} true if prime
 */
export function isPrime(n) {
	if (!Number.isInteger(n) || n < 2) return false;
	for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
	return true;
}

/**
 * List the primes in a range.
 * @param {number} lo the smallest allowed
 * @param {number} hi the largest allowed
 * @returns {number[]} the primes from LO to HI
 */
export function primesBetween(lo, hi) {
	return Array.from({ length: Math.max(0, hi - lo + 1) }, (_, i) => lo + i).filter(isPrime);
}

/**
 * Test whether g generates every non-zero value mod p (a primitive root).
 * @param {number} g the base
 * @param {number} p a prime
 * @returns {boolean} true if g^1 … g^(p−1) mod p hit every value 1 … p−1
 */
export function isPrimitiveRoot(g, p) {
	if (g % p === 0) return false;
	let v = 1;
	for (let k = 1; k < p - 1; k++) {
		v = (v * g) % p;
		if (v === 1) return false;
	}
	return true;
}

/**
 * Diffie–Hellman with small numbers.
 * @param {number} p the public prime
 * @param {number} g the public base
 * @param {number} a Alice's secret
 * @param {number} b Bob's secret
 * @returns {{ A: number, B: number, sAlice: number, sBob: number }} the public
 *   values A = g^a and B = g^b mod p, and the secret each side works out (B^a and A^b)
 */
export function diffieHellman(p, g, a, b) {
	const A = Number(modPow(g, a, p));
	const B = Number(modPow(g, b, p));
	return { A, B, sAlice: Number(modPow(B, a, p)), sBob: Number(modPow(A, b, p)) };
}

/** Public exponents RSA tries, smallest first. */
export const RSA_EXPONENTS = Object.freeze([3, 5, 17, 257, 65537]);

/**
 * Make an RSA key pair from two primes.
 * @param {number} p the first prime
 * @param {number} q the second prime (must differ from p)
 * @returns {{ ok: true, n: number, phi: number, e: number, d: number } | { ok: false, error: string }}
 *   n = pq, φ = (p−1)(q−1), e the first of RSA_EXPONENTS coprime to φ, d = e⁻¹ mod φ
 */
export function rsaKeys(p, q) {
	if (!isPrime(p) || !isPrime(q)) return { ok: false, error: 'p and q must both be prime' };
	if (p === q) return { ok: false, error: 'p and q must be different primes' };
	const n = p * q;
	const phi = (p - 1) * (q - 1);
	const e = RSA_EXPONENTS.find((x) => gcd(x, phi) === 1n);
	if (e === undefined) return { ok: false, error: `no exponent in ${RSA_EXPONENTS.join(', ')} is coprime to φ = ${phi}` };
	const inv = modInverse(e, phi);
	if (!inv.ok) return inv;
	return { ok: true, n, phi, e, d: Number(inv.value) };
}

// ───────────────────────── Propositional logic ─────────────────────────

/**
 * @typedef {{ k: 'var', name: string }
 *   | { k: 'not', a: Formula }
 *   | { k: 'and' | 'or' | 'imp' | 'iff', a: Formula, b: Formula }} Formula
 * @typedef {{ ok: true, node: Formula } | { ok: false, error: string }} FormulaResult
 */

/** Letters allowed as variables, in table order. */
export const LOGIC_VARS = Object.freeze(['p', 'q', 'r', 's']);

/**
 * Split a formula into tokens. Accepts ASCII (! & | -> <->) or symbols (¬ ∧ ∨ → ↔).
 * @param {string} src the formula text
 * @returns {{ ok: true, tokens: string[] } | { ok: false, error: string }} tokens, or the first bad character
 */
export function tokenizeFormula(src) {
	/** @type {string[]} */
	const tokens = [];
	const one = /** @type {Record<string, string>} */ ({ '!': '!', '¬': '!', '~': '!', '&': '&', '∧': '&', '|': '|', '∨': '|', '→': '->', '↔': '<->', '(': '(', ')': ')' });
	let i = 0;
	while (i < src.length) {
		const c = src[i];
		if (/\s/.test(c)) i++;
		else if (LOGIC_VARS.includes(c)) {
			tokens.push(c);
			i++;
		} else if (src.startsWith('<->', i)) {
			tokens.push('<->');
			i += 3;
		} else if (src.startsWith('->', i)) {
			tokens.push('->');
			i += 2;
		} else if (one[c]) {
			tokens.push(one[c]);
			i++;
		} else return { ok: false, error: `unexpected "${c}" at position ${i + 1} (use p q r s ! & | -> <-> and brackets)` };
	}
	return { ok: true, tokens };
}

/**
 * Parse a propositional formula. Precedence from highest: !, &, |, ->, <->.
 * -> groups to the right (p -> q -> r is p -> (q -> r)); & | <-> group to the left.
 * @param {string} src the formula text, e.g. "(p -> q) & p -> q"
 * @returns {FormulaResult} the tree, or an error message
 */
export function parseFormula(src) {
	const t = tokenizeFormula(src);
	if (!t.ok) return t;
	const toks = t.tokens;
	if (!toks.length) return { ok: false, error: 'type a formula, e.g. p -> q' };
	/** @typedef {{ ok: true, node: Formula, i: number } | { ok: false, error: string }} Step */
	/** @param {number} i @returns {string} */
	const where = (i) => (i < toks.length ? `"${toks[i]}"` : 'the end');
	/**
	 * Parse a left-grouping chain of OP over NEXT.
	 * @param {string} op @param {'and' | 'or' | 'iff'} k @param {(i: number) => Step} next
	 * @returns {(i: number) => Step}
	 */
	const chain = (op, k, next) => (i) => {
		let r = next(i);
		while (r.ok && toks[r.i] === op) {
			const left = r.node;
			const right = next(r.i + 1);
			if (!right.ok) return right;
			r = { ok: true, node: { k, a: left, b: right.node }, i: right.i };
		}
		return r;
	};
	/** @type {(i: number) => Step} */
	const atom = (i) => {
		const tok = toks[i];
		if (tok !== undefined && LOGIC_VARS.includes(tok)) return { ok: true, node: { k: 'var', name: tok }, i: i + 1 };
		if (tok === '(') {
			const inner = iff(i + 1);
			if (!inner.ok) return inner;
			if (toks[inner.i] !== ')') return { ok: false, error: `missing ")" before ${where(inner.i)}` };
			return { ok: true, node: inner.node, i: inner.i + 1 };
		}
		return { ok: false, error: `expected a variable or "(" but found ${where(i)}` };
	};
	/** @type {(i: number) => Step} */
	const not = (i) => {
		if (toks[i] !== '!') return atom(i);
		const r = not(i + 1);
		return r.ok ? { ok: true, node: { k: 'not', a: r.node }, i: r.i } : r;
	};
	const and = chain('&', 'and', not);
	const or = chain('|', 'or', and);
	/** @type {(i: number) => Step} */
	const imp = (i) => {
		const left = or(i);
		if (!left.ok || toks[left.i] !== '->') return left;
		const right = imp(left.i + 1);
		return right.ok ? { ok: true, node: { k: 'imp', a: left.node, b: right.node }, i: right.i } : right;
	};
	/** @type {(i: number) => Step} */
	const iff = (i) => chain('<->', 'iff', imp)(i);
	const r = iff(0);
	if (!r.ok) return r;
	if (r.i < toks.length) return { ok: false, error: `unexpected ${where(r.i)} after a complete formula` };
	return { ok: true, node: r.node };
}

/** Binding strength of each node kind, higher binds tighter. */
const PREC = Object.freeze({ iff: 1, imp: 2, or: 3, and: 4, not: 5, var: 6 });
const SYMBOL = Object.freeze({ and: '∧', or: '∨', imp: '→', iff: '↔' });

/**
 * Write a formula with logic symbols and only the brackets it needs.
 * @param {Formula} node the formula
 * @returns {string} e.g. "(p → q) ∧ p → q"
 */
export function formatFormula(node) {
	if (node.k === 'var') return node.name;
	if (node.k === 'not') {
		const inner = formatFormula(node.a);
		return '¬' + (PREC[node.a.k] < PREC.not ? `(${inner})` : inner);
	}
	const p = PREC[node.k];
	const rightAssoc = node.k === 'imp';
	const la = formatFormula(node.a);
	const rb = formatFormula(node.b);
	const left = PREC[node.a.k] < p || (rightAssoc && PREC[node.a.k] === p) ? `(${la})` : la;
	const right = PREC[node.b.k] < p || (!rightAssoc && PREC[node.b.k] === p) ? `(${rb})` : rb;
	return `${left} ${SYMBOL[node.k]} ${right}`;
}

/**
 * Evaluate a formula for one assignment of truth values.
 * @param {Formula} node the formula
 * @param {Readonly<Record<string, boolean>>} env each variable's value
 * @returns {boolean} the formula's value
 */
export function evalFormula(node, env) {
	switch (node.k) {
		case 'var': return Boolean(env[node.name]);
		case 'not': return !evalFormula(node.a, env);
		case 'and': return evalFormula(node.a, env) && evalFormula(node.b, env);
		case 'or': return evalFormula(node.a, env) || evalFormula(node.b, env);
		case 'imp': return !evalFormula(node.a, env) || evalFormula(node.b, env);
		default: return evalFormula(node.a, env) === evalFormula(node.b, env);
	}
}

/**
 * List the variables a formula uses, in p q r s order.
 * @param {Formula} node the formula
 * @returns {string[]} the variable names
 */
export function formulaVars(node) {
	/** @param {Formula} n @returns {string[]} */
	const walk = (n) => (n.k === 'var' ? [n.name] : n.k === 'not' ? walk(n.a) : [...walk(n.a), ...walk(n.b)]);
	const used = new Set(walk(node));
	return LOGIC_VARS.filter((v) => used.has(v));
}

/**
 * List the compound parts of a formula, innermost first, each once; the whole formula is last.
 * @param {Formula} node the formula
 * @returns {Formula[]} the non-variable subformulas (just [node] if it is a lone variable)
 */
export function subformulas(node) {
	/** @param {Formula} n @returns {Formula[]} */
	const walk = (n) => (n.k === 'var' ? [] : n.k === 'not' ? [...walk(n.a), n] : [...walk(n.a), ...walk(n.b), n]);
	const all = node.k === 'var' ? [node] : walk(node);
	const seen = new Set();
	return all.filter((f) => {
		const key = formatFormula(f);
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

/**
 * Build a full truth table.
 * @param {Formula} node the formula
 * @returns {{
 *   vars: string[], columns: string[],
 *   rows: { env: Record<string, boolean>, values: boolean[] }[],
 *   kind: 'tautology' | 'contradiction' | 'contingent'
 * }} vars in p q r s order; columns the subformulas' text, innermost first, the
 *   whole formula last; rows in standard order (all true first, the last
 *   variable alternating fastest), values matching columns
 */
export function truthTable(node) {
	const vars = formulaVars(node);
	const parts = subformulas(node);
	const n = vars.length;
	const rows = Array.from({ length: 2 ** n }, (_, i) => {
		/** @type {Record<string, boolean>} */
		const env = Object.fromEntries(vars.map((v, j) => [v, ((i >> (n - 1 - j)) & 1) === 0]));
		return { env, values: parts.map((f) => evalFormula(f, env)) };
	});
	const main = rows.map((r) => r.values[r.values.length - 1]);
	const kind = main.every(Boolean) ? 'tautology' : main.some(Boolean) ? 'contingent' : 'contradiction';
	return { vars, columns: parts.map(formatFormula), rows, kind };
}

// ───────────────────────── Venn diagrams ─────────────────────────

/**
 * List a Venn diagram's regions as membership keys: "" is outside every circle,
 * "A" inside only the first, "AB" inside the first and second, and so on.
 * @param {number} n 2 or 3 circles
 * @returns {string[]} keys, fewest circles first
 */
export function vennRegions(n) {
	return n === 3 ? ['', 'A', 'B', 'C', 'AB', 'AC', 'BC', 'ABC'] : ['', 'A', 'B', 'AB'];
}

/**
 * Choose the letters used in region codes: the labels' first letters when
 * they are all different, otherwise A, B, C.
 * @param {readonly string[]} labels the circle names
 * @param {number} n 2 or 3
 * @returns {string[]} one upper-case letter per circle
 */
export function regionLetters(labels, n) {
	const firsts = Array.from({ length: n }, (_, i) => (labels[i] ?? '').trim().charAt(0).toUpperCase());
	const ok = firsts.every((c) => /\p{L}|\d/u.test(c)) && new Set(firsts).size === n;
	return ok ? firsts : ['A', 'B', 'C'].slice(0, n);
}

/**
 * Turn a region code written with LETTERS (any order) into a region key.
 * @param {string} code e.g. "DM" for Dogs and Mammals; "" for outside
 * @param {readonly string[]} letters from regionLetters
 * @returns {string | null} the key (e.g. "AB"), or null if a letter is unknown
 */
export function codeToRegion(code, letters) {
	const chars = Array.from(code.toUpperCase().replace(/\s/g, ''));
	const idx = chars.map((c) => letters.indexOf(c));
	if (idx.some((i) => i < 0)) return null;
	return [...new Set(idx)].sort().map((i) => 'ABC'[i]).join('');
}

/**
 * Turn a region key into the code written with LETTERS.
 * @param {string} key e.g. "AB"
 * @param {readonly string[]} letters from regionLetters
 * @returns {string} e.g. "MD"
 */
export function regionToCode(key, letters) {
	return Array.from(key, (c) => letters['ABC'.indexOf(c)]).join('');
}

/**
 * The regions a set operation on the first two circles covers.
 * @param {string} op "union", "intersection", "difference" (A − B), "complement" (of A) or "none"
 * @param {number} n 2 or 3 circles
 * @returns {string[]} the region keys to shade
 */
export function opRegions(op, n) {
	/** @type {Record<string, (a: boolean, b: boolean) => boolean>} */
	const tests = {
		union: (a, b) => a || b,
		intersection: (a, b) => a && b,
		difference: (a, b) => a && !b,
		complement: (a) => !a
	};
	const test = tests[op];
	if (!test) return [];
	return vennRegions(n).filter((k) => test(k.includes('A'), k.includes('B')));
}

/**
 * Describe a region in words.
 * @param {string} key the region key
 * @param {readonly string[]} names the circle names
 * @param {number} n 2 or 3
 * @returns {string} e.g. "in Mammals and Dogs", "in Dogs only", "outside every circle"
 */
export function regionDescription(key, names, n) {
	const inside = Array.from(key, (c) => names['ABC'.indexOf(c)]);
	const outside = ['A', 'B', 'C'].slice(0, n).filter((c) => !key.includes(c)).map((c) => names['ABC'.indexOf(c)]);
	if (!inside.length) return 'outside every circle';
	if (!outside.length) return `in ${inside.join(' and ')}`;
	if (inside.length === 1) return `in ${inside[0]} only`;
	return `in ${inside.join(' and ')}, not ${outside.join(' or ')}`;
}
