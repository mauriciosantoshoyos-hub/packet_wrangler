<!-- Hertzsprung–Russell diagram (main sequence, giants, supergiants, white dwarfs); a mass slider places a main-sequence star and gives its luminosity, temperature and lifetime. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber, superscript } from '#lib/expr.js';
	import { linear, clamp } from './scale.js';
	import { mainSequence, temperatureToRgb, spectralClass } from './physviz.js';

	/** @type {{ mass?: number }} */
	let { mass = 1 } = $props();

	const W = 600;
	const H = 380;
	const L = 62;
	const R = 18;
	const T = 34;
	const B = 46;
	const UNIVERSE_GYR = 13.8;

	let logM = $state(untrack(() => Math.log10(clamp(mass, 0.1, 50))));
	let m = $derived(Math.pow(10, logM));
	let star = $derived(mainSequence(m));
	let radius = $derived(Math.sqrt(star.luminosity) / Math.pow(star.temperature / 5772, 2));

	// Temperature rises to the LEFT, as on every HR diagram.
	const x = linear([Math.log10(45000), Math.log10(1700)], [L, W - R]);
	const y = linear([-4.5, 6.5], [H - B, T]);
	/** @param {number} kelvin @param {number} lum */
	const pt = (kelvin, lum) => ({ x: x(Math.log10(kelvin)), y: y(Math.log10(lum)) });

	const msPath = Array.from({ length: 41 }, (_, i) => {
		const s = mainSequence(Math.pow(10, -1 + (i / 40) * 1.75));
		const p = pt(s.temperature, s.luminosity);
		return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
	}).join(' ');

	/** A region as an ellipse in log space. @param {number} logT @param {number} logL @param {number} dT @param {number} dL */
	const region = (logT, logL, dT, dL) => ({
		cx: x(logT),
		cy: y(logL),
		rx: Math.abs(x(logT + dT) - x(logT)),
		ry: Math.abs(y(logL + dL) - y(logL))
	});
	const giants = region(Math.log10(4300), 2, 0.09, 1);
	const supergiants = region(Math.log10(9000), 5.2, 0.42, 0.6);
	const dwarfs = region(Math.log10(13000), -3, 0.2, 0.75);

	const tTicks = [40000, 20000, 10000, 6000, 4000, 3000, 2000];
	const lTicks = [-4, -2, 0, 2, 4, 6];
	const classes = [
		['O', 45000, 30000],
		['B', 30000, 10000],
		['A', 10000, 7500],
		['F', 7500, 6000],
		['G', 6000, 5200],
		['K', 5200, 3700],
		['M', 3700, 1700]
	].map(([c, hi, lo]) => ({ c: String(c), x0: x(Math.log10(Number(hi))), x1: x(Math.log10(Number(lo))), colour: temperatureToRgb(Math.sqrt(Number(hi) * Number(lo))) }));

	let here = $derived(pt(star.temperature, star.luminosity));
	let dotR = $derived(clamp(6 + 4 * Math.log10(radius), 3, 16));
	const sun = pt(5772, 1);
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Hertzsprung–Russell diagram with a {formatNumber(m, 2)} solar-mass main-sequence star">
		{#each classes as k (k.c)}
			<rect x={k.x0} y={T - 22} width={k.x1 - k.x0} height="16" fill={k.colour} />
			<text class="svg-label" x={(k.x0 + k.x1) / 2} y={T - 10} text-anchor="middle" fill="black">{k.c}</text>
		{/each}
		{#each tTicks as t (t)}
			<line x1={x(Math.log10(t))} y1={T} x2={x(Math.log10(t))} y2={H - B} stroke="var(--grid)" />
			<text class="svg-muted" x={x(Math.log10(t))} y={H - B + 16} text-anchor="middle">{formatNumber(t)}</text>
		{/each}
		{#each lTicks as l (l)}
			<line x1={L} y1={y(l)} x2={W - R} y2={y(l)} stroke="var(--grid)" />
			<text class="svg-muted" x={L - 6} y={y(l) + 4} text-anchor="end">10{superscript(l)}</text>
		{/each}
		<rect x={L} y={T} width={W - R - L} height={H - B - T} fill="none" stroke="var(--axis)" />
		<text class="svg-muted" x={(L + W - R) / 2} y={H - 8} text-anchor="middle">surface temperature (K) — hotter to the left</text>
		<text class="svg-muted" transform="translate(16 {(T + H - B) / 2}) rotate(-90)" text-anchor="middle">luminosity (Sun = 1)</text>

		<ellipse {...supergiants} fill="var(--c3)" fill-opacity="0.18" />
		<text class="svg-label" x={supergiants.cx} y={supergiants.cy + 4} text-anchor="middle">supergiants</text>
		<ellipse {...giants} fill="var(--c2)" fill-opacity="0.22" />
		<text class="svg-label" x={giants.cx} y={giants.cy + 4} text-anchor="middle">giants</text>
		<ellipse {...dwarfs} fill="var(--c4)" fill-opacity="0.22" />
		<text class="svg-label" x={dwarfs.cx} y={dwarfs.cy + dwarfs.ry + 14} text-anchor="middle">white dwarfs</text>
		<path d={msPath} fill="none" stroke="var(--c1)" stroke-opacity="0.3" stroke-width="16" stroke-linecap="round" />
		<text class="svg-label" x={x(Math.log10(9000))} y={y(0.6)} text-anchor="middle" transform="rotate(30 {x(Math.log10(9000))} {y(0.6)})">main sequence</text>

		<circle cx={sun.x} cy={sun.y} r="4" fill="none" stroke="var(--text)" />
		<circle cx={sun.x} cy={sun.y} r="1" fill="var(--text)" />
		<text class="svg-muted" x={sun.x + 8} y={sun.y + 16}>Sun</text>

		<circle cx={here.x} cy={here.y} r={dotR} fill={temperatureToRgb(star.temperature)} stroke="var(--text)" stroke-width="1.5" />
	</svg>

	<div class="viz-controls">
		<Slider label="mass" min={-1} max={Math.log10(50)} step={0.01} bind:value={logM} format={(v) => `${formatNumber(Math.pow(10, v), 2)} Suns`} />
	</div>

	<div class="viz-readout">
		<span class="chip"><b>luminosity</b> {formatNumber(star.luminosity)} × Sun</span>
		<span class="chip"><b>temperature</b> {formatNumber(star.temperature)} K</span>
		<span class="chip"><b>class</b> {spectralClass(star.temperature)}</span>
		<span class="chip"><b>radius</b> ≈ {formatNumber(radius)} × Sun</span>
		<span class="chip"><b>lifetime</b> {formatNumber(star.lifetimeGyr)} billion years{star.lifetimeGyr > UNIVERSE_GYR ? ' (longer than the universe has existed)' : ''}</span>
	</div>
	<p class="viz-note">Rough main-sequence rules: L ≈ M^3.5, T ≈ 5772 K × M^0.505, lifetime ≈ 10 Gyr × M^−2.5, radius from L = 4πR²σT⁴. Real stars differ, most at very low and very high mass.</p>
</div>

<style>
	.viz-note {
		color: var(--muted);
		font-size: 0.85em;
		margin: 0.4em 0 0;
	}
</style>
