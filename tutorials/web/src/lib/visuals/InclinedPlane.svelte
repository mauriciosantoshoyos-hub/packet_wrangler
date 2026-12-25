<!-- A block on a slope with its free-body diagram (weight, normal force, friction); says whether it slides and how fast it speeds up. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { incline, G_EARTH } from './physviz.js';

	/** @type {{ angle?: number, m?: number, mu?: number }} */
	let { angle = 30, m = 2, mu = 0.3 } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 360;
	const CX = 470; // the slope's right-angle corner
	const YB = 290; // ground line
	const LEN = 300; // slope length in px
	const PX_PER_M = 60;
	const F0 = 0.66; // where the block starts, as a fraction up the slope
	const FMIN = 0.13;
	const ARROW = 70; // px for the weight; other forces in proportion
	const BW = 50;
	const BH = 34;

	let elapsed = $state(0);
	let playing = $state(false);

	let f = $derived(incline(angle, m, mu, G_EARTH));
	let th = $derived((angle * Math.PI) / 180);
	let A = $derived({ x: CX - LEN * Math.cos(th), y: YB });
	let top = $derived({ x: CX, y: YB - LEN * Math.sin(th) });
	let u = $derived({ x: Math.cos(th), y: -Math.sin(th) }); // up the slope
	let n = $derived({ x: -Math.sin(th), y: -Math.cos(th) }); // out of the surface

	let travelled = $derived(Math.min(0.5 * f.accel * elapsed * elapsed * PX_PER_M, (F0 - FMIN) * LEN));
	let along = $derived(F0 * LEN - travelled);
	let C = $derived({ x: A.x + u.x * along + (n.x * BH) / 2, y: A.y + u.y * along + (n.y * BH) / 2 });

	let k = $derived(ARROW / f.weight); // px per newton
	/** @param {{ x: number, y: number }} d @param {number} len */
	const tip = (d, len) => ({ x: C.x + d.x * len, y: C.y + d.y * len });
	let wTip = $derived(tip({ x: 0, y: 1 }, ARROW));
	let nTip = $derived(tip(n, f.normal * k));
	let fTip = $derived(tip(u, f.friction * k));
	let alongTip = $derived(tip({ x: -u.x, y: -u.y }, f.along * k));
	let intoTip = $derived(tip({ x: -n.x, y: -n.y }, f.normal * k));

	let arc = $derived.by(() => {
		const r = 42;
		return `M ${A.x + r} ${A.y} A ${r} ${r} 0 0 0 ${A.x + r * Math.cos(th)} ${A.y - r * Math.sin(th)}`;
	});

	// Put the block back whenever the setup changes.
	$effect(() => {
		void angle;
		void m;
		void mu;
		untrack(() => {
			elapsed = 0;
			playing = false;
		});
	});

	$effect(() => {
		if (!playing) return;
		let raf = 0;
		let last = performance.now();
		/** @param {number} ms */
		const step = (ms) => {
			elapsed += Math.min(0.05, (ms - last) / 1000);
			last = ms;
			if (0.5 * f.accel * elapsed * elapsed * PX_PER_M >= (F0 - FMIN) * LEN) {
				playing = false;
				return;
			}
			raf = requestAnimationFrame(step);
		};
		raf = requestAnimationFrame(step);
		return () => cancelAnimationFrame(raf);
	});

	function letGo() {
		if (elapsed > 0) {
			elapsed = 0;
			playing = false;
		} else {
			playing = true;
		}
	}
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Block on a {angle} degree slope: it {f.slides ? 'slides' : 'stays put'}">
		<defs>
			{#each [['w', 'var(--c1)'], ['n', 'var(--c2)'], ['f', 'var(--c3)'], ['m', 'var(--muted)']] as [key, c] (key)}
				<marker id="{uid}-{key}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
					<path d="M0 0 L10 5 L0 10 z" fill={c} />
				</marker>
			{/each}
		</defs>
		<line x1="20" y1={YB} x2={W - 20} y2={YB} stroke="var(--axis)" stroke-width="1.5" />
		<polygon points="{A.x},{A.y} {CX},{YB} {top.x},{top.y}" fill="var(--panel)" stroke="var(--axis)" stroke-width="2" />
		<path d={arc} fill="none" stroke="var(--muted)" />
		<text class="svg-muted" x={A.x + 10} y={YB + 18}>θ = {angle}°</text>

		<g transform="translate({C.x} {C.y}) rotate({-angle})">
			<rect x={-BW / 2} y={-BH / 2} width={BW} height={BH} rx="3" fill="var(--c4)" fill-opacity="0.85" stroke="var(--text)" />
		</g>

		<!-- weight split into along-slope and into-slope parts -->
		{#if angle > 0}
			<line x1={C.x} y1={C.y} x2={alongTip.x} y2={alongTip.y} stroke="var(--muted)" stroke-dasharray="4 3" stroke-width="1.5" marker-end="url(#{uid}-m)" />
			<text class="svg-muted" x={alongTip.x - 6} y={alongTip.y - 6} text-anchor="end">mg sin θ</text>
			<line x1={C.x} y1={C.y} x2={intoTip.x} y2={intoTip.y} stroke="var(--muted)" stroke-dasharray="4 3" stroke-width="1.5" marker-end="url(#{uid}-m)" />
		{/if}
		<line x1={C.x} y1={C.y} x2={wTip.x} y2={wTip.y} stroke="var(--c1)" stroke-width="3" marker-end="url(#{uid}-w)" />
		<text class="svg-label" x={wTip.x + 8} y={wTip.y} fill="var(--c1)">mg = {formatNumber(f.weight)} N</text>
		<line x1={C.x} y1={C.y} x2={nTip.x} y2={nTip.y} stroke="var(--c2)" stroke-width="3" marker-end="url(#{uid}-n)" />
		<text class="svg-label" x={nTip.x - 6} y={nTip.y - 6} text-anchor="end" fill="var(--c2)">N = {formatNumber(f.normal)} N</text>
		{#if f.friction * k > 2}
			<line x1={C.x} y1={C.y} x2={fTip.x} y2={fTip.y} stroke="var(--c3)" stroke-width="3" marker-end="url(#{uid}-f)" />
			<text class="svg-label" x={fTip.x + 8} y={fTip.y - 4} fill="var(--c3)">friction = {formatNumber(f.friction)} N</text>
		{/if}
		<circle cx={C.x} cy={C.y} r="3" fill="var(--text)" />

		<text class="svg-label" x="20" y="30" fill={f.slides ? 'var(--bad)' : 'var(--ok)'}>
			{f.slides ? `Slides: tan θ = ${formatNumber(Math.tan(th))} > μ` : `Stays put: tan θ = ${formatNumber(Math.tan(th))} ≤ μ`}
		</text>
		<text class="svg-muted" x="20" y="50">starts sliding above θ = arctan μ = {formatNumber(f.criticalDeg)}°</text>
	</svg>

	<div class="viz-controls">
		<Slider label="angle θ" min={0} max={60} step={1} bind:value={angle} unit="°" />
		<Slider label="mass m" min={0.5} max={10} step={0.5} bind:value={m} unit="kg" />
		<Slider label="friction μ" min={0} max={1} step={0.01} bind:value={mu} />
		<button class="viz-btn" onclick={letGo} disabled={!f.slides}>{elapsed > 0 ? 'Reset' : 'Let go'}</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>slides?</b> {f.slides ? 'yes' : 'no'}</span>
		<span class="chip"><b>a = g(sin θ − μ cos θ)</b> {f.slides ? `${formatNumber(f.accel)} m/s²` : '0 (held by static friction)'}</span>
		<span class="chip"><b>mg sin θ</b> {formatNumber(f.along)} N</span>
		<span class="chip"><b>max friction μN</b> {formatNumber(mu * f.normal)} N</span>
	</div>
</div>
