<!-- Repeated samples from a normal population with known mean, each drawn as its t confidence interval, with a running count of how many catch the true mean. -->
<script>
	import { formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { linear, ticks } from './scale.js';
	import { drawIntervals, tQuantile } from './statviz.js';

	/** @type {{ confidence?: number, n?: number }} */
	let { confidence = 0.95, n = 20 } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 340;
	const left = 16;
	const right = W - 16;
	const top = 26;
	const bottom = H - 30;
	const MU = 50;
	const SIGMA = 10;
	const SHOWN = 100;
	const LEVELS = [0.8, 0.9, 0.95, 0.99];

	// Lesson props are fixed, so the controls start from them once.
	// svelte-ignore state_referenced_locally
	let conf = $state(LEVELS.includes(confidence) ? confidence : 0.95);
	// svelte-ignore state_referenced_locally
	let size = $state(Math.max(2, Math.min(100, Math.round(n))));

	/** @typedef {{ mean: number, lo: number, hi: number, hit: boolean }} Interval */
	/** Results kept per confidence level and sample size, so switching back keeps them. */
	let store = $state(/** @type {Record<string, { hits: number, total: number, recent: Interval[] }>} */ ({}));
	let key = $derived(`${conf}:${size}`);
	let run = $derived(store[key] ?? { hits: 0, total: 0, recent: [] });

	let tStar = $derived(tQuantile(1 - (1 - conf) / 2, size - 1));
	let se = $derived(SIGMA / Math.sqrt(size));
	let half = $derived((3 + 1.6 * tStar) * se);
	let domain = $derived(/** @type {[number, number]} */ ([MU - half, MU + half]));
	let sx = $derived(linear(domain, [left, right]));
	let xTicks = $derived(ticks(domain[0], domain[1], 8));

	/** @param {number} k how many new intervals */
	function draw(k) {
		const spec = { mu: MU, sigma: SIGMA, n: size, confidence: conf };
		const fresh = drawIntervals(spec, k, Array.from({ length: 2 * size * k }, () => Math.random()));
		const hits = fresh.filter((iv) => iv.hit).length;
		store = {
			...store,
			[key]: { hits: run.hits + hits, total: run.total + k, recent: [...[...fresh].reverse(), ...run.recent].slice(0, SHOWN) }
		};
	}
	function reset() {
		store = { ...store, [key]: { hits: 0, total: 0, recent: [] } };
	}

	let slots = $derived(run.recent.length <= 20 ? 20 : SHOWN);
	let rowH = $derived((bottom - top) / slots);
	let coverage = $derived(run.total ? run.hits / run.total : NaN);
	let latest = $derived(run.recent[0]);

	/** @param {number} v */
	const fmt = (v) => formatNumber(v, 4);
	/** @param {number} v */
	const pct = (v) => (Number.isFinite(v) ? `${formatNumber(v * 100, 3)}%` : '—');
</script>

<div class="viz-body">
	<svg
		class="viz-svg"
		viewBox="0 0 {W} {H}"
		role="img"
		aria-label="{run.total} confidence intervals at {pct(conf)} with samples of {size}; {run.hits} contain the true mean"
	>
		<defs>
			<clipPath id="{uid}-clip"><rect x={left} y={top - 2} width={right - left} height={bottom - top + 4} /></clipPath>
		</defs>
		{#each xTicks as v (v)}
			<line x1={sx(v)} x2={sx(v)} y1={top} y2={bottom} stroke="var(--grid)" />
			<text class="svg-muted" font-size="12" x={sx(v)} y={bottom + 16} text-anchor="middle" fill="var(--muted)">{fmt(v)}</text>
		{/each}
		<line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--axis)" />

		<g clip-path="url(#{uid}-clip)">
			{#each run.recent as iv, i (run.total - i)}
				{@const yy = top + (i + 0.5) * rowH}
				{@const col = iv.hit ? 'var(--c1)' : 'var(--bad)'}
				<line
					x1={sx(iv.lo)}
					x2={sx(iv.hi)}
					y1={yy}
					y2={yy}
					stroke={col}
					stroke-width={Math.max(1.2, Math.min(4, rowH * 0.55))}
					stroke-linecap="round"
					opacity={i === 0 ? 1 : 0.85}
				/>
				{#if rowH > 4}
					<circle cx={sx(iv.mean)} cy={yy} r={Math.min(3.5, rowH * 0.35)} fill="var(--text)" />
				{/if}
			{/each}
		</g>

		<line x1={sx(MU)} x2={sx(MU)} y1={top - 6} y2={bottom} stroke="var(--text)" stroke-width="2" stroke-dasharray="6 4" />
		<text class="svg-label" font-size="12" x={sx(MU)} y={top - 10} text-anchor="middle" fill="var(--text)">true mean μ = {MU}</text>
		{#if !run.total}
			<text class="svg-label" font-size="15" x={(left + right) / 2} y={(top + bottom) / 2} text-anchor="middle" fill="var(--muted)">Press Draw to take samples</text>
		{/if}
	</svg>

	<div class="viz-controls">
		<select class="viz-select" bind:value={conf} aria-label="Confidence level">
			{#each LEVELS as l (l)}
				<option value={l}>{pct(l)} confidence</option>
			{/each}
		</select>
		<Slider label="sample size n" min={2} max={100} step={1} bind:value={size} />
		<button class="viz-btn" type="button" onclick={() => draw(1)}>Draw 1</button>
		<button class="viz-btn" type="button" onclick={() => draw(20)}>Draw 20</button>
		<button class="viz-btn" type="button" onclick={() => draw(100)}>Draw 100</button>
		<button class="viz-btn" type="button" onclick={reset} disabled={!run.total}>↺ Reset</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>intervals</b> {run.total}</span>
		<span class="chip"><b style:color="var(--c1)">caught μ</b> {run.hits}</span>
		<span class="chip"><b style:color="var(--bad)">missed μ</b> {run.total - run.hits}</span>
		<span class="chip"><b>coverage</b> {pct(coverage)} <span style:color="var(--muted)">(promised {pct(conf)})</span></span>
		<span class="chip"><b>t* ({size - 1} df)</b> {formatNumber(tStar, 4)}</span>
		{#if latest}
			<span class="chip"><b>latest</b> {fmt(latest.mean)} ± {fmt((latest.hi - latest.lo) / 2)}</span>
		{/if}
	</div>
	<p class="ci-note">
		Population: normal, μ = {MU}, σ = {SIGMA}. Each sample of n gives x̄ ± t*·s/√n (dot = x̄). Newest at the top; the last {SHOWN} are shown.
	</p>
</div>

<style>
	.ci-note {
		color: var(--muted);
		font-size: 0.85rem;
		margin: 0;
	}
</style>
