<!-- A ball rolling downhill on y = f(x) by gradient descent: each step moves x by −(learning rate × slope), and every step is drawn. -->
<script>
	import { compile, slope, formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { linear, ticks } from './scale.js';
	import { sampleSegments, pathD, descentPath, autoRange } from './mathviz.js';

	/** @type {{ expr: string, x?: [number, number], y?: [number, number], start?: number, rate?: number }} */
	let { expr, x = [-3, 3], y, start, rate = 0.1 } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 340;
	const left = 48;
	const right = W - 14;
	const top = 12;
	const bottom = H - 28;
	const MAX_STEPS = 200;

	let compiled = $derived(compile(expr));
	let f = $derived.by(() => {
		const c = compiled;
		return c.ok ? (/** @type {number} */ xv) => c.fn({ x: xv }) : () => NaN;
	});
	let yr = $derived(y ?? autoRange(f, x[0], x[1]));
	let sx = $derived(linear(x, [left, right]));
	let sy = $derived(linear(yr, [bottom, top]));
	let xTicks = $derived(ticks(x[0], x[1], 10));
	let yTicks = $derived(ticks(yr[0], yr[1], 6));
	let curve = $derived(pathD(sampleSegments(f, x[0], x[1], 600, yr[0], yr[1]), sx, sy));

	// Lesson props are fixed, so the sliders start from them once.
	// svelte-ignore state_referenced_locally
	let x0 = $state(start ?? x[0] + 0.85 * (x[1] - x[0]));
	// svelte-ignore state_referenced_locally
	let lr = $state(rate);
	// svelte-ignore state_referenced_locally
	let rateMax = $state(Math.max(1, rate * 2));
	let k = $state(0);
	let running = $state(false);

	let path = $derived(descentPath(f, x0, lr, k));
	let cur = $derived(path[path.length - 1]);
	let fc = $derived(f(cur));
	let g = $derived(slope(f, cur, 1e-5 * Math.max(1, Math.abs(cur))));
	let span = $derived(x[1] - x[0]);
	let diverged = $derived(path.length < k + 1 || !Number.isFinite(cur) || Math.abs(cur - (x[0] + x[1]) / 2) > 50 * span);
	let lastMove = $derived(path.length > 1 ? Math.abs(path[path.length - 1] - path[path.length - 2]) : Infinity);
	let settled = $derived(!diverged && k > 0 && lastMove < 1e-6 * span);

	$effect(() => {
		if (!running) return;
		const id = setInterval(() => {
			if (diverged || settled || k >= MAX_STEPS) running = false;
			else k += 1;
		}, 320);
		return () => clearInterval(id);
	});

	/** The steps as points on the curve, oldest first. */
	let dots = $derived(
		path
			.filter((v) => Number.isFinite(v) && Number.isFinite(f(v)))
			.map((v) => ({ cx: sx(v), cy: sy(f(v)) }))
			.slice(-60)
	);
	let trail = $derived(dots.map((p, i) => `${i ? 'L' : 'M'}${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`).join(''));

	/** A short tangent at the ball, to show the slope it feels. */
	let tangent = $derived.by(() => {
		if (!Number.isFinite(fc) || !Number.isFinite(g)) return '';
		const kx = (right - left) / span;
		const ky = (bottom - top) / (yr[1] - yr[0]);
		const dx = kx;
		const dy = -g * ky;
		const len = Math.hypot(dx, dy) || 1;
		const px = sx(cur);
		const py = sy(fc);
		return `M${px - (40 * dx) / len} ${py - (40 * dy) / len}L${px + (40 * dx) / len} ${py + (40 * dy) / len}`;
	});

	/** @param {number} v */
	const fmt = (v) => formatNumber(v, 4);
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Gradient descent on y = {expr}: after {k} steps x = {fmt(cur)}">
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

		<g clip-path="url(#{uid}-clip)">
			<path d={curve} fill="none" stroke="var(--c1)" stroke-width="2.5" />
			<path d={trail} fill="none" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.8" />
			{#each dots as p, i (i)}
				<circle cx={p.cx} cy={p.cy} r="3.5" fill="var(--warn)" opacity={0.25 + (0.6 * (i + 1)) / dots.length} />
			{/each}
			<path d={tangent} stroke="var(--text)" stroke-width="1.5" />
			{#if Number.isFinite(fc)}
				<circle cx={sx(cur)} cy={sy(fc)} r="9" fill="var(--warn)" stroke="var(--bg)" stroke-width="2" />
			{/if}
		</g>
	</svg>

	{#if !compiled.ok}
		<p class="gd-error">Can't draw y = {expr}: {compiled.error}</p>
	{/if}

	<div class="viz-controls">
		<Slider label="learning rate" min={0.001} max={rateMax} step={0.001} bind:value={lr} />
		<Slider label="start x" min={x[0]} max={x[1]} step={span / 200} bind:value={x0} />
		<button class="viz-btn" type="button" onclick={() => (k = Math.min(MAX_STEPS, k + 1))} disabled={diverged || k >= MAX_STEPS}>Step</button>
		<button class="viz-btn" type="button" onclick={() => (running = !running)} disabled={!running && (diverged || settled || k >= MAX_STEPS)}>{running ? '❚❚ Pause' : '▶ Run'}</button>
		<button class="viz-btn" type="button" onclick={() => ((k = 0), (running = false))} disabled={k === 0}>↺ Reset</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>step</b> {k}</span>
		<span class="chip"><b>x</b> {fmt(cur)}</span>
		<span class="chip"><b>f(x)</b> {fmt(fc)}</span>
		<span class="chip"><b>slope</b> {fmt(g)}</span>
		<span class="chip"><b>next move</b> −{fmt(lr)} × {fmt(g)} = {fmt(-lr * g)}</span>
		{#if diverged}
			<span class="chip" style:color="var(--bad)"><b>diverged</b> rate too big: it overshoots</span>
		{:else if settled}
			<span class="chip" style:color="var(--ok)"><b>settled</b> slope ≈ 0</span>
		{/if}
	</div>
</div>

<style>
	.gd-error {
		color: var(--bad);
		font-size: 0.9rem;
		margin: 0.25rem 0;
	}
</style>
