<!-- A function f(x, y) as a colour map with contour lines; pick a point to see f, its partial derivatives and the gradient arrow, which points uphill at right angles to the contours. -->
<script>
	import { compile, formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { linear, ticks, clamp } from './scale.js';
	import { gridValues, robustRange, contourLevels, marchingSquares, gradient, gradientScale } from './statviz.js';
	import { toViewBox } from './mathviz.js';

	/** @typedef {{ name: string, label?: string, min?: number, max?: number, step?: number, value?: number, unit?: string }} Param */
	/** @type {{ expr: string, x?: [number, number], y?: [number, number], params?: Param[] }} */
	let { expr, x = [-3, 3], y = [-3, 3], params = [] } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 360;
	const BOX = { left: 46, top: 12, right: W - 96, bottom: H - 30 };
	const COLOR_CELLS = 48;
	const LINE_CELLS = 90;

	/** Equal scales on both axes, so the gradient really looks perpendicular to the contours. */
	let frame = $derived.by(() => {
		const xs = x[1] - x[0];
		const ys = y[1] - y[0];
		const k = Math.min((BOX.right - BOX.left) / xs, (BOX.bottom - BOX.top) / ys);
		const left = BOX.left + (BOX.right - BOX.left - xs * k) / 2;
		const top = BOX.top + (BOX.bottom - BOX.top - ys * k) / 2;
		return { k, left, top, right: left + xs * k, bottom: top + ys * k };
	});
	let sx = $derived(linear(x, [frame.left, frame.right]));
	let sy = $derived(linear(y, [frame.bottom, frame.top]));
	let xTicks = $derived(ticks(x[0], x[1], 8));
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
	let px = $state(x[0] + 0.68 * (x[1] - x[0]));
	// svelte-ignore state_referenced_locally
	let py = $state(y[0] + 0.62 * (y[1] - y[0]));

	let compiled = $derived(compile(expr));
	let f = $derived.by(() => {
		const c = compiled;
		const v = vals;
		return c.ok ? (/** @type {number} */ xv, /** @type {number} */ yv) => c.fn({ ...v, x: xv, y: yv }) : () => NaN;
	});

	let aspect = $derived((y[1] - y[0]) / (x[1] - x[0]));
	/** Colour cells, each coloured by f at its centre. */
	let cells = $derived.by(() => {
		const cols = COLOR_CELLS;
		const rows = clamp(Math.round(COLOR_CELLS * aspect), 8, 60);
		const dx = (x[1] - x[0]) / cols;
		const dy = (y[1] - y[0]) / rows;
		const centres = gridValues(f, [x[0] + dx / 2, x[1] - dx / 2], [y[0] + dy / 2, y[1] - dy / 2], cols - 1, rows - 1);
		return { cols, rows, dx, dy, centres };
	});
	let lineGrid = $derived.by(() => {
		const rows = clamp(Math.round(LINE_CELLS * aspect), 20, 120);
		return gridValues(f, x, y, LINE_CELLS, rows);
	});
	let range = $derived(robustRange(lineGrid));
	let levels = $derived(contourLevels(range[0], range[1]));
	let contours = $derived(
		levels.map((lv) => marchingSquares(lineGrid, lv, x, y).map(([p, q]) => `M${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}L${sx(q[0]).toFixed(1)} ${sy(q[1]).toFixed(1)}`).join(''))
	);

	/** Sequential colour: more of --c1 means a higher value. */
	let colourOf = $derived((/** @type {number} */ v) => {
		if (!Number.isFinite(v)) return 'none';
		const t = clamp((v - range[0]) / (range[1] - range[0]), 0, 1);
		return `color-mix(in srgb, var(--c1) ${Math.round(6 + 84 * t)}%, var(--panel))`;
	});

	let fp = $derived(f(px, py));
	let h = $derived(1e-4 * Math.max(x[1] - x[0], y[1] - y[0]));
	let g = $derived(gradient(f, px, py, h));
	let gMag = $derived(Math.hypot(g.fx, g.fy));
	let gTypical = $derived(gradientScale(lineGrid, x, y));
	let here = $derived(
		Number.isFinite(fp) ? marchingSquares(lineGrid, fp, x, y).map(([p, q]) => `M${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}L${sx(q[0]).toFixed(1)} ${sy(q[1]).toFixed(1)}`).join('') : ''
	);
	let arrow = $derived.by(() => {
		if (!Number.isFinite(gMag) || gMag < 1e-12) return null;
		const len = clamp(16 + (64 * gMag) / (gTypical || gMag), 16, 80);
		// Screen y points down, so the y part flips.
		const ux = g.fx / gMag;
		const uy = -g.fy / gMag;
		const x0 = sx(px);
		const y0 = sy(py);
		const x1 = x0 + len * ux;
		const y1 = y0 + len * uy;
		const head = `${x1.toFixed(1)},${y1.toFixed(1)} ${(x1 - 10 * ux - 5 * uy).toFixed(1)},${(y1 - 10 * uy + 5 * ux).toFixed(1)} ${(x1 - 10 * ux + 5 * uy).toFixed(1)},${(y1 - 10 * uy - 5 * ux).toFixed(1)}`;
		return { x0, y0, x1: x1 - 8 * ux, y1: y1 - 8 * uy, head };
	});

	/** @type {SVGSVGElement | undefined} */
	let svg = $state();
	/** @param {MouseEvent} e */
	function pick(e) {
		if (!svg) return;
		const [vx, vy] = toViewBox(e.clientX, e.clientY, svg.getBoundingClientRect(), W, H);
		px = clamp(x[0] + ((vx - frame.left) / (frame.right - frame.left)) * (x[1] - x[0]), x[0], x[1]);
		py = clamp(y[0] + ((frame.bottom - vy) / (frame.bottom - frame.top)) * (y[1] - y[0]), y[0], y[1]);
	}
	/** @param {KeyboardEvent} e */
	function key(e) {
		const s = (e.shiftKey ? 0.1 : 0.025) * Math.max(x[1] - x[0], y[1] - y[0]);
		if (e.key === 'ArrowLeft') px = clamp(px - s, x[0], x[1]);
		else if (e.key === 'ArrowRight') px = clamp(px + s, x[0], x[1]);
		else if (e.key === 'ArrowUp') py = clamp(py + s, y[0], y[1]);
		else if (e.key === 'ArrowDown') py = clamp(py - s, y[0], y[1]);
		else return;
		e.preventDefault();
	}

	/** @param {number} v */
	const fmt = (v) => formatNumber(v, 4);
	const LEGEND_STEPS = 24;
	const legendX = W - 62;
</script>

<div class="viz-body">
	<svg bind:this={svg} class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Colour map and contours of f(x, y) = {expr}; at ({fmt(px)}, {fmt(py)}) f = {fmt(fp)}">
		<defs>
			<clipPath id="{uid}-clip"><rect x={frame.left} y={frame.top} width={frame.right - frame.left} height={frame.bottom - frame.top} /></clipPath>
		</defs>

		<g clip-path="url(#{uid}-clip)">
			{#each cells.centres as row, j (j)}
				{#each row as v, i (i)}
					<rect
						x={sx(x[0] + i * cells.dx) - 0.3}
						y={sy(y[0] + (j + 1) * cells.dy) - 0.3}
						width={cells.dx * frame.k + 0.6}
						height={cells.dy * frame.k + 0.6}
						fill={colourOf(v)}
					/>
				{/each}
			{/each}
			{#each contours as d, i (i)}
				<path {d} fill="none" stroke="var(--text)" stroke-opacity="0.45" stroke-width="1" />
			{/each}
			<path d={here} fill="none" stroke="var(--c2)" stroke-width="2.5" />
		</g>
		<rect x={frame.left} y={frame.top} width={frame.right - frame.left} height={frame.bottom - frame.top} fill="none" stroke="var(--axis)" />

		{#each xTicks as v (v)}
			<line x1={sx(v)} x2={sx(v)} y1={frame.bottom} y2={frame.bottom + 4} stroke="var(--axis)" />
			<text class="svg-muted" font-size="12" x={sx(v)} y={frame.bottom + 17} text-anchor="middle" fill="var(--muted)">{formatNumber(v, 3)}</text>
		{/each}
		{#each yTicks as v (v)}
			<line x1={frame.left - 4} x2={frame.left} y1={sy(v)} y2={sy(v)} stroke="var(--axis)" />
			<text class="svg-muted" font-size="12" x={frame.left - 7} y={sy(v) + 4} text-anchor="end" fill="var(--muted)">{formatNumber(v, 3)}</text>
		{/each}

		<!-- gradient arrow at the chosen point -->
		{#if arrow}
			<line x1={arrow.x0} y1={arrow.y0} x2={arrow.x1} y2={arrow.y1} stroke="var(--bg)" stroke-width="6" stroke-linecap="round" />
			<line x1={arrow.x0} y1={arrow.y0} x2={arrow.x1} y2={arrow.y1} stroke="var(--c2)" stroke-width="3" stroke-linecap="round" />
			<polygon points={arrow.head} fill="var(--c2)" stroke="var(--bg)" stroke-width="1" />
		{/if}
		<circle cx={sx(px)} cy={sy(py)} r="5.5" fill="var(--c2)" stroke="var(--bg)" stroke-width="2" />

		<!-- colour key -->
		{#each Array.from({ length: LEGEND_STEPS }, (_, i) => i) as i (i)}
			{@const v = range[0] + ((i + 0.5) / LEGEND_STEPS) * (range[1] - range[0])}
			<rect
				x={legendX}
				y={frame.bottom - ((i + 1) / LEGEND_STEPS) * (frame.bottom - frame.top)}
				width="14"
				height={(frame.bottom - frame.top) / LEGEND_STEPS + 0.5}
				fill={colourOf(v)}
			/>
		{/each}
		<rect x={legendX} y={frame.top} width="14" height={frame.bottom - frame.top} fill="none" stroke="var(--grid)" />
		<text class="svg-muted" font-size="11" x={legendX + 18} y={frame.top + 9} fill="var(--muted)">{formatNumber(range[1], 3)}</text>
		<text class="svg-muted" font-size="11" x={legendX + 18} y={frame.bottom} fill="var(--muted)">{formatNumber(range[0], 3)}</text>
		<text class="svg-muted" font-size="11" x={legendX + 7} y={frame.top - 2} text-anchor="middle" fill="var(--muted)">f</text>

		<!-- click to choose a point, or focus here and use the arrow keys -->
		<rect
			x={frame.left}
			y={frame.top}
			width={frame.right - frame.left}
			height={frame.bottom - frame.top}
			fill="transparent"
			style="cursor: crosshair"
			role="button"
			tabindex="0"
			aria-label="Choose a point: click, or use the arrow keys to move it"
			onclick={pick}
			onkeydown={key}
		/>
	</svg>

	{#if !compiled.ok}
		<p class="cp-error">Can't draw f(x, y) = {expr}: {compiled.error}</p>
	{/if}

	{#if sliders.length}
		<div class="viz-controls">
			{#each sliders as s (s.name)}
				<Slider label={s.label} min={s.min} max={s.max} step={s.step} unit={s.unit} bind:value={vals[s.name]} />
			{/each}
		</div>
	{/if}

	<div class="viz-readout">
		<span class="chip"><b>point</b> ({formatNumber(px, 3)}, {formatNumber(py, 3)})</span>
		<span class="chip"><b style:color="var(--c2)">f</b> {fmt(fp)}</span>
		<span class="chip"><b>∂f/∂x</b> {fmt(g.fx)}</span>
		<span class="chip"><b>∂f/∂y</b> {fmt(g.fy)}</span>
		<span class="chip"><b style:color="var(--c2)">|∇f|</b> {fmt(gMag)}</span>
	</div>
	<p class="cp-note">
		Stronger colour = higher f. Click a point: the arrow is the gradient ∇f = (∂f/∂x, ∂f/∂y), pointing straight uphill and at right angles to the
		highlighted contour through the point.
	</p>
</div>

<style>
	.cp-error {
		color: var(--bad);
		font-size: 0.9rem;
		margin: 0.25rem 0;
	}
	.cp-note {
		color: var(--muted);
		font-size: 0.85rem;
		margin: 0;
	}
</style>
