<!-- A powers-of-ten zoom from 10⁻¹⁵ m to 10²⁷ m: objects drawn to scale as circles, plus a ruler marking where each one sits. -->
<script>
	import Slider from './Slider.svelte';
	import { formatNumber, superscript } from '#lib/expr.js';
	import { linear, clamp, seriesColor } from './scale.js';

	/** @type {{ start?: number }} */
	let { start = 0 } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 360;
	const CX = 300;
	const CY = 135;
	const TOP_H = 268;
	const UNIT_PX = 160; // a thing of size 10^p m is this many px across
	const MIN_P = -15;
	const MAX_P = 27;

	/** Sizes in metres (diameters, or distances where named). */
	const OBJECTS = [
		{ name: 'proton', size: 1.7e-15 },
		{ name: 'atom', size: 1e-10 },
		{ name: 'virus', size: 1e-7 },
		{ name: 'cell', size: 1e-5 },
		{ name: 'human', size: 1.7 },
		{ name: 'Earth', size: 1.27e7 },
		{ name: 'Sun', size: 1.39e9 },
		{ name: 'Earth–Sun distance', size: 1.5e11 },
		{ name: 'solar system', size: 1e13 },
		{ name: 'light-year', size: 9.46e15 },
		{ name: 'Milky Way', size: 1e21 },
		{ name: 'observable universe', size: 8.8e26 }
	].map((o, i) => ({ ...o, log: Math.log10(o.size), colour: seriesColor(i) }));

	let p = $derived(clamp(start, MIN_P, MAX_P));

	let drawn = $derived(
		OBJECTS.map((o) => ({ ...o, d: UNIT_PX * Math.pow(10, o.log - p) }))
			.filter((o) => o.d >= 1.5 && o.d < 6000)
			.reverse()
	);
	let enclosing = $derived(drawn.filter((o) => o.d > TOP_H - 20).at(-1));
	let nearest = $derived(OBJECTS.reduce((best, o) => (Math.abs(o.log - p) < Math.abs(best.log - p) ? o : best)));

	let barP = $derived(Math.floor(p));
	let barPx = $derived(UNIT_PX * Math.pow(10, barP - p));

	const rx = linear([MIN_P, MAX_P], [30, 570]);
	const rulerTicks = Array.from({ length: 15 }, (_, i) => MIN_P + i * 3);

	/** @param {number} n */
	const tenTo = (n) => `10${superscript(n)} m`;

	/** @param {number} by */
	function zoom(by) {
		start = clamp(Math.round((p + by) * 100) / 100, MIN_P, MAX_P);
	}
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Scale of the universe at about {tenTo(Math.round(p))}; nearest object: {nearest.name}">
		<defs>
			<clipPath id="{uid}-clip"><rect x="0" y="0" width={W} height={TOP_H} /></clipPath>
		</defs>
		<rect x="0" y="0" width={W} height={TOP_H} fill="var(--panel)" />
		<g clip-path="url(#{uid}-clip)">
			{#each drawn as o (o.name)}
				<circle cx={CX} cy={CY} r={o.d / 2} fill={o.colour} fill-opacity="0.16" stroke={o.colour} stroke-width="2" />
				{#if o.d >= 6 && o.d <= TOP_H - 20}
					<text class="svg-label" x={CX} y={CY - o.d / 2 - 6} text-anchor="middle">{o.name}</text>
				{/if}
			{/each}
		</g>
		{#if enclosing}
			<text class="svg-muted" x="12" y="20">inside the {enclosing.name} circle (too big to fit)</text>
		{/if}
		<line x1="16" y1={TOP_H - 16} x2={16 + barPx} y2={TOP_H - 16} stroke="var(--text)" stroke-width="3" />
		<text class="svg-label" x="16" y={TOP_H - 24}>{tenTo(barP)}</text>

		<!-- ruler of every object -->
		<line x1={rx(MIN_P)} y1="312" x2={rx(MAX_P)} y2="312" stroke="var(--axis)" stroke-width="1.5" />
		{#each rulerTicks as t (t)}
			<line x1={rx(t)} y1="308" x2={rx(t)} y2="316" stroke="var(--axis)" />
			<text class="svg-muted" x={rx(t)} y="350" text-anchor="middle">10{superscript(t)}</text>
		{/each}
		{#each OBJECTS as o, i (o.name)}
			<circle cx={rx(o.log)} cy="312" r="3.5" fill={o.colour} />
			<text class="svg-muted" x={rx(o.log)} y={i % 2 ? 334 : 298} text-anchor="middle">{o.name === 'observable universe' ? 'universe' : o.name === 'Earth–Sun distance' ? 'Earth–Sun' : o.name}</text>
		{/each}
		<polygon points="{rx(p) - 6},{TOP_H + 2} {rx(p) + 6},{TOP_H + 2} {rx(p)},{TOP_H + 12}" fill="var(--accent)" />
		<line x1={rx(p)} y1={TOP_H + 10} x2={rx(p)} y2="318" stroke="var(--accent)" stroke-width="2" />
	</svg>

	<div class="viz-controls">
		<button class="viz-btn" onclick={() => zoom(-1)} disabled={p <= MIN_P}>Zoom in ×10</button>
		<Slider label="size" min={MIN_P} max={MAX_P} step={0.05} bind:value={start} format={(v) => `${formatNumber(Math.pow(10, v), 2)} m`} />
		<button class="viz-btn" onclick={() => zoom(1)} disabled={p >= MAX_P}>Zoom out ×10</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>scale bar</b> {tenTo(barP)}</span>
		<span class="chip"><b>nearest</b> {nearest.name}, {formatNumber(nearest.size)} m</span>
		<span class="chip"><b>one slider step of 1</b> = ×10</span>
	</div>
</div>
