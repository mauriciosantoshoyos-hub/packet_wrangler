<!-- A planet on an elliptical orbit (Kepler's laws): it moves faster near the star, and equal-time slices sweep equal areas. -->
<script>
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { orbitPosition } from './physviz.js';

	/** @type {{ e?: number, showAreas?: boolean }} */
	let { e = 0.5, showAreas = true } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 370;
	const CX = 300;
	const CY = 185;
	const A = 160; // semi-major axis in px
	const PERIOD = 8; // seconds per orbit on screen
	const SLICES = 12;

	let phase = $state(0);
	let playing = $state(false);

	let ecc = $derived(Math.min(0.95, Math.max(0, e)));
	let b = $derived(A * Math.sqrt(1 - ecc * ecc));
	let star = $derived({ x: CX + A * ecc, y: CY });

	/** Screen point for an orbit position relative to the star. @param {{ x: number, y: number }} p */
	const screen = (p) => ({ x: star.x + p.x, y: star.y - p.y });

	let sectors = $derived(
		Array.from({ length: SLICES }, (_, k) => {
			const pts = Array.from({ length: 21 }, (_, j) => screen(orbitPosition((k + j / 20) / SLICES, ecc, A)));
			return `M ${star.x} ${star.y} ` + pts.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') + ' Z';
		})
	);

	let pos = $derived(orbitPosition(phase, ecc, A));
	let planet = $derived(screen(pos));
	let current = $derived(Math.floor((phase - Math.floor(phase)) * SLICES) % SLICES);
	// Speed relative to a circular orbit of the same size (vis-viva): v/v_c = √(2a/r − 1).
	let speedRatio = $derived(Math.sqrt((2 * A) / pos.r - 1));
	let vel = $derived.by(() => {
		const dx = -A * Math.sin(pos.E);
		const dy = b * Math.cos(pos.E);
		const len = Math.hypot(dx, dy) || 1;
		const L = 32 * speedRatio;
		return { x: planet.x + (dx / len) * L, y: planet.y - (dy / len) * L };
	});

	$effect(() => {
		playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	});

	$effect(() => {
		if (!playing) return;
		let raf = 0;
		let last = performance.now();
		/** @param {number} ms */
		const tick = (ms) => {
			const dt = Math.min(0.05, (ms - last) / 1000);
			last = ms;
			phase = (phase + dt / PERIOD) % 1;
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Elliptical orbit with eccentricity {formatNumber(ecc, 2)}">
		<defs>
			<marker id="{uid}-v" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
				<path d="M0 0 L10 5 L0 10 z" fill="var(--accent)" />
			</marker>
		</defs>
		{#if showAreas}
			{#each sectors as d, k (k)}
				<path {d} fill={k % 2 ? 'var(--c2)' : 'var(--c1)'} fill-opacity={k === current ? 0.5 : 0.18} stroke="var(--panel)" stroke-width="0.5" />
			{/each}
		{/if}
		<ellipse cx={CX} cy={CY} rx={A} ry={b} fill="none" stroke="var(--axis)" stroke-width="1.5" />
		<line x1={CX - A} y1={CY} x2={CX + A} y2={CY} stroke="var(--grid)" stroke-dasharray="3 4" />
		{#if ecc > 0.02}
			<g stroke="var(--muted)" stroke-width="1.5">
				<line x1={CX - A * ecc - 4} y1={CY - 4} x2={CX - A * ecc + 4} y2={CY + 4} />
				<line x1={CX - A * ecc - 4} y1={CY + 4} x2={CX - A * ecc + 4} y2={CY - 4} />
			</g>
			<text class="svg-muted" x={CX - A * ecc} y={CY + 18} text-anchor="middle">empty focus</text>
		{/if}
		<circle cx={star.x} cy={star.y} r="10" fill="var(--warn)" />
		<text class="svg-muted" x={star.x} y={star.y - 16} text-anchor="middle">star</text>
		<text class="svg-muted" x={CX + A + 6} y={CY + 4}>perihelion</text>
		<text class="svg-muted" x={CX - A - 6} y={CY + 4} text-anchor="end">aphelion</text>

		<line x1={star.x} y1={star.y} x2={planet.x} y2={planet.y} stroke="var(--text)" stroke-opacity="0.6" />
		<line x1={planet.x} y1={planet.y} x2={vel.x} y2={vel.y} stroke="var(--accent)" stroke-width="2.5" marker-end="url(#{uid}-v)" />
		<circle cx={planet.x} cy={planet.y} r="7" fill="var(--c1)" stroke="var(--text)" />
		{#if showAreas}
			<text class="svg-muted" x="12" y={H - 10}>each slice = 1/{SLICES} of the orbit's time; all slices have equal area</text>
		{/if}
	</svg>

	<div class="viz-controls">
		<Slider label="eccentricity e" min={0} max={0.9} step={0.01} bind:value={e} />
		<button class="viz-btn" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
		<button class="viz-btn" onclick={() => (showAreas = !showAreas)}>{showAreas ? 'Hide slices' : 'Show slices'}</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>closest</b> {formatNumber(1 - ecc)} a</span>
		<span class="chip"><b>farthest</b> {formatNumber(1 + ecc)} a</span>
		<span class="chip"><b>distance now</b> {formatNumber(pos.r / A)} a</span>
		<span class="chip"><b>speed vs circular orbit</b> ×{formatNumber(speedRatio)}</span>
		<span class="chip"><b>fastest ÷ slowest</b> {formatNumber((1 + ecc) / (1 - ecc))}</span>
	</div>
</div>
