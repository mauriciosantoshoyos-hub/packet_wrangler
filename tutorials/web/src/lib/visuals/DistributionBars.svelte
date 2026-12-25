<!-- Probability bars of a binomial, Poisson or geometric distribution with its mean and standard deviation marked; pick a bar for P(X = k) and P(X ≤ k). -->
<script>
	import { formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { linear, ticks, clamp } from './scale.js';
	import { distribution, probAt } from './statviz.js';
	import { toViewBox } from './mathviz.js';

	/** @typedef {import('./statviz.js').DistName} DistName */
	/** @type {{ dist?: DistName, n?: number, p?: number, lambda?: number }} */
	let { dist = 'binomial', n = 10, p = 0.5, lambda = 3 } = $props();

	const W = 600;
	const H = 320;
	const left = 52;
	const right = W - 14;
	const top = 30;
	const bottom = H - 30;

	// Lesson props are fixed, so the controls start from them once.
	// svelte-ignore state_referenced_locally
	let kind = $state(/** @type {DistName} */ (['binomial', 'poisson', 'geometric'].includes(dist) ? dist : 'binomial'));
	// svelte-ignore state_referenced_locally
	let trials = $state(clamp(Math.round(n), 1, 100));
	// svelte-ignore state_referenced_locally
	let prob = $state(clamp(p, 0.02, 1));
	// svelte-ignore state_referenced_locally
	let rate = $state(clamp(lambda, 0.1, 30));

	let d = $derived(distribution(kind, { n: trials, p: kind === 'binomial' ? Math.min(prob, 0.99) : prob, lambda: rate }));
	let k0 = $derived(d.bars[0].k);
	let kLast = $derived(d.bars[d.bars.length - 1].k);

	/** The chosen k; starts near the mean and stays inside the bars. */
	// svelte-ignore state_referenced_locally
	let picked = $state(Math.round(distribution(kind, { n: trials, p: prob, lambda: rate }).mean));
	let k = $derived(clamp(Math.round(picked), k0, kLast));
	let pr = $derived(probAt(d.bars, k));

	let bw = $derived((right - left) / d.bars.length);
	/** Map a value on the k scale to SVG x (bar centres sit on whole k). */
	let xv = $derived((/** @type {number} */ v) => left + (v - k0 + 0.5) * bw);
	let yMax = $derived(Math.max(...d.bars.map((b) => b.p)) * 1.12 || 1);
	let sy = $derived(linear([0, yMax], [bottom, top]));
	let yTicks = $derived(ticks(0, yMax, 5));
	let kTicks = $derived(d.bars.length <= 26 ? d.bars.map((b) => b.k) : ticks(k0, kLast, 12).filter((v) => Number.isInteger(v)));

	let sdMarks = $derived(
		[
			{ v: d.mean - d.sd, label: '−1 sd' },
			{ v: d.mean + d.sd, label: '+1 sd' }
		].filter((m) => d.sd > 0 && m.v >= k0 - 0.5 && m.v <= kLast + 0.5)
	);

	/** @type {SVGSVGElement | undefined} */
	let svg = $state();
	/** @param {MouseEvent} e */
	function pick(e) {
		if (!svg) return;
		const [px] = toViewBox(e.clientX, e.clientY, svg.getBoundingClientRect(), W, H);
		picked = clamp(Math.floor((px - left) / bw) + k0, k0, kLast);
	}
	/** @param {KeyboardEvent} e */
	function key(e) {
		const step = e.shiftKey ? 5 : 1;
		if (e.key === 'ArrowRight' || e.key === 'ArrowUp') picked = clamp(k + step, k0, kLast);
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') picked = clamp(k - step, k0, kLast);
		else if (e.key === 'Home') picked = k0;
		else if (e.key === 'End') picked = kLast;
		else return;
		e.preventDefault();
	}

	let what = $derived(
		kind === 'binomial'
			? `X = number of successes in ${trials} trials, each with chance ${formatNumber(Math.min(prob, 0.99), 3)}`
			: kind === 'poisson'
				? `X = number of events in an interval when the mean count is λ = ${formatNumber(rate, 3)}`
				: `X = number of trials up to and including the first success, chance ${formatNumber(prob, 3)} each (k ≥ 1)`
	);
	/** @param {number} v */
	const fmt = (v) => formatNumber(v, 4);
</script>

<div class="viz-body">
	<svg
		bind:this={svg}
		class="viz-svg"
		viewBox="0 0 {W} {H}"
		role="img"
		aria-label="{kind} distribution bars; mean {fmt(d.mean)}, standard deviation {fmt(d.sd)}; P(X = {k}) = {fmt(pr.exact)}"
	>
		{#each yTicks as v (v)}
			<line x1={left} x2={right} y1={sy(v)} y2={sy(v)} stroke="var(--grid)" />
			<text class="svg-muted" font-size="12" x={left - 6} y={sy(v) + 4} text-anchor="end" fill="var(--muted)">{fmt(v)}</text>
		{/each}
		<line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--axis)" />

		{#each d.bars as b (b.k)}
			<rect
				x={xv(b.k) - bw * 0.42}
				y={sy(b.p)}
				width={Math.max(0.6, bw * 0.84)}
				height={bottom - sy(b.p)}
				fill={b.k === k ? 'var(--c2)' : 'var(--c1)'}
				fill-opacity={b.k <= k ? 0.9 : 0.35}
			/>
		{/each}
		{#each kTicks as v (v)}
			<text class="svg-muted" font-size="12" x={xv(v)} y={bottom + 17} text-anchor="middle" fill="var(--muted)">{v}</text>
		{/each}

		<!-- mean and one standard deviation either side -->
		<line x1={xv(d.mean)} x2={xv(d.mean)} y1={top - 8} y2={bottom} stroke="var(--warn)" stroke-width="2.5" />
		<text class="svg-label" font-size="12" x={xv(d.mean)} y={top - 12} text-anchor="middle" fill="var(--warn)">mean</text>
		{#each sdMarks as m (m.label)}
			<line x1={xv(m.v)} x2={xv(m.v)} y1={top + 6} y2={bottom} stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="5 4" />
			<text class="svg-muted" font-size="11" x={xv(m.v)} y={top + 2} text-anchor="middle" fill="var(--warn)">{m.label}</text>
		{/each}

		<text class="svg-label" font-size="12" x={clamp(xv(k), left + 30, right - 30)} y={sy(pr.exact) - 8} text-anchor="middle" fill="var(--c2)" stroke="var(--bg)" stroke-width="4" paint-order="stroke">{fmt(pr.exact)}</text>

		<!-- click a bar, or focus here and use the arrow keys -->
		<rect
			x={left}
			y={top - 20}
			width={right - left}
			height={bottom - top + 40}
			fill="transparent"
			style="cursor: pointer"
			role="slider"
			tabindex="0"
			aria-label="Chosen value k (arrow keys change it)"
			aria-valuemin={k0}
			aria-valuemax={kLast}
			aria-valuenow={k}
			onclick={pick}
			onkeydown={key}
		/>
	</svg>

	<div class="viz-controls">
		<select class="viz-select" bind:value={kind} aria-label="Distribution">
			<option value="binomial">binomial</option>
			<option value="poisson">Poisson</option>
			<option value="geometric">geometric</option>
		</select>
		{#if kind === 'binomial'}
			<Slider label="trials n" min={1} max={100} step={1} bind:value={trials} />
			<Slider label="chance p" min={0.02} max={0.99} step={0.01} bind:value={prob} />
		{:else if kind === 'poisson'}
			<Slider label="mean λ" min={0.1} max={30} step={0.1} bind:value={rate} />
		{:else}
			<Slider label="chance p" min={0.02} max={1} step={0.01} bind:value={prob} />
		{/if}
	</div>

	<div class="viz-readout">
		<span class="chip"><b style:color="var(--c2)">P(X = {k})</b> {fmt(pr.exact)}</span>
		<span class="chip"><b>P(X ≤ {k})</b> {fmt(pr.atMost)}</span>
		<span class="chip"><b style:color="var(--warn)">mean</b> {fmt(d.mean)}</span>
		<span class="chip"><b style:color="var(--warn)">sd</b> {fmt(d.sd)}</span>
	</div>
	<p class="db-note">{what}. Click a bar (or use the arrow keys) to choose k; the solid bars add up to P(X ≤ k).</p>
</div>

<style>
	.db-note {
		color: var(--muted);
		font-size: 0.85rem;
		margin: 0;
	}
</style>
