<!-- Gas particles in a box: temperature, particle count and a movable wall set the pressure (ideal gas law). -->
<script>
	import Slider from './Slider.svelte';
	import { clamp } from './scale.js';
	import { formatNumber } from '../expr.js';
	import { makeParticles, stepGas, relativePressure } from './lifeviz.js';

	/** @type {{ n?: number, temperature?: number }} */
	let { n = 40, temperature = 300 } = $props();

	const MAX_N = 150;
	const T_REF = 300;
	const BOX = { x: 30, y: 40, w: 440, h: 270 };
	const R = 5;

	// svelte-ignore state_referenced_locally
	const start = { n: clamp(Math.round(n), 5, MAX_N), t: clamp(temperature, 50, 1000), v: 100 };
	let count = $state(start.n);
	let kelvin = $state(start.t);
	let volume = $state(start.v);
	let running = $state(false);
	// Start moving only in the browser, and not at all if the reader asked for reduced motion.
	$effect(() => {
		if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) running = true;
	});
	// Always simulate the most particles we can show; only the first `count` are drawn.
	let particles = $state.raw(makeParticles(MAX_N, BOX.w, BOX.h, 110));

	let width = $derived((BOX.w * volume) / 100);
	let pressure = $derived(relativePressure({ n: count, t: kelvin, v: volume }, start));
	let shown = $derived(particles.slice(0, count));
	const GAUGE_MAX = 4;
	let gaugeH = $derived((clamp(pressure, 0, GAUGE_MAX) / GAUGE_MAX) * BOX.h);

	$effect(() => {
		if (!running) return;
		let id = 0;
		let last = performance.now();
		/** @param {number} now */
		const tick = (now) => {
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			particles = stepGas(particles, dt, Math.sqrt(kelvin / T_REF), width, BOX.h, R);
			id = requestAnimationFrame(tick);
		};
		id = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(id);
	});

	function reset() {
		count = start.n;
		kelvin = start.t;
		volume = start.v;
	}
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 600 360" role="img" aria-label="Gas in a box: pressure {formatNumber(pressure, 3)} times the start">
		<rect x={BOX.x} y={BOX.y} width={BOX.w} height={BOX.h} fill="none" stroke="var(--grid)" stroke-dasharray="4 4" />
		<rect x={BOX.x} y={BOX.y} width={width} height={BOX.h} fill="var(--panel)" stroke="var(--axis)" stroke-width="2" />
		{#each shown as p, i (i)}
			<circle cx={BOX.x + p.x} cy={BOX.y + p.y} r={R} fill="var(--c1)" />
		{/each}
		<line x1={BOX.x + width} y1={BOX.y - 6} x2={BOX.x + width} y2={BOX.y + BOX.h + 6} stroke="var(--accent)" stroke-width="6" stroke-linecap="round" />
		<text x={BOX.x + width} y={BOX.y - 12} text-anchor="middle" class="svg-muted">movable wall</text>
		<text x={BOX.x} y={BOX.y + BOX.h + 24} class="svg-muted">{count} particles · {kelvin} K · volume {volume}%</text>

		<rect x="530" y={BOX.y} width="40" height={BOX.h} fill="none" stroke="var(--axis)" />
		<rect x="530" y={BOX.y + BOX.h - gaugeH} width="40" height={gaugeH} fill={pressure > GAUGE_MAX ? 'var(--bad)' : 'var(--warn)'} fill-opacity="0.8" />
		{#each [1, 2, 3, 4] as k (k)}
			{@const y = BOX.y + BOX.h - (k / GAUGE_MAX) * BOX.h}
			<line x1="524" y1={y} x2="530" y2={y} stroke="var(--axis)" />
			<text x="520" y={y + 4} text-anchor="end" class="svg-muted">{k}×</text>
		{/each}
		<text x="550" y={BOX.y - 12} text-anchor="middle" class="svg-label">P</text>
		{#if pressure > GAUGE_MAX}
			<text x="550" y={BOX.y + 16} text-anchor="middle" class="svg-label">↑</text>
		{/if}
	</svg>
	<div class="viz-controls">
		<Slider label="Temperature" min={50} max={1000} step={10} bind:value={kelvin} unit="K" digits={4} />
		<Slider label="Volume" min={30} max={100} step={1} bind:value={volume} unit="%" />
		<Slider label="Particles" min={5} max={MAX_N} step={1} bind:value={count} />
		<button class="viz-btn" onclick={() => (running = !running)}>{running ? 'Pause' : 'Play'}</button>
		<button class="viz-btn" onclick={reset}>Reset</button>
	</div>
	<div class="viz-readout">
		<span class="chip"><b>Pressure</b> {formatNumber(pressure, 3)}× start</span>
		<span class="chip"><b>Typical speed</b> {formatNumber(Math.sqrt(kelvin / start.t), 3)}× start (∝ √T)</span>
		<span class="chip"><b>P ∝</b> N·T / V</span>
	</div>
</div>
