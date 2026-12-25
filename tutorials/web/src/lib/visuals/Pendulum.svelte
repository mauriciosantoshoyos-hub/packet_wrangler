<!-- A pendulum swung with the full equation θ″ = −(g/L) sin θ: the swing, θ(t) against the small-angle formula, the measured period vs 2π√(L/g), and kinetic/potential energy. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { linear } from './scale.js';
	import { simulatePendulum, measurePeriod, smallAnglePeriod, exactPendulumPeriod } from './waveviz.js';

	/** @type {{ length?: number, angle?: number, g?: number }} */
	let { length = 1, angle = 20, g = 9.81 } = $props();

	const W = 600;
	const H = 360;
	const DT = 0.002; // fixed RK4 step, s
	const PPM = 70; // px per metre
	const PX0 = 175; // pivot
	const PY0 = 175;
	const GL = 360; // θ(t) graph box
	const GR = 590;
	const GT = 30;
	const GB = 190;
	const BAR = 180; // energy bar full length, px

	let t = $state(0);
	let playing = $state(false);

	let th0 = $derived((angle * Math.PI) / 180);
	let t0 = $derived(smallAnglePeriod(length, g));
	let tMax = $derived(3 * exactPendulumPeriod(length, g, th0));
	let samples = $derived(simulatePendulum(length, g, th0, tMax, DT));
	let measured = $derived(measurePeriod(samples));
	let now = $derived(samples[Math.min(samples.length - 1, Math.round(t / DT))]);

	let gx = $derived(linear([0, tMax], [GL, GR]));
	let gy = $derived(linear([-angle * 1.15, angle * 1.15], [GB, GT]));
	const deg = (/** @type {number} */ r) => (r * 180) / Math.PI;

	let numeric = $derived.by(() => {
		const stride = Math.max(1, Math.floor(samples.length / 300));
		const pts = [];
		for (let i = 0; i < samples.length; i += stride) pts.push(`${gx(samples[i].t).toFixed(1)},${gy(deg(samples[i].theta)).toFixed(1)}`);
		return pts.join(' ');
	});
	let simple = $derived(
		Array.from({ length: 301 }, (_, i) => {
			const tt = (tMax * i) / 300;
			return `${gx(tt).toFixed(1)},${gy(angle * Math.cos((2 * Math.PI * tt) / t0)).toFixed(1)}`;
		}).join(' ')
	);

	let lpx = $derived(length * PPM);
	let bob = $derived({ x: PX0 + lpx * Math.sin(now.theta), y: PY0 + lpx * Math.cos(now.theta) });
	let rest = $derived({ x: PX0 + lpx * Math.sin(th0), y: PY0 + lpx * Math.cos(th0) });

	// Energy per kilogram: KE = ½L²ω², PE = gL(1 − cos θ).
	let e0 = $derived(g * length * (1 - Math.cos(th0)));
	let ke = $derived(0.5 * length * length * now.omega * now.omega);
	let pe = $derived(g * length * (1 - Math.cos(now.theta)));
	let diff = $derived(((measured - t0) / t0) * 100);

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
			t = next >= tMax ? next - tMax : next;
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Pendulum {length} m long released at {angle} degrees, period {formatNumber(measured)} seconds">
		<!-- the pendulum -->
		<line x1={PX0} y1={PY0} x2={PX0} y2={PY0 + lpx + 18} stroke="var(--muted)" stroke-dasharray="3 4" />
		<line x1={PX0} y1={PY0} x2={rest.x} y2={rest.y} stroke="var(--muted)" stroke-opacity="0.5" stroke-dasharray="2 4" />
		<circle cx={rest.x} cy={rest.y} r="10" fill="none" stroke="var(--muted)" stroke-opacity="0.6" stroke-dasharray="2 3" />
		<path d="M {PX0} {PY0 + 28} A 28 28 0 {angle > 180 ? 1 : 0} 0 {PX0 + 28 * Math.sin(th0)} {PY0 + 28 * Math.cos(th0)}" fill="none" stroke="var(--warn)" stroke-width="1.5" />
		<text class="svg-muted" x={PX0 + 34 * Math.sin(th0 / 2) + 4} y={PY0 + 34 * Math.cos(th0 / 2) + 14} style="fill: var(--warn)">θ₀</text>
		<line x1={PX0} y1={PY0} x2={bob.x} y2={bob.y} stroke="var(--text)" stroke-width="2" />
		<circle cx={PX0} cy={PY0} r="5" fill="var(--panel)" stroke="var(--text)" stroke-width="2" />
		<circle cx={bob.x} cy={bob.y} r="11" fill="var(--c1)" stroke="var(--text)" stroke-width="1.5" />
		<line x1="20" y1={H - 18} x2={20 + PPM} y2={H - 18} stroke="var(--text)" stroke-width="2" />
		<text class="svg-muted" x={20 + PPM / 2} y={H - 24} text-anchor="middle">1 m</text>

		<!-- θ(t): full equation vs the small-angle formula -->
		<line x1={GL} y1={gy(0)} x2={GR} y2={gy(0)} stroke="var(--axis)" />
		<line x1={GL} y1={GT} x2={GL} y2={GB} stroke="var(--axis)" />
		<text class="svg-muted" x={GL - 4} y={gy(angle) + 4} text-anchor="end">{formatNumber(angle)}°</text>
		<text class="svg-muted" x={GL - 4} y={gy(-angle) + 4} text-anchor="end">−{formatNumber(angle)}°</text>
		<text class="svg-muted" x={GL + 4} y={GT - 10}>θ(t)</text>
		<text class="svg-muted" x={GR} y={GB + 14} text-anchor="end">t = {formatNumber(tMax, 3)} s</text>
		<polyline points={simple} fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="5 4" />
		<polyline points={numeric} fill="none" stroke="var(--c1)" stroke-width="2.5" />
		<circle cx={gx(now.t)} cy={gy(deg(now.theta))} r="5" fill="var(--c1)" />
		<line x1={GL + 4} y1={GB + 30} x2={GL + 26} y2={GB + 30} stroke="var(--c1)" stroke-width="2.5" />
		<text class="svg-muted" x={GL + 30} y={GB + 34}>full equation (RK4)</text>
		<line x1={GL + 4} y1={GB + 46} x2={GL + 26} y2={GB + 46} stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="5 4" />
		<text class="svg-muted" x={GL + 30} y={GB + 50}>small-angle θ₀ cos(2πt/T₀)</text>

		<!-- energy per kg -->
		{#each [['KE', ke, 'var(--c1)'], ['PE', pe, 'var(--c2)'], ['total', ke + pe, 'var(--accent)']] as [name, val, col], i (name)}
			{@const y = 268 + i * 26}
			<text class="svg-muted" x={GL + 36} y={y + 13} text-anchor="end">{name}</text>
			<rect x={GL + 42} {y} width={BAR} height="16" fill="none" stroke="var(--grid)" />
			<rect x={GL + 42} {y} width={e0 > 0 ? Math.min(BAR, (BAR * Number(val)) / e0) : 0} height="16" fill={String(col)} />
		{/each}
	</svg>

	<div class="viz-controls">
		<Slider label="length L" min={0.3} max={2.2} step={0.05} bind:value={length} unit="m" />
		<Slider label="release angle θ₀" min={1} max={170} step={1} bind:value={angle} unit="°" />
		<Slider label="g" min={1} max={25} step={0.01} bind:value={g} unit="m/s²" />
		<button class="viz-btn" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
		<button class="viz-btn" onclick={() => (t = 0)}>Release again</button>
	</div>

	<div class="viz-readout">
		<span class="chip" style="color: var(--c1)"><b>period, full equation</b> {formatNumber(measured, 4)} s</span>
		<span class="chip"><b>small-angle T₀ = 2π√(L/g)</b> {formatNumber(t0, 4)} s</span>
		<span class="chip" style="color: var(--warn)"><b>difference</b> {diff >= 0 ? '+' : ''}{formatNumber(diff, 2)}%</span>
		<span class="chip"><b>θ</b> {formatNumber(deg(now.theta), 3)}°</span>
		<span class="chip"><b>speed</b> {formatNumber(length * Math.abs(now.omega), 3)} m/s</span>
	</div>
</div>
