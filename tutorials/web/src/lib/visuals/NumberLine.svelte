<!-- A number line with hops: adding and subtracting signed numbers, or multiplying as repeated hops. -->
<script>
	import Slider from './Slider.svelte';
	import { linear } from './scale.js';
	import { numberLineHops } from './mathviz.js';

	/** @typedef {'+' | '-' | '×'} Op */
	/** @type {{ a?: number, b?: number, op?: Op, range?: [number, number] }} */
	let { a = 3, b = -5, op = '+', range = [-10, 10] } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 190;
	const LINE_Y = 140;

	// Lesson props are fixed, so the controls start from them once.
	// svelte-ignore state_referenced_locally
	let va = $state(Math.round(a));
	// svelte-ignore state_referenced_locally
	let vb = $state(Math.round(b));
	// svelte-ignore state_referenced_locally
	let o = $state(/** @type {Op} */ (op === '−' ? '-' : op));

	let lo = $derived(Math.ceil(range[0]));
	let hi = $derived(Math.floor(range[1]));
	let sx = $derived(linear([lo, hi], [30, W - 30]));
	let every = $derived([1, 2, 5, 10, 20, 50, 100].find((k) => (hi - lo) / k <= 20) ?? 100);
	let ints = $derived(Array.from({ length: Math.min(hi - lo + 1, 401) }, (_, i) => lo + i));

	let plan = $derived(numberLineHops(va, vb, o));

	/** @param {number} v */
	const sgn = (v) => (v < 0 ? `−${-v}` : `+${v}`);
	/** @param {number} v */
	const num = (v) => String(v).replace('-', '−');
	/** @param {number} v */
	const paren = (v) => (v < 0 ? `(${num(v)})` : num(v));

	/** Each hop as an arc above the line, with an arrowhead and its size. */
	let arcs = $derived(
		plan.hops.map((h) => {
			const x0 = sx(h.from);
			const x1 = sx(h.to);
			const lift = Math.min(80, 18 + Math.abs(x1 - x0) * 0.35);
			const cxp = (x0 + x1) / 2;
			const cyp = LINE_Y - 2 * lift;
			// Arrowhead along the curve's direction at its end (from control point to end).
			const dx = x1 - cxp;
			const dy = LINE_Y - cyp;
			const len = Math.hypot(dx, dy) || 1;
			const ux = dx / len;
			const uy = dy / len;
			const tip = `M${x1} ${LINE_Y}L${(x1 - 10 * ux - 5 * uy).toFixed(1)} ${(LINE_Y - 10 * uy + 5 * ux).toFixed(1)}L${(x1 - 10 * ux + 5 * uy).toFixed(1)} ${(LINE_Y - 10 * uy - 5 * ux).toFixed(1)}Z`;
			return { d: `M${x0} ${LINE_Y}Q${cxp} ${cyp} ${x1} ${LINE_Y}`, tip, lx: cxp, ly: LINE_Y - lift - 6, size: h.to - h.from };
		})
	);

	let sentence = $derived.by(() => {
		if (o === '+') return `${num(va)} + ${paren(vb)} = ${num(plan.end)}`;
		if (o === '-') return `${num(va)} − ${paren(vb)} = ${num(va)} + ${paren(-vb)} = ${num(plan.end)}`;
		return `${num(va)} × ${paren(vb)} = ${num(plan.end)}`;
	});
	let hint = $derived(
		o === '+'
			? vb < 0 ? 'Adding a negative number hops left.' : 'Adding a positive number hops right.'
			: o === '-'
				? 'Subtracting is adding the opposite.'
				: `${Math.abs(vb)} hop${Math.abs(vb) === 1 ? '' : 's'} of ${num(vb < 0 ? -va : va)}, starting at 0.`
	);
	let offLine = $derived(plan.end < lo || plan.end > hi);
	/** @param {number} v */
	const edge = (v) => sx(Math.max(lo, Math.min(hi, v)));
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Number line: {sentence}">
		<defs>
			<clipPath id="{uid}-clip"><rect x="20" y="0" width={W - 40} height={H} /></clipPath>
		</defs>
		<line x1="16" x2={W - 16} y1={LINE_Y} y2={LINE_Y} stroke="var(--axis)" stroke-width="2" />
		<path d="M{W - 16} {LINE_Y}l-9 -5v10z" fill="var(--axis)" />
		<path d="M16 {LINE_Y}l9 -5v10z" fill="var(--axis)" />
		{#each ints as v (v)}
			{@const major = v % every === 0}
			<line x1={sx(v)} x2={sx(v)} y1={LINE_Y - (major ? 7 : 4)} y2={LINE_Y + (major ? 7 : 4)} stroke="var(--axis)" stroke-width={v === 0 ? 2 : 1} />
			{#if major}
				<text class={v === 0 ? 'svg-label' : 'svg-muted'} font-size="12" x={sx(v)} y={LINE_Y + 24} text-anchor="middle" fill={v === 0 ? 'var(--text)' : 'var(--muted)'}>{num(v)}</text>
			{/if}
		{/each}


		<circle cx={edge(plan.start)} cy={LINE_Y} r="7" fill="var(--c1)" stroke="var(--bg)" stroke-width="2" />
		<text class="svg-muted" font-size="11" x={edge(plan.start)} y={LINE_Y + 40} text-anchor="middle" fill="var(--c1)">start</text>
		<circle cx={edge(plan.end)} cy={LINE_Y} r="7" fill="var(--c4)" stroke="var(--bg)" stroke-width="2" />
		<text class="svg-label" font-size="13" font-weight="700" x={edge(plan.end)} y={LINE_Y + 40} text-anchor="middle" fill="var(--c4)">{offLine ? `${num(plan.end)} (off the line)` : num(plan.end)}</text>
		<g clip-path="url(#{uid}-clip)">
			{#each arcs as h, i (i)}
				<path d={h.d} fill="none" stroke="var(--c2)" stroke-width="2.5" />
				<path d={h.tip} fill="var(--c2)" />
				{#if arcs.length <= 8 || i === 0}
					<text class="svg-label" font-size="13" font-weight="600" x={h.lx} y={h.ly} text-anchor="middle" fill="var(--c2)">{sgn(h.size)}</text>
				{/if}
			{/each}
		</g>
	</svg>

	<div class="viz-controls">
		<Slider label="first" min={lo} max={hi} step={1} bind:value={va} />
		<select class="viz-select" bind:value={o} aria-label="Operation">
			<option value="+">+ add</option>
			<option value="-">− subtract</option>
			<option value="×">× multiply</option>
		</select>
		<Slider label="second" min={lo} max={hi} step={1} bind:value={vb} />
	</div>

	<div class="viz-readout">
		<span class="chip"><b>{sentence}</b></span>
		<span class="chip">{hint}</span>
		{#if o === '×' && Math.abs(vb) > 20}<span class="chip">first 20 hops drawn</span>{/if}
	</div>
</div>
