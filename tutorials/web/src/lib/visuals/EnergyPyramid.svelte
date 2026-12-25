<!-- Energy pyramid: energy reaching each trophic level for a chosen transfer efficiency (the ~10% rule). -->
<script>
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { clamp } from './scale.js';
	import { pyramidLevels } from './chemviz.js';

	/** @type {{ producer?: number, efficiency?: number }} */
	let { producer = 10000, efficiency = 10 } = $props();

	// svelte-ignore state_referenced_locally
	let base = $state(clamp(producer, 1000, 100000));
	// svelte-ignore state_referenced_locally
	let eff = $state(clamp(efficiency, 1, 30));

	let levels = $derived(pyramidLevels(base, eff));
	let top = $derived(levels[levels.length - 1]);

	const CX = 300;
	const MAXW = 300;
	const SLOT = 62;
	const BAR = 50;
	const FLOOR = 336;
	const COLORS = ['var(--ok)', 'var(--c2)', 'var(--c5)', 'var(--c4)', 'var(--c6)'];
	// Width ∝ √energy, so a level with 1/1000 of the energy is still a visible bar.
	/** @param {number} e */
	const width = (e) => Math.max(4, MAXW * Math.sqrt(e / base));
	/** @param {number} i level index from the bottom */
	const barY = (i) => FLOOR - (i + 1) * SLOT + (SLOT - BAR);
	/** @param {number} e */
	const kj = (e) => `${formatNumber(e, 3)} kJ`;
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 600 360" role="img" aria-label="Energy pyramid: {levels.map((l) => `${l.name} ${kj(l.energy)}`).join(', ')}">
		{#each levels as l, i (l.level)}
			{@const w = width(l.energy)}
			{@const y = barY(i)}
			<rect x={CX - w / 2} {y} width={w} height={BAR} rx="4" fill={COLORS[i]} fill-opacity="0.72" />
			<text x="16" y={y + 21} class="svg-label" font-weight="600">{l.name}</text>
			<text x="16" y={y + 38} class="svg-muted">e.g. {l.example}</text>
			<text x="462" y={y + 21} class="svg-label" font-weight="700">{kj(l.energy)}</text>
			<text x="462" y={y + 38} class="svg-muted">{formatNumber(l.percent, 3)}% of producers</text>
			{#if i < levels.length - 1}
				{@const lost = l.energy - levels[i + 1].energy}
				<text x={CX + w / 2 + 8} y={y + 4} class="svg-muted" style="fill: var(--bad)">−{kj(lost)}</text>
			{/if}
		{/each}
		<text x={CX} y="352" text-anchor="middle" class="svg-muted">red: lost between levels as heat (respiration), waste and parts never eaten</text>
	</svg>
	<div class="viz-controls">
		<Slider label="Producers capture" min={1000} max={100000} step={1000} bind:value={base} unit="kJ" digits={0} />
		<Slider label="Efficiency per level" min={1} max={30} step={1} bind:value={eff} unit="%" digits={0} />
	</div>
	<div class="viz-readout">
		<span class="chip"><b>Levels</b> {levels.length}</span>
		<span class="chip"><b>Top level</b> {top.name}: {kj(top.energy)}</span>
		<span class="chip"><b>Rule</b> energy = producers × {formatNumber(eff / 100, 3)}<sup>level</sup></span>
		<span class="chip"><b>Bar width</b> ∝ √energy, so small levels stay visible</span>
	</div>
	<p class="note">The ~10% rule: on average only about a tenth of the energy at one level ends up in the next. Most is used for respiration and leaves as heat; the rest is waste or never eaten. That is why food chains rarely pass four or five levels. A fifth level appears here once at least 0.05% of the producers' energy reaches it.</p>
</div>

<style>
	.note {
		margin: 0;
		font-size: 0.9em;
		color: var(--muted);
	}
</style>
