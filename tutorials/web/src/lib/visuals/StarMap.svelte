<!-- The night sky as a dome for an observer at a chosen latitude and sidereal time: bright stars, constellation figures, horizon, celestial pole, equator and ecliptic. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { clamp } from './scale.js';
	import { temperatureToRgb } from './physviz.js';
	import { STARS, CONSTELLATIONS, equatorialToHorizontal, domeXY, eclipticToEquatorial, clipToHorizon, starRadius, formatHM } from './skyviz.js';

	/** @type {{ latitude?: number, time?: number, showEcliptic?: boolean, showGrid?: boolean }} */
	let { latitude = 40, time = 6, showEcliptic = true, showGrid = true } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 450;
	const CX = 300;
	const CY = 222;
	const R = 190;
	const HOURS_PER_SECOND = 1.5;
	const LABEL_MAG = 1.3; // name every star at least this bright

	let lat = $state(untrack(() => clamp(latitude, -90, 90)));
	let lst = $state(untrack(() => (((time % 24) + 24) % 24)));
	let ecliptic = $state(untrack(() => showEcliptic));
	let grid = $state(untrack(() => showGrid));
	let playing = $state(false);
	let reduceMotion = $state(false);
	/** @type {string | null} */
	let picked = $state(null);
	/** @type {SVGSVGElement | undefined} */
	let svg = $state();

	/** Dome point in SVG coordinates. @param {{ alt: number, az: number }} h */
	const at = (h) => {
		const p = domeXY(h.alt, h.az, R);
		return { x: CX + p.x, y: CY + p.y };
	};
	/** Visible part of a curve given as RA/Dec samples, as an SVG path. @param {{ ra: number, dec: number }[]} eq */
	const curve = (eq) =>
		clipToHorizon(eq.map((q) => equatorialToHorizontal(q.ra, q.dec, lat, lst)))
			.map((run) => run.map((h, i) => { const p = at(h); return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }).join(' '))
			.join(' ');

	const equatorEq = Array.from({ length: 145 }, (_, i) => ({ ra: (i / 144) * 24, dec: 0 }));
	const eclipticEq = Array.from({ length: 145 }, (_, i) => eclipticToEquatorial((i / 144) * 360));

	let sky = $derived(
		STARS.map((s) => {
			const h = equatorialToHorizontal(s.ra, s.dec, lat, lst);
			return { ...s, ...h, ...at(h), r: starRadius(s.mag), colour: temperatureToRgb(s.temp) };
		})
	);
	let byId = $derived(new Map(sky.map((s) => [s.id, s])));
	let visible = $derived(sky.filter((s) => s.alt >= 0));

	let figures = $derived(
		CONSTELLATIONS.map((c) => {
			const segs = c.lines.map(([a, b]) => [byId.get(a), byId.get(b)]).filter(([a, b]) => a && b && a.alt >= 0 && b.alt >= 0);
			const members = [...new Set(c.lines.flat())].map((id) => byId.get(id)).filter((s) => s && s.alt >= 0);
			const n = members.length || 1;
			const label = { x: members.reduce((t, s) => t + (s?.x ?? 0), 0) / n, y: members.reduce((t, s) => t + (s?.y ?? 0), 0) / n };
			return { name: c.name, segs: /** @type {[any, any][]} */ (segs), label, shown: members.length >= 2 };
		})
	);

	let equatorPath = $derived(curve(equatorEq));
	let eclipticPath = $derived(curve(eclipticEq));
	let poles = $derived(
		[
			{ name: 'north celestial pole', ...equatorialToHorizontal(0, 90, lat, lst) },
			{ name: 'south celestial pole', ...equatorialToHorizontal(0, -90, lat, lst) }
		]
			.filter((p) => p.alt >= 0)
			.map((p) => ({ ...p, ...at(p) }))
	);
	// Name the brightest stars first and skip any name that would overlap one already placed.
	let labels = $derived(
		visible
			.filter((s) => s.mag <= LABEL_MAG || s.id === 'polaris' || s.id === picked)
			.sort((a, b) => (a.id === picked ? -1 : b.id === picked ? 1 : a.mag - b.mag))
			.reduce((/** @type {{ id: string, name: string, x: number, y: number, w: number }[]} */ placed, s) => {
				const box = { id: s.id, name: s.name, x: s.x + s.r + 3, y: s.y + 4, w: s.name.length * 6.2 };
				const clash = placed.some((q) => box.x < q.x + q.w && q.x < box.x + box.w && Math.abs(box.y - q.y) < 12);
				return clash ? placed : [...placed, box];
			}, [])
	);
	let polaris = $derived(byId.get('polaris'));
	let pickedStar = $derived(picked ? byId.get(picked) : undefined);

	const rings = [30, 60].map((alt) => ({ alt, r: (R * (90 - alt)) / 90 }));
	const cardinals = [
		{ t: 'N', x: CX, y: CY - R - 10 },
		{ t: 'S', x: CX, y: CY + R + 22 },
		{ t: 'E', x: CX - R - 16, y: CY + 5 },
		{ t: 'W', x: CX + R + 16, y: CY + 5 }
	];

	/** @param {number} v */
	const latText = (v) => (Math.round(v) === 0 ? '0° (equator)' : `${formatNumber(Math.abs(v), 3)}° ${v > 0 ? 'N' : 'S'}`);
	/** @param {number} az */
	const compass = (az) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8];

	$effect(() => {
		reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	});

	$effect(() => {
		if (!playing) return;
		let raf = 0;
		let last = performance.now();
		/** @param {number} ms */
		const tick = (ms) => {
			const dt = Math.min(0.05, (ms - last) / 1000);
			last = ms;
			lst = (lst + dt * HOURS_PER_SECOND) % 24;
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});

	// Drag sideways to turn the sky (right = later); a click without dragging picks the nearest star.
	/** @type {{ x: number, lst: number, moved: number } | null} */
	let drag = null;
	/** @param {PointerEvent} e */
	const svgPoint = (e) => {
		const box = /** @type {SVGSVGElement} */ (svg).getBoundingClientRect();
		return { x: ((e.clientX - box.left) * W) / box.width, y: ((e.clientY - box.top) * H) / box.height };
	};
	/** @param {PointerEvent} e */
	const down = (e) => {
		const p = svgPoint(e);
		drag = { x: p.x, lst, moved: 0 };
		/** @type {Element} */ (e.currentTarget).setPointerCapture(e.pointerId);
	};
	/** @param {PointerEvent} e */
	const move = (e) => {
		if (!drag) return;
		const dx = svgPoint(e).x - drag.x;
		drag = { ...drag, moved: Math.max(drag.moved, Math.abs(dx)) };
		if (drag.moved > 3) lst = (((drag.lst + (dx / W) * 12) % 24) + 24) % 24;
	};
	/** @param {PointerEvent} e */
	const up = (e) => {
		if (drag && drag.moved <= 3) {
			const p = svgPoint(e);
			const near = visible
				.map((s) => ({ id: s.id, d: Math.hypot(s.x - p.x, s.y - p.y) }))
				.sort((a, b) => a.d - b.d)[0];
			picked = near && near.d < 18 ? near.id : null;
		}
		drag = null;
	};
	/** @param {KeyboardEvent} e */
	const key = (e) => {
		const steps = /** @type {Record<string, number>} */ ({ ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25, PageUp: 2, PageDown: -2 });
		if (!(e.key in steps)) return;
		e.preventDefault();
		lst = (((lst + steps[e.key]) % 24) + 24) % 24;
	};
</script>

<div class="viz-body">
	<svg bind:this={svg} class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Sky dome at latitude {latText(lat)}, sidereal time {formatHM(lst)}, {visible.length} bright stars above the horizon">
		<defs>
			<radialGradient id="{uid}-sky">
				<stop offset="0%" stop-color="#071230" />
				<stop offset="100%" stop-color="#1a2d58" />
			</radialGradient>
			<clipPath id="{uid}-dome"><circle cx={CX} cy={CY} r={R} /></clipPath>
		</defs>

		<g
			role="slider"
			tabindex="0"
			aria-label="Sky: drag sideways or use the arrow keys to turn it; click a star for its name"
			aria-valuemin={0}
			aria-valuemax={24}
			aria-valuenow={Math.round(lst * 100) / 100}
			aria-valuetext="sidereal time {formatHM(lst)}"
			style="cursor: grab; touch-action: none; outline: none"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={up}
			onpointercancel={() => (drag = null)}
			onkeydown={key}
		>
			<circle class="dome" cx={CX} cy={CY} r={R} fill="url(#{uid}-sky)" />
			<g clip-path="url(#{uid}-dome)">
				{#if grid}
					{#each rings as ring (ring.alt)}
						<circle cx={CX} cy={CY} r={ring.r} fill="none" stroke="rgba(255,255,255,0.12)" stroke-dasharray="2 4" />
						<text x={CX + 3} y={CY - ring.r + 11} font-size="10" style="fill: rgba(255,255,255,0.4)">{ring.alt}°</text>
					{/each}
					<path d={equatorPath} fill="none" stroke="var(--c3)" stroke-width="1.5" stroke-dasharray="6 4" />
				{/if}
				{#if ecliptic}
					<path d={eclipticPath} fill="none" stroke="var(--c5)" stroke-width="1.5" stroke-dasharray="2 3" />
				{/if}

				{#each figures as f (f.name)}
					{#each f.segs as [a, b], i (i)}
						<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="rgba(150,180,255,0.45)" stroke-width="1" />
					{/each}
					{#if f.shown}
						<text x={f.label.x} y={f.label.y + 22} text-anchor="middle" font-size="10.5" font-style="italic" style="fill: rgba(170,195,255,0.75)">{f.name}</text>
					{/if}
				{/each}

				{#if grid}
					{#each poles as p (p.name)}
						<circle cx={p.x} cy={p.y} r="7" fill="none" stroke="var(--c3)" stroke-width="1.5" />
						<line x1={p.x - 10} y1={p.y} x2={p.x + 10} y2={p.y} stroke="var(--c3)" />
						<line x1={p.x} y1={p.y - 10} x2={p.x} y2={p.y + 10} stroke="var(--c3)" />
					{/each}
				{/if}

				{#each visible as s (s.id)}
					<circle cx={s.x} cy={s.y} r={s.r} fill={s.colour} stroke={s.id === picked ? 'var(--accent)' : 'none'} stroke-width="2" />
				{/each}
				<circle cx={CX} cy={CY} r="2" fill="rgba(255,255,255,0.5)" />
			</g>
			<circle cx={CX} cy={CY} r={R} fill="none" stroke="var(--axis)" stroke-width="2" />
			<!-- names sit outside the clip so a star on the horizon keeps its label -->
			{#each labels as l (l.id)}
				<text x={l.x} y={l.y} font-size="11" style="fill: rgba(255,255,255,0.9)" stroke="#0b1736" stroke-width="3" paint-order="stroke">{l.name}</text>
			{/each}
		</g>

		{#each cardinals as c (c.t)}
			<text class="svg-label" x={c.x} y={c.y} text-anchor="middle" font-weight="700">{c.t}</text>
		{/each}
		<g class="svg-muted" transform="translate(8 {H - 40})">
			{#if grid}
				<line x1="0" y1="0" x2="22" y2="0" stroke="var(--c3)" stroke-width="1.5" stroke-dasharray="6 4" />
				<text class="svg-muted" x="28" y="4">celestial equator · ⊕ pole</text>
			{/if}
			{#if ecliptic}
				<line x1="0" y1="18" x2="22" y2="18" stroke="var(--c5)" stroke-width="1.5" stroke-dasharray="2 3" />
				<text class="svg-muted" x="28" y="22">ecliptic (Sun's path)</text>
			{/if}
		</g>
	</svg>

	<div class="viz-controls">
		<Slider label="latitude" min={-90} max={90} step={1} bind:value={lat} format={latText} />
		<Slider label="sidereal time" min={0} max={24} step={0.05} bind:value={lst} format={formatHM} />
		<button class="viz-btn" type="button" onclick={() => (playing = !playing)} title={reduceMotion ? 'Your system asks for reduced motion' : ''}>{playing ? 'Pause' : 'Turn the sky'}</button>
		<button class="viz-btn" type="button" onclick={() => (ecliptic = !ecliptic)}>{ecliptic ? 'Hide ecliptic' : 'Show ecliptic'}</button>
		<button class="viz-btn" type="button" onclick={() => (grid = !grid)}>{grid ? 'Hide equator & pole' : 'Show equator & pole'}</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>latitude</b> {latText(lat)}</span>
		<span class="chip"><b>on the meridian</b> RA {formatHM(lst)}</span>
		{#if polaris && polaris.alt >= 0}
			<span class="chip"><b>Polaris altitude</b> {formatNumber(polaris.alt, 2)}° ≈ latitude</span>
		{:else}
			<span class="chip"><b>Polaris</b> below the horizon (southern sky)</span>
		{/if}
		<span class="chip"><b>stars up</b> {visible.length} of {STARS.length}</span>
		{#if pickedStar}
			<span class="chip"><b>{pickedStar.name}</b> alt {formatNumber(pickedStar.alt, 2)}°, az {Math.round(pickedStar.az)}° ({compass(pickedStar.az)}), mag {formatNumber(pickedStar.mag, 2)}</span>
		{:else}
			<span class="chip">Drag to turn the sky · click a star to name it</span>
		{/if}
	</div>
	<p class="viz-note">A star chart held overhead: zenith in the middle, horizon at the rim, so east is on the left. Sidereal time is "star time": at 6h, stars at right ascension 6h (Orion) cross the meridian due south.</p>
</div>

<style>
	.viz-note {
		color: var(--muted);
		font-size: 0.85em;
		margin: 0.4em 0 0;
	}
	g[role='slider']:focus-visible .dome {
		stroke: var(--accent);
		stroke-width: 3;
	}
</style>
