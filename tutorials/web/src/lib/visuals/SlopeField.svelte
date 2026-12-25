<!-- Slope field of dy/dx = f(x, y) with solution curves traced by Runge–Kutta from a chosen start and from clicked points. -->
<script>
	import { compile, formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { linear, ticks, seriesColor } from './scale.js';
	import { solveOde, pathD, toViewBox } from './mathviz.js';

	/** @typedef {{ name: string, label?: string, min?: number, max?: number, step?: number, value?: number, unit?: string }} Param */
	/** @type {{ expr: string, x?: [number, number], y?: [number, number], params?: Param[], start?: [number, number] }} */
	let { expr, x = [-5, 5], y = [-5, 5], params = [], start } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 360;
	const left = 48;
	const right = W - 14;
	const top = 12;
	const bottom = H - 28;
	const COLS = 25;
	const ROWS = 15;
	const MAX_EXTRA = 8;

	let sx = $derived(linear(x, [left, right]));
	let sy = $derived(linear(y, [bottom, top]));
	let xTicks = $derived(ticks(x[0], x[1], 10));
	let yTicks = $derived(ticks(y[0], y[1], 6));

	let sliders = $derived(
		params.map((p) => {
			const min = p.min ?? 0;
			const max = p.max ?? 10;
			return { name: p.name, label: p.label ?? p.name, min, max, step: p.step ?? (max - min) / 100, unit: p.unit ?? '' };
		})
	);
	// Lesson props are fixed, so the controls start from them once.
	// svelte-ignore state_referenced_locally
	let vals = $state(Object.fromEntries(params.map((p) => [p.name, p.value ?? p.min ?? 0])));
	// svelte-ignore state_referenced_locally
	let x0 = $state(start?.[0] ?? (x[0] + x[1]) / 2);
	// svelte-ignore state_referenced_locally
	let y0 = $state(start?.[1] ?? (y[0] + y[1]) / 2);
	/** Extra starting points added by clicking. */
	let extra = $state(/** @type {[number, number][]} */ ([]));

	let compiled = $derived(compile(expr));
	let f = $derived.by(() => {
		const c = compiled;
		const v = vals;
		return c.ok
			? (/** @type {number} */ xv, /** @type {number} */ yv) => c.fn({ ...v, x: xv, y: yv })
			: () => NaN;
	});

	/** Short segments, each pointing along the slope at its grid point. */
	let field = $derived.by(() => {
		const kx = (right - left) / (x[1] - x[0]);
		const ky = (bottom - top) / (y[1] - y[0]);
		const half = Math.min((right - left) / COLS, (bottom - top) / ROWS) * 0.36;
		const segs = [];
		for (let i = 0; i < COLS; i++) {
			for (let j = 0; j < ROWS; j++) {
				const xv = x[0] + ((i + 0.5) * (x[1] - x[0])) / COLS;
				const yv = y[0] + ((j + 0.5) * (y[1] - y[0])) / ROWS;
				const m = f(xv, yv);
				if (!Number.isFinite(m)) continue;
				// Direction in pixels: one unit of x is kx px; m units of y are m·ky px (up).
				const dx = kx;
				const dy = -m * ky;
				const len = Math.hypot(dx, dy) || 1;
				const px = sx(xv);
				const py = sy(yv);
				segs.push(`M${(px - (half * dx) / len).toFixed(1)} ${(py - (half * dy) / len).toFixed(1)}L${(px + (half * dx) / len).toFixed(1)} ${(py + (half * dy) / len).toFixed(1)}`);
			}
		}
		return segs.join('');
	});

	let box = $derived({ x, y });
	let mainCurve = $derived(pathD([solveOde(f, [x0, y0], box)], sx, sy));
	let extraCurves = $derived(extra.map((p) => pathD([solveOde(f, p, box)], sx, sy)));

	/** @type {SVGSVGElement | undefined} */
	let svg = $state();
	/** @param {MouseEvent} e */
	function addAt(e) {
		if (!svg) return;
		const [px, py] = toViewBox(e.clientX, e.clientY, svg.getBoundingClientRect(), W, H);
		const p = /** @type {[number, number]} */ ([
			x[0] + ((px - left) / (right - left)) * (x[1] - x[0]),
			y[0] + ((bottom - py) / (bottom - top)) * (y[1] - y[0])
		]);
		extra = [...extra, p].slice(-MAX_EXTRA);
	}
	/** @param {KeyboardEvent} e */
	function keyAdd(e) {
		if (e.key !== 'Enter' && e.key !== ' ') return;
		e.preventDefault();
		extra = [...extra, /** @type {[number, number]} */ ([x0, y0])].slice(-MAX_EXTRA);
	}

	/** @param {number} v */
	const fmt = (v) => formatNumber(v, 3);
	let xStep = $derived((x[1] - x[0]) / 200);
	let yStep = $derived((y[1] - y[0]) / 200);
</script>

<div class="viz-body">
	<svg bind:this={svg} class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Slope field of dy/dx = {expr}">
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
		{#if x[0] <= 0 && x[1] >= 0}
			<line x1={sx(0)} x2={sx(0)} y1={top} y2={bottom} stroke="var(--axis)" stroke-width="1.5" />
		{/if}
		{#if y[0] <= 0 && y[1] >= 0}
			<line x1={left} x2={right} y1={sy(0)} y2={sy(0)} stroke="var(--axis)" stroke-width="1.5" />
		{/if}

		<g clip-path="url(#{uid}-clip)">
			<path d={field} stroke="var(--muted)" stroke-width="1.5" stroke-linecap="round" fill="none" opacity="0.75" />
			{#each extraCurves as d, i (i)}
				<path {d} fill="none" stroke={seriesColor(i + 1)} stroke-width="2.25" />
				<circle cx={sx(extra[i][0])} cy={sy(extra[i][1])} r="4" fill={seriesColor(i + 1)} />
			{/each}
			<path d={mainCurve} fill="none" stroke="var(--c1)" stroke-width="3" />
			<circle cx={sx(x0)} cy={sy(y0)} r="6" fill="var(--c1)" stroke="var(--bg)" stroke-width="2" />
		</g>

		<!-- click anywhere in the field to start another solution there -->
		<rect
			x={left}
			y={top}
			width={right - left}
			height={bottom - top}
			fill="transparent"
			style="cursor: crosshair"
			role="button"
			tabindex="0"
			aria-label="Add a solution curve (click a starting point, or press Enter to keep the current one)"
			onclick={addAt}
			onkeydown={keyAdd}
		/>
	</svg>

	{#if !compiled.ok}
		<p class="sf-error">Can't draw dy/dx = {expr}: {compiled.error}</p>
	{/if}

	<div class="viz-controls">
		<Slider label="start x₀" min={x[0]} max={x[1]} step={xStep} bind:value={x0} />
		<Slider label="start y₀" min={y[0]} max={y[1]} step={yStep} bind:value={y0} />
		{#each sliders as s (s.name)}
			<Slider label={s.label} min={s.min} max={s.max} step={s.step} unit={s.unit} bind:value={vals[s.name]} />
		{/each}
		<button class="viz-btn" type="button" onclick={() => (extra = [])} disabled={!extra.length}>Clear clicked curves</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>dy/dx =</b> {expr}</span>
		<span class="chip"><b>start</b> ({fmt(x0)}, {fmt(y0)})</span>
		<span class="chip"><b>slope there</b> {fmt(f(x0, y0))}</span>
		<span class="chip">Click the field to add curves</span>
	</div>
</div>

<style>
	.sf-error {
		color: var(--bad);
		font-size: 0.9rem;
		margin: 0.25rem 0;
	}
</style>
