<!-- A mass on a spring with optional damping: the moving mass, its x(t) graph, period, damping regime and energy bars. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { linear, clamp } from './scale.js';
	import { simulateOscillator, oscRegime } from './physviz.js';

	/** @type {{ m?: number, k?: number, damping?: number, amplitude?: number, showEnergy?: boolean }} */
	let { m = 1, k = 10, damping = 0, amplitude = 1, showEnergy = true } = $props();

	const W = 600;
	const H = 360;
	const DT = 0.005;
	const WALL = 40;
	const EQ = 270;
	const PX_PER_M = 52;
	const GT = 150;
	const GB = 330;
	const GL = 50;

	let t = $state(0);
	let playing = $state(false);

	let params = $derived({ m, k, b: damping });
	let info = $derived(oscRegime(params));
	let period = $derived((2 * Math.PI) / info.omega0);
	let tMax = $derived(clamp(4 * period, 4, 30));
	let samples = $derived(simulateOscillator(params, amplitude, tMax, DT));
	let now = $derived(samples[Math.min(samples.length - 1, Math.round(t / DT))]);

	let gr = $derived(showEnergy ? 480 : W - 20);
	let gx = $derived(linear([0, tMax], [GL, gr]));
	let gy = $derived(linear([-amplitude * 1.15, amplitude * 1.15], [GB, GT]));

	/** @param {number} upTo seconds */
	function curve(upTo) {
		const last = Math.min(samples.length - 1, Math.round(upTo / DT));
		const stride = Math.max(1, Math.floor(samples.length / 400));
		const pts = [];
		for (let i = 0; i <= last; i += stride) pts.push(`${gx(samples[i].t).toFixed(1)},${gy(samples[i].x).toFixed(1)}`);
		pts.push(`${gx(samples[last].t).toFixed(1)},${gy(samples[last].x).toFixed(1)}`);
		return pts.join(' ');
	}
	let fullCurve = $derived(curve(tMax));
	let trail = $derived(curve(t));

	/** Upper decay envelope A·e^(−bt/2m), drawn only when underdamped. */
	let envelope = $derived.by(() => {
		if (info.regime !== 'underdamped') return '';
		return Array.from({ length: 61 }, (_, i) => {
			const tt = (tMax * i) / 60;
			return `${gx(tt).toFixed(1)},${gy(amplitude * Math.exp((-damping * tt) / (2 * m))).toFixed(1)}`;
		}).join(' ');
	});

	let massX = $derived(EQ + now.x * PX_PER_M);
	let spring = $derived.by(() => {
		const end = massX - 22;
		const n = 14;
		const pts = [`M ${WALL} 70`, `L ${WALL + 10} 70`];
		const len = end - WALL - 20;
		for (let i = 0; i < n; i++) pts.push(`L ${WALL + 10 + (len * (i + 0.5)) / n} ${i % 2 ? 80 : 60}`);
		pts.push(`L ${end - 10} 70`, `L ${end} 70`);
		return pts.join(' ');
	});

	let e0 = $derived(0.5 * k * amplitude * amplitude);
	let ke = $derived(0.5 * m * now.v * now.v);
	let pe = $derived(0.5 * k * now.x * now.x);
	const BAR_H = 170;

	const regimeName = /** @type {Record<string, string>} */ ({
		undamped: 'no damping',
		underdamped: 'underdamped',
		critical: 'critically damped',
		overdamped: 'overdamped'
	});

	// Start again from the release whenever the setup changes.
	$effect(() => {
		void samples;
		untrack(() => (t = 0));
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
			const next = t + dt;
			t = next >= tMax ? 0 : next;
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Mass on a spring, {regimeName[info.regime]}, with its position over time">
		<!-- the spring and mass -->
		<line x1={WALL} y1="28" x2={WALL} y2="112" stroke="var(--axis)" stroke-width="4" />
		<line x1={WALL} y1="96" x2={W - 20} y2="96" stroke="var(--axis)" stroke-width="1.5" />
		<line x1={EQ} y1="24" x2={EQ} y2="104" stroke="var(--muted)" stroke-dasharray="3 4" />
		<text class="svg-muted" x={EQ} y="18" text-anchor="middle">x = 0</text>
		<path d={spring} fill="none" stroke="var(--c3)" stroke-width="2" />
		<rect x={massX - 22} y="48" width="44" height="44" rx="4" fill="var(--c1)" />
		<text class="svg-label" x={massX} y="75" text-anchor="middle" fill="var(--bg)">{formatNumber(m, 2)} kg</text>

		<!-- the graph -->
		<line x1={GL} y1={gy(0)} x2={gr} y2={gy(0)} stroke="var(--axis)" />
		<line x1={GL} y1={GT} x2={GL} y2={GB} stroke="var(--axis)" />
		<text class="svg-muted" x={GL - 6} y={gy(amplitude) + 4} text-anchor="end">+A</text>
		<text class="svg-muted" x={GL - 6} y={gy(-amplitude) + 4} text-anchor="end">−A</text>
		<line x1={GL} y1={gy(amplitude)} x2={gr} y2={gy(amplitude)} stroke="var(--grid)" />
		<line x1={GL} y1={gy(-amplitude)} x2={gr} y2={gy(-amplitude)} stroke="var(--grid)" />
		<text class="svg-muted" x={GL + 4} y={GT - 6}>x(t)</text>
		<text class="svg-muted" x={gr} y={GB + 18} text-anchor="end">t = {formatNumber(tMax, 2)} s</text>
		<text class="svg-muted" x={GL} y={GB + 18}>0</text>
		{#if envelope}
			<polyline points={envelope} fill="none" stroke="var(--warn)" stroke-dasharray="4 4" />
		{/if}
		<polyline points={fullCurve} fill="none" stroke="var(--muted)" stroke-opacity="0.5" stroke-width="1.5" />
		<polyline points={trail} fill="none" stroke="var(--c1)" stroke-width="2.5" />
		<circle cx={gx(now.t)} cy={gy(now.x)} r="5" fill="var(--c1)" />

		{#if showEnergy}
			{@const bars = [['KE', ke, 'var(--c1)'], ['PE', pe, 'var(--c2)'], ['total', ke + pe, 'var(--accent)']]}
			<text class="svg-muted" x="545" y={GT - 6} text-anchor="middle">energy</text>
			{#each bars as [name, val, col], i (name)}
				{@const h = e0 > 0 ? (BAR_H * Number(val)) / e0 : 0}
				<rect x={500 + i * 30} y={GB - h} width="22" height={h} fill={String(col)} />
				<rect x={500 + i * 30} y={GB - BAR_H} width="22" height={BAR_H} fill="none" stroke="var(--grid)" />
				<text class="svg-muted" x={511 + i * 30} y={GB + 18} text-anchor="middle">{name}</text>
			{/each}
		{/if}
	</svg>

	<div class="viz-controls">
		<Slider label="mass m" min={0.1} max={5} step={0.1} bind:value={m} unit="kg" />
		<Slider label="spring k" min={1} max={50} step={0.5} bind:value={k} unit="N/m" />
		<Slider label="damping b" min={0} max={20} step={0.1} bind:value={damping} unit="kg/s" />
		<Slider label="amplitude A" min={0.1} max={2} step={0.1} bind:value={amplitude} unit="m" />
		<button class="viz-btn" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
		<button class="viz-btn" onclick={() => (t = 0)}>Release again</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>ω₀ = √(k/m)</b> {formatNumber(info.omega0)} rad/s</span>
		<span class="chip"><b>period 2π/ω₀</b> {formatNumber(period)} s</span>
		{#if info.regime === 'underdamped'}
			<span class="chip"><b>damped period</b> {formatNumber((2 * Math.PI) / info.omegaD)} s</span>
		{/if}
		<span class="chip"><b>damping ratio ζ</b> {formatNumber(info.zeta)}</span>
		<span class="chip"><b>regime</b> {regimeName[info.regime]}</span>
		<span class="chip"><b>x</b> {formatNumber(now.x)} m</span>
	</div>
</div>
