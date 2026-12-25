<!-- A logic gate (or half / full adder) with clickable inputs, lit wires and output, and its truth table. -->
<script>
	import { GATE_NAMES, gateInputNames, gateOutputNames, evalGate, binaryRows, fullAdder, gateBit } from './csviz.js';

	/** @type {{ gate?: string }} */
	let { gate = 'AND' } = $props();

	let g = $derived(GATE_NAMES.includes(gate) ? gate : 'AND');
	let ins = $state([0, 0, 0]);

	let inNames = $derived(gateInputNames(g));
	let outNames = $derived(gateOutputNames(g));
	let arity = $derived(inNames.length);
	let cur = $derived(ins.slice(0, arity));
	let outs = $derived(evalGate(g, cur));
	let rows = $derived(binaryRows(arity));
	let curRow = $derived(rows.findIndex((r) => r.every((b, i) => b === cur[i])));

	/** Body outlines in local units: inputs enter at x = 0, the output leaves at outX. */
	const BODY = {
		AND: 'M0,-20 H30 A20,20 0 0 1 30,20 H0 Z',
		OR: 'M0,-20 Q28,-20 50,0 Q28,20 0,20 Q12,0 0,-20 Z',
		XOR: 'M8,-20 Q36,-20 58,0 Q36,20 8,20 Q20,0 8,-20 Z',
		NOT: 'M0,-18 L40,0 L0,18 Z'
	};
	/** @param {string} t */
	const base = (t) => (t === 'NAND' ? 'AND' : t === 'NOR' ? 'OR' : t);
	/** @param {string} t */
	const outX = (t) => ({ AND: 50, OR: 50, XOR: 58, NOT: 50, NAND: 60, NOR: 60 })[t] ?? 50;
	/** @param {string} t */
	const bubbleX = (t) => (t === 'NOT' ? 45 : t === 'NAND' || t === 'NOR' ? 55 : null);
	/** @param {string} t */
	const inEnd = (t) => (t === 'XOR' ? 14 : 6);

	/** Orthogonal wire from (x1, y1) to (x2, y2), turning at x = xm. */
	/** @param {number} x1 @param {number} y1 @param {number} xm @param {number} x2 @param {number} y2 */
	const wire = (x1, y1, xm, x2, y2) => `M${x1},${y1} H${xm} V${y2} H${x2}`;

	/** @typedef {{ type: string, x: number, y: number, s: number }} G */
	/** @typedef {{ d: string, v: number }} Wire */
	/** @typedef {{ name: string, y: number }} Pin */
	/** @typedef {{ name: string, x: number, y: number, v: number }} Lamp */

	let layout = $derived.by(() => {
		const [a = 0, b = 0, c = 0] = cur;
		const IX = 96; // right edge of the input switches
		if (g === 'HALF_ADDER') {
			const s = 1.2;
			/** @type {G[]} */
			const gates = [{ type: 'XOR', x: 300, y: 120, s }, { type: 'AND', x: 300, y: 240, s }];
			const xe = 300 + 14 * s;
			const ae = 300 + 6 * s;
			return {
				pins: [{ name: 'A', y: 100 }, { name: 'B', y: 200 }],
				gates,
				wires: [
					{ d: wire(IX, 100, 200, xe, 108), v: a }, { d: wire(IX, 100, 200, ae, 228), v: a },
					{ d: wire(IX, 200, 230, xe, 132), v: b }, { d: wire(IX, 200, 230, ae, 252), v: b },
					{ d: `M${300 + 58 * s},120 H514`, v: a ^ b }, { d: `M${300 + 50 * s},240 H514`, v: a & b }
				],
				dots: [{ x: 200, y: 108, v: a }, { x: 230, y: 200, v: b }],
				lamps: [{ name: 'S (sum)', x: 530, y: 120, v: a ^ b }, { name: 'C (carry)', x: 530, y: 240, v: a & b }]
			};
		}
		if (g === 'FULL_ADDER') {
			const f = fullAdder(a, b, c);
			return {
				pins: [{ name: 'A', y: 60 }, { name: 'B', y: 110 }, { name: 'Cin', y: 170 }],
				gates: [
					{ type: 'XOR', x: 170, y: 85, s: 1 }, { type: 'XOR', x: 340, y: 110, s: 1 },
					{ type: 'AND', x: 340, y: 190, s: 1 }, { type: 'AND', x: 340, y: 265, s: 1 },
					{ type: 'OR', x: 430, y: 225, s: 1 }
				],
				wires: [
					{ d: wire(IX, 60, 130, 184, 75), v: a }, { d: wire(IX, 60, 130, 346, 255), v: a },
					{ d: wire(IX, 110, 145, 184, 95), v: b }, { d: wire(IX, 110, 145, 346, 275), v: b },
					{ d: wire(228, 85, 270, 354, 100), v: f.x1 }, { d: wire(228, 85, 270, 346, 180), v: f.x1 },
					{ d: wire(IX, 170, 300, 354, 120), v: c }, { d: wire(IX, 170, 300, 346, 200), v: c },
					{ d: wire(390, 190, 410, 436, 215), v: f.c2 }, { d: wire(390, 265, 410, 436, 235), v: f.c1 },
					{ d: 'M398,110 H514', v: f.s }, { d: 'M480,225 H514', v: f.cout }
				],
				dots: [{ x: 130, y: 75, v: a }, { x: 145, y: 110, v: b }, { x: 270, y: 100, v: f.x1 }, { x: 300, y: 170, v: c }],
				lamps: [{ name: 'S (sum)', x: 530, y: 110, v: f.s }, { name: 'Cout (carry)', x: 530, y: 225, v: f.cout }]
			};
		}
		const s = 1.6;
		const gx = 250;
		const end = gx + inEnd(g) * s;
		const q = g === 'NOT' ? 1 - a : gateBit(g, a, b);
		/** @type {Wire[]} */
		const wires = g === 'NOT'
			? [{ d: `M${IX},160 H${end}`, v: a }]
			: [{ d: wire(IX, 110, 180, end, 144), v: a }, { d: wire(IX, 210, 180, end, 176), v: b }];
		return {
			pins: g === 'NOT' ? [{ name: 'A', y: 160 }] : [{ name: 'A', y: 110 }, { name: 'B', y: 210 }],
			gates: [{ type: g, x: gx, y: 160, s }],
			wires: [...wires, { d: `M${gx + outX(g) * s},160 H514`, v: q }],
			dots: [],
			lamps: [{ name: 'Q', x: 530, y: 160, v: q }]
		};
	});

	/** @param {number} i */
	const flip = (i) => (ins = ins.map((v, j) => (j === i ? 1 - v : v)));
	/** @param {number[]} r */
	const setRow = (r) => (ins = [...r, 0, 0, 0].slice(0, 3));
	/** @param {() => void} fn @returns {(e: KeyboardEvent) => void} */
	const keys = (fn) => (e) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			fn();
		}
	};
