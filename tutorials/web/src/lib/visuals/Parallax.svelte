<!-- Stellar parallax: a nearby star seen from opposite sides of Earth's orbit shifts against distant background stars; p = 1/d arcseconds (angles drawn hugely exaggerated). -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { clamp } from './scale.js';
	import { parallax, NEARBY_STARS } from './skyviz.js';

	/** @type {{ distance?: number }} */
	let { distance = 4 } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 380;
	const SX = 300; // Sun
	const SY = 330;
	const AU = 100; // Sun–Earth distance on screen
	const BG = 44; // background star line
	const NEAR_Y = 250; // star at 1 pc (drawn, not to scale)
	const FAR_Y = 125; // star at 100 pc
	const MIN_LOG = 0;
	const MAX_LOG = 2;
	// Fixed pattern of faint background stars: [x, radius].
	const background = [[38, 1.4], [92, 2], [141, 1.2], [188, 1.7], [226, 1.1], [262, 2.2], [337, 1.3], [371, 1.8], [418, 1.2], [455, 2.1], [497, 1.4], [538, 1.8], [575, 1.2]];

	let logD = $state(untrack(() => Math.log10(clamp(distance, 1, 100))));
	/** @type {'jan' | 'jul'} */
	let side = $state('jan');
	let preset = $state('');
	/** @type {SVGSVGElement | undefined} */
	let svg = $state();

	let d = $derived(Math.pow(10, logD));
	let p = $derived(parallax(d));
	let starY = $derived(NEAR_Y + ((FAR_Y - NEAR_Y) * (logD - MIN_LOG)) / (MAX_LOG - MIN_LOG));

	const earths = { jan: { x: SX - AU, y: SY, label: 'Earth in January', colour: 'var(--c1)' }, jul: { x: SX + AU, y: SY, label: 'Earth in July', colour: 'var(--c2)' } };

	/** Where the sight line from an Earth position through the star meets the background. @param {{ x: number, y: number }} e */
	const apparent = (e) => {
		const t = (BG - e.y) / (starY - e.y);
		return { x: e.x + (SX - e.x) * t, y: BG };
	};
	let seen = $derived({ jan: apparent(earths.jan), jul: apparent(earths.jul) });
	let arc = $derived.by(() => {
		const r = 28;
		const a = Math.atan2(earths.jan.y - starY, earths.jan.x - SX);
		const mid = (a + Math.PI / 2) / 2;
		return { d: `M ${SX} ${starY + r} A ${r} ${r} 0 0 1 ${SX + r * Math.cos(a)} ${starY + r * Math.sin(a)}`, lx: SX + (r + 10) * Math.cos(mid), ly: starY + (r + 10) * Math.sin(mid) + 4 };
	});

	/** @param {number} v */
	const pcText = (v) => `${formatNumber(Math.pow(10, v), 3)} pc`;

	/** @param {Event} e */
	const choose = (e) => {
		const pc = Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value);
		if (pc > 0) logD = Math.log10(pc);
		preset = '';
	};

	// Drag the star up (farther) or down (nearer).
	let dragging = false;
	/** @param {PointerEvent} e */
	const setFromPointer = (e) => {
		const box = /** @type {SVGSVGElement} */ (svg).getBoundingClientRect();
		const y = ((e.clientY - box.top) * H) / box.height;
		logD = clamp(MIN_LOG + ((y - NEAR_Y) * (MAX_LOG - MIN_LOG)) / (FAR_Y - NEAR_Y), MIN_LOG, MAX_LOG);
	};
	/** @param {PointerEvent} e */
	const down = (e) => {
		dragging = true;
		/** @type {Element} */ (e.currentTarget).setPointerCapture(e.pointerId);
		setFromPointer(e);
	};
	/** @param {PointerEvent} e */
	const move = (e) => dragging && setFromPointer(e);
	/** @param {KeyboardEvent} e */
	const key = (e) => {
		const steps = /** @type {Record<string, number>} */ ({ ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02, PageUp: 0.2, PageDown: -0.2 });
		if (!(e.key in steps)) return;
		e.preventDefault();
		logD = clamp(logD + steps[e.key], MIN_LOG, MAX_LOG);
	};
</script>

