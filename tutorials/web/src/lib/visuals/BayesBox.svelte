<!-- 1,000 people split by a medical test: who has the condition, who tests positive, and so how likely a positive result is to be true. -->
<script>
	import { formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { bayesCounts } from './mathviz.js';

	/** @type {{ prevalence?: number, sensitivity?: number, falsePositive?: number }} */
	let { prevalence = 0.01, sensitivity = 0.9, falsePositive = 0.09 } = $props();

	const W = 600;
	const H = 350;
	const COLS = 40;
	const ROWS = 25;
	const CELL = 13;
	const X0 = (W - COLS * CELL) / 2;
	const Y0 = 12;
	const TOTAL = COLS * ROWS;

	// Lesson props are fixed, so the sliders start from them once.
	// svelte-ignore state_referenced_locally
	let prev = $state(prevalence);
	// svelte-ignore state_referenced_locally
	let sens = $state(sensitivity);
	// svelte-ignore state_referenced_locally
	let fpr = $state(falsePositive);
	let positivesOnly = $state(false);

	let k = $derived(bayesCounts(TOTAL, prev, sens, fpr));

	const GROUPS = [
		{ id: 'tp', label: 'has it, tests +', color: 'var(--bad)', positive: true },
		{ id: 'fn', label: 'has it, tests −', color: 'var(--warn)', positive: false },
		{ id: 'fp', label: 'healthy, tests +', color: 'var(--c4)', positive: true },
		{ id: 'tn', label: 'healthy, tests −', color: 'var(--grid)', positive: false }
	];
	let sizes = $derived([k.tp, k.fn, k.fp, k.tn]);

	/** Group index for each of the 1,000 people, filled row by row. */
	let people = $derived.by(() => {
		const ends = sizes.map((_, i) => sizes.slice(0, i + 1).reduce((s, v) => s + v, 0));
		return Array.from({ length: TOTAL }, (_, p) => ends.findIndex((e) => p < e));
	});

	/** @param {number} v */
	const pct = (v) => `${formatNumber(v * 100, 3)}%`;
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="{TOTAL} people: {k.tp} have the condition and test positive, {k.fp} are healthy but test positive">
		{#each people as g, p (p)}
			<circle
				cx={X0 + (p % COLS) * CELL + CELL / 2}
				cy={Y0 + Math.floor(p / COLS) * CELL + CELL / 2}
				r={CELL * 0.38}
				fill={GROUPS[g].color}
				opacity={positivesOnly && !GROUPS[g].positive ? 0.15 : 1}
			/>
		{/each}
	</svg>

	<div class="viz-controls">
		<Slider label="have the condition" min={0} max={0.5} step={0.001} bind:value={prev} format={pct} />
		<Slider label="test catches it (sensitivity)" min={0} max={1} step={0.01} bind:value={sens} format={pct} />
		<Slider label="false alarms in healthy people" min={0} max={0.5} step={0.005} bind:value={fpr} format={pct} />
		<button class="viz-btn" type="button" onclick={() => (positivesOnly = !positivesOnly)}>{positivesOnly ? 'Show everyone' : 'Show only positives'}</button>
	</div>

	<div class="viz-readout">
		{#each GROUPS as g, i (g.id)}
			<span class="chip"><span class="bb-dot" style:background={g.color}></span><b>{g.label}</b> {sizes[i]}</span>
		{/each}
	</div>
	<div class="viz-readout">
		<span class="chip bb-answer">
			<b>P(has it | tests +)</b>
			{k.tp} ÷ ({k.tp} + {k.fp}) = {Number.isFinite(k.posterior) ? pct(k.posterior) : '—'}
		</span>
		<span class="chip"><b>exact</b> {Number.isFinite(k.exact) ? pct(k.exact) : '—'}</span>
	</div>
</div>

<style>
	.bb-dot {
		display: inline-block;
		width: 0.7em;
		height: 0.7em;
		border-radius: 50%;
		margin-right: 0.35em;
		vertical-align: -0.05em;
		border: 1px solid var(--axis);
	}
	.bb-answer {
		font-size: 1.1rem;
	}
</style>
