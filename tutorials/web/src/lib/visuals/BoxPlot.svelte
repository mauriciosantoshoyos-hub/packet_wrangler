<!-- An editable list of numbers shown as a histogram above a box plot on the same axis: quartiles, median, mean, IQR, fences and outliers. -->
<script>
	import { formatNumber } from '#lib/expr.js';
	import { linear, ticks } from './scale.js';
	import { parseNumbers, boxStats, histogram } from './statviz.js';

	/** @type {{ data?: number[] }} */
	let { data = [3, 5, 7, 8, 9, 11, 12, 13, 30] } = $props();

	const W = 600;
	const H = 300;
	const left = 40;
	const right = W - 16;
	const histTop = 14;
	const histBottom = 172;
	const boxTop = 202;
	const boxBottom = 238;
	const axisY = 272;

	// Lesson props are fixed, so the text box starts from them once.
	// svelte-ignore state_referenced_locally
	const startText = data.join(', ');
	let text = $state(startText);

	let parsed = $derived(parseNumbers(text));
	let stats = $derived(boxStats(parsed.values));
	let bins = $derived(
		histogram(parsed.values, Math.min(12, Math.ceil(Math.log2(Math.max(1, parsed.values.length)) + 1)))
	);

	let domain = $derived.by(() => {
		if (!stats.ok) return /** @type {[number, number]} */ ([0, 1]);
		const span = stats.max - stats.min || 2;
		return /** @type {[number, number]} */ ([stats.min - span * 0.06, stats.max + span * 0.06]);
	});
	let sx = $derived(linear(domain, [left, right]));
	let xTicks = $derived(ticks(domain[0], domain[1], 10));
	let maxCount = $derived(Math.max(1, ...bins.map((b) => b.count)));
	let sy = $derived(linear([0, maxCount * 1.1], [histBottom, histTop]));
	let countTicks = $derived(ticks(0, maxCount, Math.min(5, maxCount)).filter((v) => Number.isInteger(v)));
	const mid = (boxTop + boxBottom) / 2;

	/** @param {number} v */
	const fmt = (v) => formatNumber(v, 4);
	/** @param {number} v */
	const inView = (v) => v >= domain[0] && v <= domain[1];
</script>

