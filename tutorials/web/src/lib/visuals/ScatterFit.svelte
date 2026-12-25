<!-- Noisy points with a line you fit by hand: residuals (and their squares) drawn, then the least-squares line with r and r². -->
<script>
	import { formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { linear, ticks } from './scale.js';
	import { randomSequence, noisyLine, leastSquares, sse } from './mathviz.js';

	/** @type {{ slope?: number, intercept?: number, noise?: number, n?: number }} */
	let { slope = 1.5, intercept = 2, noise = 2, n = 20 } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 340;
	const left = 48;
	const right = W - 14;
	const top = 12;
	const bottom = H - 28;

	// A fixed first seed keeps the server-rendered and browser pictures the same.
	let seed = $state(1);
	let count = $derived(Math.max(2, Math.min(200, Math.round(n))));
	let data = $derived(noisyLine({ slope, intercept, noise, n: count }, randomSequence(seed, 3 * count)));
	let best = $derived(leastSquares(data));

	let yr = $derived.by(() => {
		const ys = data.map((p) => p[1]);
		const lo = Math.min(0, ...ys);
		const hi = Math.max(...ys);
		const pad = (hi - lo || 1) * 0.08;
		return /** @type {[number, number]} */ ([lo - pad, hi + pad]);
	});
	const xr = /** @type {[number, number]} */ ([0, 10]);
	let sx = $derived(linear(xr, [left, right]));
	let sy = $derived(linear(yr, [bottom, top]));
	let xTicks = $derived(ticks(0, 10, 10));
	let yTicks = $derived(ticks(yr[0], yr[1], 6));

	let mMax = $derived(Math.max(5, Math.ceil(Math.abs(slope) * 2 + 2)));
	let bMax = $derived(Math.max(10, Math.ceil(Math.abs(intercept) * 2 + 2 * noise + 4)));

	// Start flat through the middle of the data, so the learner has work to do.
	let m = $state(0);
	// svelte-ignore state_referenced_locally
	let b = $state(Math.round(intercept + slope * 5));
	let showBest = $state(false);
	let showSquares = $state(false);

	let guessSse = $derived(sse(data, m, b));
	let bestSse = $derived(sse(data, best.slope, best.intercept));

	/** @param {number} mm @param {number} bb */
	const lineD = (mm, bb) => `M${sx(0)} ${sy(bb).toFixed(1)}L${sx(10)} ${sy(mm * 10 + bb).toFixed(1)}`;

	let residuals = $derived(
		data.map(([px, py]) => {
			const x0 = sx(px);
			const ya = sy(py);
			const yb = sy(m * px + b);
			const side = Math.abs(yb - ya);
			return { x: x0, ya, yb, side, top: Math.min(ya, yb) };
		})
	);

	function newData() {
		seed = Math.floor(Math.random() * 2 ** 31);
		showBest = false;
	}
	/** @param {number} v */
	const fmt = (v) => formatNumber(v, 3);
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Scatter plot of {count} points with a guessed line y = {fmt(m)}x + {fmt(b)}">
		<defs>
			<clipPath id="{uid}-clip"><rect x={left} y={top} width={right - left} height={bottom - top} /></clipPath>
		</defs>
		{#each xTicks as v (v)}
			<line x1={sx(v)} x2={sx(v)} y1={top} y2={bottom} stroke="var(--grid)" />
			<text class="svg-muted" font-size="12" x={sx(v)} y={bottom + 16} text-anchor="middle" fill="var(--muted)">{fmt(v)}</text>
		{/each}
		{#each yTicks as v (v)}
			<line x1={left} x2={right} y1={sy(v)} y2={sy(v)} stroke="var(--grid)" />
			<text class="svg-muted" font-size="12" x={left - 6} y={sy(v) + 4} text-anchor="end" fill="var(--muted)">{fmt(v)}</text>
		{/each}
		<rect x={left} y={top} width={right - left} height={bottom - top} fill="none" stroke="var(--grid)" />
		{#if yr[0] <= 0 && yr[1] >= 0}
			<line x1={left} x2={right} y1={sy(0)} y2={sy(0)} stroke="var(--axis)" />
		{/if}

		<g clip-path="url(#{uid}-clip)">
			{#if showSquares}
				{#each residuals as r, i (i)}
					<rect x={r.x} y={r.top} width={r.side} height={r.side} fill="var(--bad)" fill-opacity="0.12" stroke="var(--bad)" stroke-opacity="0.4" />
				{/each}
			{/if}
			{#each residuals as r, i (i)}
				<line x1={r.x} x2={r.x} y1={r.ya} y2={r.yb} stroke="var(--bad)" stroke-width="1.5" />
			{/each}
			{#if showBest}
				<path d={lineD(best.slope, best.intercept)} stroke="var(--ok)" stroke-width="2.5" stroke-dasharray="8 5" />
			{/if}
			<path d={lineD(m, b)} stroke="var(--c1)" stroke-width="2.5" />
			{#each data as [px, py], i (i)}
				<circle cx={sx(px)} cy={sy(py)} r="4.5" fill="var(--text)" stroke="var(--bg)" stroke-width="1.5" />
			{/each}
		</g>
	</svg>

	<div class="viz-controls">
		<Slider label="your slope" min={-mMax} max={mMax} step={0.05} bind:value={m} />
		<Slider label="your intercept" min={-bMax} max={bMax} step={0.1} bind:value={b} />
		<button class="viz-btn" type="button" onclick={() => (showSquares = !showSquares)}>{showSquares ? 'Hide squares' : 'Show squares'}</button>
		<button class="viz-btn" type="button" onclick={() => (showBest = !showBest)}>{showBest ? 'Hide best fit' : 'Show best fit'}</button>
		<button class="viz-btn" type="button" onclick={newData}>New data</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b style:color="var(--c1)">your line</b> y = {fmt(m)}x + {fmt(b)}</span>
		<span class="chip"><b style:color="var(--bad)">sum of squares</b> {fmt(guessSse)}</span>
		{#if showBest}
			<span class="chip"><b style:color="var(--ok)">best line</b> y = {fmt(best.slope)}x + {fmt(best.intercept)}</span>
			<span class="chip"><b>best sum of squares</b> {fmt(bestSse)}</span>
			<span class="chip"><b>r</b> {fmt(best.r)}</span>
			<span class="chip"><b>r²</b> {fmt(best.r2)}</span>
		{/if}
	</div>
</div>