</script>

<div class="viz-body">
	<div class="viz-controls">
		<select class="viz-select" bind:value={g} aria-label="Gate">
			{#each GATE_NAMES as name (name)}<option value={name}>{name.replace('_', ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}</option>{/each}
		</select>
		<span class="svg-muted">Click an input to flip it.</span>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 320" role="img" aria-label="{g} with inputs {cur.join(', ')} gives {outs.join(', ')}">
		{#each layout.wires as w, i (i)}
			<path class="wire" class:lit={w.v === 1} d={w.d} />
		{/each}
		{#each layout.dots as d, i (i)}
			<circle class="dot" class:lit={d.v === 1} cx={d.x} cy={d.y} r="4" />
		{/each}
		{#each layout.gates as gt, i (i)}
			{@const bx = bubbleX(gt.type)}
			<g transform="translate({gt.x},{gt.y}) scale({gt.s})">
				<path class="gate" d={BODY[/** @type {keyof typeof BODY} */ (base(gt.type))]} vector-effect="non-scaling-stroke" />
				{#if gt.type === 'XOR'}<path class="gate-line" d="M0,-20 Q12,0 0,20" vector-effect="non-scaling-stroke" />{/if}
				{#if bx !== null}<circle class="gate" cx={bx} cy="0" r="5" vector-effect="non-scaling-stroke" />{/if}
			</g>
			<text class="svg-muted" x={gt.x + 25 * gt.s} y={gt.y + 22 * gt.s + 14} font-size="12" text-anchor="middle">{gt.type}</text>
		{/each}
		{#each layout.pins as pin, i (pin.name)}
			<g
				class="pin"
				class:lit={cur[i] === 1}
				role="button"
				tabindex="0"
				aria-label="input {pin.name} is {cur[i]}. Click to flip"
				onclick={() => flip(i)}
				onkeydown={keys(() => flip(i))}
			>
				<rect x="22" y={pin.y - 17} width="74" height="34" rx="8" />
				<text x="59" y={pin.y} text-anchor="middle" dominant-baseline="central" font-size="16">{pin.name} = {cur[i]}</text>
			</g>
		{/each}
		{#each layout.lamps as lamp (lamp.name)}
			<circle class="lamp" class:lit={lamp.v === 1} cx={lamp.x} cy={lamp.y} r="16" />
			<text class="lamp-v" class:lit={lamp.v === 1} x={lamp.x} y={lamp.y} text-anchor="middle" dominant-baseline="central" font-size="16">{lamp.v}</text>
			<text class="svg-label" x={lamp.x + 18} y={lamp.y - 24} text-anchor="end" font-size="13">{lamp.name}</text>
		{/each}
	</svg>

	<table class="viz-table">
		<thead>
			<tr>
				{#each inNames as name (name)}<th>{name}</th>{/each}
				{#each outNames as name (name)}<th class="out">{name}</th>{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as r, i (i)}
				{@const o = evalGate(g, r)}
				<tr class:current={i === curRow} onclick={() => setRow(r)}>
					{#each r as b, j (j)}<td>{b}</td>{/each}
					{#each o as b, j (j)}<td class="out" class:one={b === 1}>{b}</td>{/each}
				</tr>
			{/each}
		</tbody>
	</table>
	{#if g === 'HALF_ADDER' || g === 'FULL_ADDER'}
		<div class="viz-readout">
			<span class="chip"><b>In binary</b> {cur.join(' + ')} = {outs[1]}{outs[0]} (that is {cur.reduce((x, y) => x + y, 0)})</span>
		</div>
	{/if}
</div>

<style>
	.wire {
		fill: none;
		stroke: var(--muted);
		stroke-width: 3;
		opacity: 0.6;
	}
	.wire.lit {
		stroke: var(--ok);
		opacity: 1;
	}
	.dot {
		fill: var(--muted);
	}
	.dot.lit {
		fill: var(--ok);
	}
	.gate {
		fill: var(--panel);
		stroke: var(--text);
		stroke-width: 2;
	}
	.gate-line {
		fill: none;
		stroke: var(--text);
		stroke-width: 2;
	}
	.pin {
		cursor: pointer;
	}
	.pin rect {
		fill: var(--panel);
		stroke: var(--axis);
		stroke-width: 1.5;
	}
	.pin text {
		fill: var(--text);
		font-weight: 600;
	}
	.pin.lit rect {
		fill: var(--ok);
		stroke: var(--ok);
	}
	.pin.lit text {
		fill: var(--bg);
	}
	.pin:focus {
		outline: none;
	}
	.pin:focus-visible rect {
		stroke: var(--warn);
		stroke-width: 3;
	}
	.lamp {
		fill: var(--panel);
		stroke: var(--axis);
		stroke-width: 2;
	}
	.lamp.lit {
		fill: var(--ok);
		stroke: var(--ok);
	}
	.lamp-v {
		fill: var(--text);
		font-weight: 700;
	}
	.lamp-v.lit {
		fill: var(--bg);
	}
	tr {
		cursor: pointer;
	}
	tr.current td {
		background: color-mix(in srgb, var(--accent) 22%, transparent);
		font-weight: 700;
	}
	td.one {
		color: var(--ok);
		font-weight: 700;
	}
	th.out {
		color: var(--accent);
	}
</style>