<div class="viz-body">
	<svg
		class="viz-svg"
		viewBox="0 0 {W} {H}"
		role="img"
		aria-label={stats.ok
			? `Histogram and box plot of ${stats.n} numbers: minimum ${fmt(stats.min)}, Q1 ${fmt(stats.q1)}, median ${fmt(stats.median)}, Q3 ${fmt(stats.q3)}, maximum ${fmt(stats.max)}`
			: 'Empty histogram and box plot'}
	>
		{#each xTicks as v (v)}
			<line x1={sx(v)} x2={sx(v)} y1={histTop} y2={axisY} stroke="var(--grid)" />
			<text class="svg-muted" font-size="12" x={sx(v)} y={axisY + 16} text-anchor="middle" fill="var(--muted)">{fmt(v)}</text>
		{/each}
		{#each countTicks as v (v)}
			<text class="svg-muted" font-size="11" x={left - 6} y={sy(v) + 4} text-anchor="end" fill="var(--muted)">{v}</text>
		{/each}
		<text class="svg-muted" font-size="11" x={left - 6} y={histTop + 2} text-anchor="end" fill="var(--muted)">count</text>
		<line x1={left} x2={right} y1={histBottom} y2={histBottom} stroke="var(--axis)" />
		<line x1={left} x2={right} y1={axisY} y2={axisY} stroke="var(--axis)" />

		{#if stats.ok}
			<!-- histogram -->
			{#each bins as b, i (i)}
				<rect
					x={sx(b.x0) + 1}
					y={sy(b.count)}
					width={Math.max(1, sx(b.x1) - sx(b.x0) - 2)}
					height={histBottom - sy(b.count)}
					fill="var(--c1)"
					fill-opacity="0.75"
				/>
			{/each}

			<!-- fences, when they fall inside the view -->
			{#each [stats.lowFence, stats.highFence] as fv, i (i)}
				{#if inView(fv)}
					<line x1={sx(fv)} x2={sx(fv)} y1={boxTop - 14} y2={boxBottom + 10} stroke="var(--bad)" stroke-dasharray="4 4" />
					<text class="svg-muted" font-size="11" x={sx(fv)} y={boxTop - 18} text-anchor="middle" fill="var(--bad)">fence</text>
				{/if}
			{/each}

			<!-- whiskers, box, median -->
			<line x1={sx(stats.whiskerLo)} x2={sx(stats.q1)} y1={mid} y2={mid} stroke="var(--text)" stroke-width="1.5" />
			<line x1={sx(stats.q3)} x2={sx(stats.whiskerHi)} y1={mid} y2={mid} stroke="var(--text)" stroke-width="1.5" />
			<line x1={sx(stats.whiskerLo)} x2={sx(stats.whiskerLo)} y1={mid - 10} y2={mid + 10} stroke="var(--text)" stroke-width="1.5" />
			<line x1={sx(stats.whiskerHi)} x2={sx(stats.whiskerHi)} y1={mid - 10} y2={mid + 10} stroke="var(--text)" stroke-width="1.5" />
			<rect
				x={sx(stats.q1)}
				y={boxTop}
				width={Math.max(1, sx(stats.q3) - sx(stats.q1))}
				height={boxBottom - boxTop}
				fill="var(--c1)"
				fill-opacity="0.22"
				stroke="var(--c1)"
				stroke-width="2"
			/>
			<line x1={sx(stats.median)} x2={sx(stats.median)} y1={boxTop} y2={boxBottom} stroke="var(--text)" stroke-width="3" />
			<text class="svg-label" font-size="12" x={sx(stats.median)} y={boxTop - 5} text-anchor="middle" fill="var(--text)">median</text>
			<text class="svg-muted" font-size="11" x={sx(stats.q1)} y={boxBottom + 15} text-anchor="end" fill="var(--muted)">Q1</text>
			<text class="svg-muted" font-size="11" x={sx(stats.q3)} y={boxBottom + 15} text-anchor="start" fill="var(--muted)">Q3</text>

			<!-- mean as a diamond -->
			<path
				d="M{sx(stats.mean)} {mid - 7}l7 7l-7 7l-7 -7Z"
				fill="var(--warn)"
				stroke="var(--bg)"
				stroke-width="1.5"
			/>

			<!-- outliers -->
			{#each stats.outliers as o, i (i)}
				<circle cx={sx(o)} cy={mid} r="5" fill="var(--bad)" stroke="var(--bg)" stroke-width="1.5" />
			{/each}
		{:else}
			<text class="svg-label" font-size="15" x={(left + right) / 2} y={(histTop + histBottom) / 2} text-anchor="middle" fill="var(--muted)">Type some numbers below</text>
		{/if}
	</svg>

	<div class="viz-controls">
		<input class="viz-input bp-input" type="text" bind:value={text} aria-label="Numbers, separated by commas" spellcheck="false" />
		<button class="viz-btn" type="button" onclick={() => (text = startText)} disabled={text === startText}>↺ Reset</button>
	</div>
	{#if parsed.bad.length}
		<p class="bp-warn">Ignored (not numbers): {parsed.bad.slice(0, 8).join(', ')}{parsed.bad.length > 8 ? ' …' : ''}</p>
	{/if}

	{#if stats.ok}
		<div class="viz-readout">
			<span class="chip"><b>n</b> {stats.n}</span>
			<span class="chip"><b>min</b> {fmt(stats.min)}</span>
			<span class="chip"><b>Q1</b> {fmt(stats.q1)}</span>
			<span class="chip"><b>median</b> {fmt(stats.median)}</span>
			<span class="chip"><b>Q3</b> {fmt(stats.q3)}</span>
			<span class="chip"><b>max</b> {fmt(stats.max)}</span>
			<span class="chip"><b style:color="var(--warn)">◆ mean</b> {fmt(stats.mean)}</span>
			<span class="chip"><b>IQR = Q3 − Q1</b> {fmt(stats.iqr)}</span>
			<span class="chip"><b style:color="var(--bad)">fences</b> {fmt(stats.lowFence)} to {fmt(stats.highFence)}</span>
			<span class="chip"><b style:color="var(--bad)">outliers</b> {stats.outliers.length ? stats.outliers.map(fmt).join(', ') : 'none'}</span>
		</div>
	{/if}
	<p class="bp-note">
		Q1 and Q3 are the medians of the lower and upper halves; when n is odd the median is left out of both halves.
		Fences sit at Q1 − 1.5·IQR and Q3 + 1.5·IQR; whiskers reach the furthest values inside them.
	</p>
</div>

<style>
	.bp-input {
		flex: 1 1 18rem;
		font-variant-numeric: tabular-nums;
	}
	.bp-warn {
		color: var(--warn);
		font-size: 0.9rem;
		margin: 0;
	}
	.bp-note {
		color: var(--muted);
		font-size: 0.85rem;
		margin: 0;
	}
</style>
