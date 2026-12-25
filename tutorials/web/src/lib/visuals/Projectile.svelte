<!-- A projectile launched at a set speed and angle (no air resistance): animated path, velocity components, range, peak and flight time. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { linear, ticks } from './scale.js';
	import { projectile, projectileAt } from './physviz.js';

	/** @type {{ speed?: number, angle?: number, g?: number }} */
	let { speed = 20, angle = 45, g = 9.81 } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 360;
	const L = 52;
	const R = 20;
	const T = 18;
	const B = 40;

	let t = $state(0);
	let playing = $state(false);
	let autoplay = $state(true);

	let flight = $derived(projectile(speed, angle, g));
	// Fixed axes for a given speed and g (the 45° range), so changing the angle compares paths.
	let span = $derived(((speed * speed) / g) * 1.06);
	let ppm = $derived(Math.min((W - L - R) / span, (H - T - B) / (span * 0.53)));
	let sx = $derived(linear([0, 1], [L, L + ppm]));
	let sy = $derived(linear([0, 1], [H - B, H - B - ppm]));
	let xTicks = $derived(ticks(0, (W - L - R) / ppm, 6));
	let yTicks = $derived(ticks(0, (H - T - B) / ppm, 4));
	// Play the flight in about 3 seconds at most.
	let rate = $derived(Math.max(1, flight.time / 3));

	/** @param {number} upTo seconds */
	function pathTo(upTo) {
		const n = 80;
		const end = Math.max(0, Math.min(upTo, flight.time));
		return Array.from({ length: n + 1 }, (_, i) => {
			const p = projectileAt(speed, angle, g, (end * i) / n);
			return `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)} ${sy(Math.max(0, p.y)).toFixed(1)}`;
		}).join(' ');
	}

	let full = $derived(pathTo(flight.time));
	let trail = $derived(pathTo(t));
	let now = $derived(projectileAt(speed, angle, g, Math.min(t, flight.time)));
	let ball = $derived({ x: sx(now.x), y: sy(Math.max(0, now.y)) });
	let vk = $derived(60 / Math.max(speed, 1e-9)); // px per m/s

	// Restart the flight whenever the launch changes.
	$effect(() => {
		void speed;
		void angle;
		void g;
		untrack(() => {
			t = 0;
			playing = autoplay;
		});
	});

	$effect(() => {
		autoplay = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		untrack(() => (playing = autoplay));
	});

	$effect(() => {
		if (!playing) return;
		let raf = 0;
		let last = performance.now();
		/** @param {number} ms */
		const tick = (ms) => {
			const dt = Math.min(0.05, (ms - last) / 1000);
			last = ms;
			const next = t + dt * rate;
			if (next >= flight.time) {
				t = flight.time;
				playing = false;
				return;
			}
			t = next;
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});

	function launch() {
		if (playing) {
			playing = false;
			return;
		}
		if (t >= flight.time) t = 0;
		playing = true;
	}
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Projectile path for {speed} m/s at {angle} degrees">
		<defs>
			{#each [['x', 'var(--c1)'], ['y', 'var(--c2)'], ['v', 'var(--accent)']] as [k, c] (k)}
				<marker id="{uid}-{k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
					<path d="M0 0 L10 5 L0 10 z" fill={c} />
				</marker>
			{/each}
		</defs>
		{#each xTicks as v (v)}
			<line x1={sx(v)} y1={T} x2={sx(v)} y2={H - B} stroke="var(--grid)" />
			<text class="svg-muted" x={sx(v)} y={H - B + 16} text-anchor="middle">{formatNumber(v)}</text>
		{/each}
		{#each yTicks as v (v)}
			<line x1={L} y1={sy(v)} x2={W - R} y2={sy(v)} stroke="var(--grid)" />
			<text class="svg-muted" x={L - 6} y={sy(v) + 4} text-anchor="end">{formatNumber(v)}</text>
		{/each}
		<line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="var(--axis)" stroke-width="1.5" />
		<line x1={L} y1={T} x2={L} y2={H - B} stroke="var(--axis)" stroke-width="1.5" />
		<text class="svg-muted" x={W - R} y={H - 6} text-anchor="end">distance (m)</text>
		<text class="svg-muted" x={L + 4} y={T + 10}>height (m)</text>

		<!-- peak and range markers -->
		<line x1={L} y1={sy(flight.peak)} x2={sx(flight.range / 2)} y2={sy(flight.peak)} stroke="var(--muted)" stroke-dasharray="3 4" />
		<text class="svg-muted" x={sx(flight.range / 2)} y={sy(flight.peak) - 6} text-anchor="middle">peak {formatNumber(flight.peak)} m</text>
		<circle cx={sx(flight.range)} cy={H - B} r="4" fill="var(--muted)" />

		<path d={full} fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 5" />
		<path d={trail} fill="none" stroke="var(--accent)" stroke-width="2.5" />

		{#if now.vx * vk > 3}
			<line x1={ball.x} y1={ball.y} x2={ball.x + now.vx * vk} y2={ball.y} stroke="var(--c1)" stroke-width="2" marker-end="url(#{uid}-x)" />
		{/if}
		{#if Math.abs(now.vy * vk) > 3}
			<line x1={ball.x} y1={ball.y} x2={ball.x} y2={ball.y - now.vy * vk} stroke="var(--c2)" stroke-width="2" marker-end="url(#{uid}-y)" />
		{/if}
		<line x1={ball.x} y1={ball.y} x2={ball.x + now.vx * vk} y2={ball.y - now.vy * vk} stroke="var(--accent)" stroke-width="2.5" marker-end="url(#{uid}-v)" />
		<circle cx={ball.x} cy={ball.y} r="7" fill="var(--text)" />
	</svg>

	<div class="viz-controls">
		<Slider label="speed" min={1} max={50} step={0.5} bind:value={speed} unit="m/s" />
		<Slider label="angle" min={0} max={90} step={1} bind:value={angle} unit="°" />
		<Slider label="g" min={1} max={25} step={0.01} bind:value={g} unit="m/s²" />
		<button class="viz-btn" onclick={launch}>{playing ? 'Pause' : t >= flight.time && t > 0 ? 'Launch again' : 'Launch'}</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>range</b> {formatNumber(flight.range)} m</span>
		<span class="chip"><b>peak</b> {formatNumber(flight.peak)} m</span>
		<span class="chip"><b>flight time</b> {formatNumber(flight.time)} s</span>
		<span class="chip"><b>t</b> {formatNumber(t)} s</span>
		<span class="chip" style="color: var(--c1)"><b>vx</b> {formatNumber(now.vx)} m/s</span>
		<span class="chip" style="color: var(--c2)"><b>vy</b> {formatNumber(now.vy)} m/s</span>
		{#if rate > 1.05}<span class="chip"><b>playback</b> ×{formatNumber(rate, 2)}</span>{/if}
	</div>
</div>