<div class="viz-body">
	<svg bind:this={svg} class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Parallax of a star {formatNumber(d, 3)} parsecs away: {formatNumber(p.arcsec, 3)} arcseconds">
		<defs>
			<radialGradient id="{uid}-sun">
				<stop offset="0%" stop-color="#fff2b0" />
				<stop offset="100%" stop-color="#f2a93a" />
			</radialGradient>
		</defs>

		<!-- distant background stars -->
		<rect x="0" y={BG - 26} width={W} height="46" rx="6" fill="#0d1730" />
		{#each background as [x, r] (x)}
			<circle cx={x} cy={BG - 6 + (x % 13)} {r} fill="#dfe6ff" fill-opacity="0.7" />
		{/each}
		<text class="svg-muted" x="8" y={BG + 36}>distant background stars (so far away they don't shift)</text>

		<!-- sight lines -->
		{#each /** @type {const} */ (['jan', 'jul']) as k (k)}
			{@const e = earths[k]}
			{@const s = seen[k]}
			<g opacity={side === k ? 1 : 0.3}>
				<line x1={e.x} y1={e.y} x2={SX} y2={starY} stroke={e.colour} stroke-width="1.8" />
				<line x1={SX} y1={starY} x2={s.x} y2={s.y} stroke={e.colour} stroke-width="1.5" stroke-dasharray="5 4" />
				<circle cx={s.x} cy={s.y} r="6" fill={side === k ? '#ffd27a' : 'none'} stroke={e.colour} stroke-width="2" />
			</g>
		{/each}
		<line x1={SX} y1={SY} x2={SX} y2={starY} stroke="var(--axis)" stroke-dasharray="2 4" />
		<path d={arc.d} fill="none" stroke="var(--accent)" stroke-width="2" />
		<text class="svg-label" x={arc.lx} y={arc.ly} text-anchor="middle" font-weight="700" style="fill: var(--accent)">p</text>
		<text class="svg-muted" x={SX + 8} y={(SY + starY) / 2}>d = {formatNumber(d, 3)} pc</text>

		<!-- orbit, Sun, Earth -->
		<ellipse cx={SX} cy={SY} rx={AU} ry="20" fill="none" stroke="var(--axis)" stroke-dasharray="3 5" />
		<circle cx={SX} cy={SY} r="12" fill="url(#{uid}-sun)" />
		<text class="svg-muted" x={SX} y={SY + 34} text-anchor="middle">Sun · 1 AU = Earth's orbit radius</text>
		{#each /** @type {const} */ (['jan', 'jul']) as k (k)}
			{@const e = earths[k]}
			<g role="button" tabindex="0" aria-label="Look from {e.label}" style="cursor: pointer" onclick={() => (side = k)} onkeydown={(ev) => (ev.key === 'Enter' || ev.key === ' ') && (ev.preventDefault(), (side = k))}>
				<circle cx={e.x} cy={e.y} r="14" fill="transparent" />
				<circle cx={e.x} cy={e.y} r="7" fill="#4f95dd" stroke={side === k ? e.colour : 'none'} stroke-width="3" />
				<text class={side === k ? 'svg-label' : 'svg-muted'} x={e.x} y={e.y - 14} text-anchor="middle">{k === 'jan' ? 'January' : 'July'}</text>
			</g>
		{/each}

		<!-- the nearby star (drag it) -->
		<g
			role="slider"
			tabindex="0"
			aria-label="Nearby star: drag up for farther, down for nearer, or use the arrow keys"
			aria-valuemin={1}
			aria-valuemax={100}
			aria-valuenow={Math.round(d * 100) / 100}
			aria-valuetext="{formatNumber(d, 3)} parsecs"
			style="cursor: ns-resize; touch-action: none"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={() => (dragging = false)}
			onpointercancel={() => (dragging = false)}
			onkeydown={key}
		>
			<circle cx={SX} cy={starY} r="16" fill="transparent" />
			<circle cx={SX} cy={starY} r="7" fill="#ffd27a" stroke="#c98a1a" />
			<circle class="focus-ring" cx={SX} cy={starY} r="12" fill="none" stroke="var(--accent)" stroke-width="2" />
		</g>
		<text class="svg-label" x={SX + 14} y={starY - 6}>nearby star ↕</text>
		<text class="svg-muted" x={W - 8} y={BG + 36} text-anchor="end">angles hugely exaggerated — not to scale</text>
	</svg>

	<div class="viz-controls">
		<Slider label="distance" min={MIN_LOG} max={MAX_LOG} step={0.005} bind:value={logD} format={pcText} />
		<button class="viz-btn" type="button" onclick={() => (side = side === 'jan' ? 'jul' : 'jan')}>Move Earth to {side === 'jan' ? 'July' : 'January'}</button>
		<select class="viz-select" bind:value={preset} onchange={choose} aria-label="Jump to a real star">
			<option value="">Jump to a real star…</option>
			{#each NEARBY_STARS as s (s.name)}
				<option value={String(s.pc)}>{s.name} ({s.pc} pc)</option>
			{/each}
		</select>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>distance</b> {formatNumber(d, 3)} pc = {formatNumber(p.lightYears, 3)} light-years</span>
		<span class="chip"><b>parallax p = 1/d</b> {formatNumber(p.arcsec, 3)}″{p.arcsec < 0.1 ? ` (${formatNumber(p.mas, 3)} mas)` : ''}</span>
		<span class="chip"><b>yearly back-and-forth</b> 2p = {formatNumber(2 * p.arcsec, 3)}″</span>
	</div>
	<p class="viz-note">Real parallaxes are tiny: even the nearest star, Proxima Centauri (1.30 pc), shifts by only 0.77″, about the size of a coin seen from 6 km away. 1 parsec is the distance at which p = 1″; 1 pc = 3.26 light-years.</p>
</div>

<style>
	.focus-ring {
		opacity: 0;
	}
	g[role='slider']:focus-visible,
	g[role='button']:focus-visible {
		outline: none;
	}
	g[role='slider']:focus-visible .focus-ring {
		opacity: 1;
	}
	g[role='button']:focus-visible circle:nth-child(2) {
		stroke: var(--accent);
	}
	.viz-note {
		color: var(--muted);
		font-size: 0.85em;
		margin: 0.4em 0 0;
	}
</style>
