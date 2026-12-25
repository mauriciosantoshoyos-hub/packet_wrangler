<!-- Unit circle with a draggable angle θ: the point (cos θ, sin θ), sin, cos and tan drawn as lengths, and optionally sin θ unrolled as a wave. -->
<script>
	import { formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { simplify, toViewBox } from './mathviz.js';

	/** @type {{ angle?: number, showWave?: boolean }} */
	let { angle = 30, showWave = false } = $props();

	const H = 300;
	let W = $derived(showWave ? 600 : 300);
	const cx = 150;
	const cy = 150;
	const R = 105;

	// Lesson props are fixed, so the slider starts from them once.
	// svelte-ignore state_referenced_locally
	let deg = $state(((angle % 360) + 360) % 360);

	let th = $derived((deg * Math.PI) / 180);
	let c = $derived(Math.cos(th));
	let s = $derived(Math.sin(th));
	let tanOk = $derived(Math.abs(c) > 1e-9);
	let t = $derived(tanOk ? s / c : NaN);

	/** Point on the circle in SVG units. */
	let px = $derived(cx + R * c);
	let py = $derived(cy - R * s);
	/** Where the tan segment ends on the line x = 1, kept inside the drawing. */
	let tanY = $derived(cy - R * Math.max(-1.4, Math.min(1.4, tanOk ? t : 0)));

	let arc = $derived.by(() => {
		const r = 26;
		const large = deg > 180 ? 1 : 0;
		const ex = cx + r * c;
		const ey = cy - r * s;
		return deg < 0.5 ? '' : `M${cx + r} ${cy}A${r} ${r} 0 ${large} 0 ${ex.toFixed(1)} ${ey.toFixed(1)}`;
	});

	/** The angle in radians as a multiple of π when it is a simple fraction. */
	let piText = $derived.by(() => {
		for (let d = 1; d <= 12; d++) {
			const n = (deg * d) / 180;
			if (Math.abs(n - Math.round(n)) < 1e-9) {
				const f = simplify(Math.round(n), d);
				if (f.n === 0) return '0';
				const top = f.n === 1 ? 'π' : `${f.n}π`;
				return f.d === 1 ? top : `${top}/${f.d}`;
			}
		}
		return '';
	});

	// Wave to the right: θ from 0 to 2π across [WX0, WX1].
	const WX0 = 300;
	const WX1 = 585;
	/** @param {number} a angle in radians */
	const wx = (a) => WX0 + ((WX1 - WX0) * a) / (2 * Math.PI);
	const wave = Array.from({ length: 121 }, (_, i) => {
		const a = (2 * Math.PI * i) / 120;
		return `${i ? 'L' : 'M'}${wx(a).toFixed(1)} ${(cy - R * Math.sin(a)).toFixed(1)}`;
	}).join('');
	const waveTicks = [
		{ a: Math.PI / 2, label: 'π/2' },
		{ a: Math.PI, label: 'π' },
		{ a: (3 * Math.PI) / 2, label: '3π/2' },
		{ a: 2 * Math.PI, label: '2π' }
	];

	/** @type {SVGSVGElement | undefined} */
	let svg = $state();
	let dragging = $state(false);

	/** @param {PointerEvent} e */
	function setFromPointer(e) {
		if (!svg) return;
		const [x, y] = toViewBox(e.clientX, e.clientY, svg.getBoundingClientRect(), W, H);
		const a = (Math.atan2(cy - y, x - cx) * 180) / Math.PI;
		deg = Math.round((a + 360) % 360);
	}
	/** @param {PointerEvent} e */
	function down(e) {
		dragging = true;
		/** @type {Element} */ (e.currentTarget).setPointerCapture(e.pointerId);
		setFromPointer(e);
	}
	/** @param {PointerEvent} e */
	function move(e) {
		if (dragging) setFromPointer(e);
	}
	/** @param {KeyboardEvent} e */
	function key(e) {
		const stepBy = e.shiftKey ? 15 : 1;
		if (e.key === 'ArrowRight' || e.key === 'ArrowUp') deg = (deg + stepBy) % 360;
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') deg = (deg - stepBy + 360) % 360;
		else return;
		e.preventDefault();
	}

	/** @param {number} v */
	const fmt = (v) => formatNumber(Math.abs(v) < 1e-12 ? 0 : v, 3);
</script>

<div class="viz-body">
	<svg
		bind:this={svg}
		class="viz-svg"
		class:uc-narrow={!showWave}
		viewBox="0 0 {W} {H}"
		role="img"
		aria-label="Unit circle at θ = {deg} degrees: cos θ = {fmt(c)}, sin θ = {fmt(s)}"
	>
		<!-- axes and circle -->
		<line x1={cx - R - 30} x2={cx + R + 30} y1={cy} y2={cy} stroke="var(--axis)" />
		<line x1={cx} x2={cx} y1={cy - R - 30} y2={cy + R + 30} stroke="var(--axis)" />
		<line x1={cx + R} x2={cx + R} y1={cy - R - 40} y2={cy + R + 40} stroke="var(--grid)" stroke-dasharray="3 4" />
		<circle {cx} {cy} r={R} fill="none" stroke="var(--axis)" stroke-width="1.5" />
		<text class="svg-muted" font-size="11" x={cx + R + 4} y={cy + 14} fill="var(--muted)">1</text>
		<text class="svg-muted" font-size="11" x={cx - R - 14} y={cy + 14} fill="var(--muted)">−1</text>
		<text class="svg-muted" font-size="11" x={cx + 4} y={cy - R - 4} fill="var(--muted)">1</text>

		<!-- angle -->
		<path d={arc} fill="none" stroke="var(--accent)" stroke-width="2" />
		<text class="svg-label" font-size="13" x={cx + 30 * Math.cos(th / 2) + 2} y={cy - 30 * Math.sin(th / 2) + 4} fill="var(--accent)">θ</text>

		<!-- tan: along the tangent line x = 1 -->
		{#if tanOk}
			<line x1={cx} y1={cy} x2={cx + R} y2={tanY} stroke="var(--c3)" stroke-width="1" stroke-dasharray="4 4" />
			<line x1={cx + R} y1={cy} x2={cx + R} y2={tanY} stroke="var(--c3)" stroke-width="4" stroke-linecap="round" />
		{/if}
		<!-- cos and sin as lengths -->
		<line x1={cx} y1={cy} x2={px} y2={cy} stroke="var(--c1)" stroke-width="5" stroke-linecap="round" />
		<line x1={px} y1={cy} x2={px} y2={py} stroke="var(--c2)" stroke-width="5" stroke-linecap="round" />
		<line x1={cx} y1={cy} x2={px} y2={py} stroke="var(--text)" stroke-width="2" />
		{#if Math.abs(c) > 0.15}
			<text class="svg-label" font-size="12" x={(cx + px) / 2} y={cy + (s >= 0 ? 16 : -8)} text-anchor="middle" fill="var(--c1)">cos</text>
		{/if}
		{#if Math.abs(s) > 0.15}
			<text class="svg-label" font-size="12" x={px + (c >= 0 ? 6 : -6)} y={(cy + py) / 2 + 4} text-anchor={c >= 0 ? 'start' : 'end'} fill="var(--c2)">sin</text>
		{/if}
		{#if tanOk && Math.abs(tanY - cy) > 14}
			<text class="svg-label" font-size="12" x={cx + R + 7} y={(cy + tanY) / 2 + 4} fill="var(--c3)">tan</text>
		{/if}

		{#if showWave}
			<line x1={WX0} x2={WX1 + 8} y1={cy} y2={cy} stroke="var(--axis)" />
			<line x1={WX0} x2={WX0} y1={cy - R - 10} y2={cy + R + 10} stroke="var(--axis)" />
			{#each waveTicks as tk (tk.label)}
				<line x1={wx(tk.a)} x2={wx(tk.a)} y1={cy - R} y2={cy + R} stroke="var(--grid)" />
				<text class="svg-muted" font-size="11" x={wx(tk.a)} y={cy + R + 22} text-anchor="middle" fill="var(--muted)">{tk.label}</text>
			{/each}
			<path d={wave} fill="none" stroke="var(--c2)" stroke-width="2" stroke-opacity="0.55" />
			<line x1={px} y1={py} x2={wx(th)} y2={py} stroke="var(--c2)" stroke-dasharray="3 4" />
			<line x1={wx(th)} y1={cy} x2={wx(th)} y2={py} stroke="var(--c2)" stroke-width="4" stroke-linecap="round" />
			<circle cx={wx(th)} cy={py} r="5" fill="var(--c2)" />
			<text class="svg-muted" font-size="12" x={WX1} y={cy - R - 6} text-anchor="end" fill="var(--muted)">y = sin θ</text>
		{/if}

		<!-- drag target: the whole circle area, plus the handle for keyboard users -->
		<circle
			{cx}
			{cy}
			r={R + 30}
			fill="transparent"
			style="cursor: grab; touch-action: none"
			role="presentation"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={() => (dragging = false)}
			onpointercancel={() => (dragging = false)}
		/>
		<circle
			cx={px}
			cy={py}
			r="8"
			fill="var(--accent)"
			stroke="var(--bg)"
			stroke-width="2"
			style="cursor: grab; touch-action: none"
			role="slider"
			tabindex="0"
			aria-label="Angle θ in degrees"
			aria-valuemin="0"
			aria-valuemax="359"
			aria-valuenow={deg}
			onpointerdown={down}
			onpointermove={move}
			onpointerup={() => (dragging = false)}
			onpointercancel={() => (dragging = false)}
			onkeydown={key}
		/>
	</svg>

	<div class="viz-controls">
		<Slider label="θ" min={0} max={359} step={1} bind:value={deg} unit="°" />
	</div>

	<div class="viz-readout">
		<span class="chip"><b>θ</b> {deg}° = {formatNumber(th, 3)} rad{piText ? ` = ${piText}` : ''}</span>
		<span class="chip" style:border-color="var(--c1)"><b style:color="var(--c1)">cos θ</b> {fmt(c)}</span>
		<span class="chip" style:border-color="var(--c2)"><b style:color="var(--c2)">sin θ</b> {fmt(s)}</span>
		<span class="chip" style:border-color="var(--c3)"><b style:color="var(--c3)">tan θ</b> {tanOk && Math.abs(t) < 1e9 ? fmt(t) : 'undefined'}</span>
	</div>
</div>

<style>
	.uc-narrow {
		max-width: 22rem;
		margin-inline: auto;
		display: block;
	}
</style>
