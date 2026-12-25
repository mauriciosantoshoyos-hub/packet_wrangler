<!-- Seasons: Earth circles the Sun with its 23.4° tilt fixed in space; for a day and latitude it shows the noon Sun's height, the day length and each hemisphere's season. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { clamp } from './scale.js';
	import { solarDeclination, noonAltitude, dayLength, seasonOf, dayToDate, clock12, SEASON_DAYS, OBLIQUITY } from './skyviz.js';

	/** @type {{ day?: number, latitude?: number }} */
	let { day = 172, latitude = 40 } = $props();

	const uid = $props.id();
	const W = 690;
	const H = 340;
	// orbit panel (seen slightly from above)
	const SX = 225;
	const SY = 165;
	const OA = 150;
	const OB = 72;
	const ER = 15;
	const AXIS = 30;
	// noon-Sun panel
	const GX = 472;
	const GW = 196;
	const GY = 205;
	const OX = GX + GW / 2;
	const ARC = 82;
	// day-length bar
	const BY = 268;
	const BH = 16;
	const SUN = '#f6c445';
	const NIGHT = '#1b2540';
	const DAYS_PER_SECOND = 30;

	let d = $state(untrack(() => clamp(Math.round(day), 1, 365)));
	let lat = $state(untrack(() => clamp(latitude, -90, 90)));
	let playing = $state(false);
	/** @type {SVGSVGElement | undefined} */
	let svg = $state();

	let dec = $derived(solarDeclination(d));
	let alt = $derived(noonAltitude(lat, dec));
	let hours = $derived(dayLength(lat, dec));
	let sunNorth = $derived(dec > lat);

	/** Orbit angle (anticlockwise seen from above): the June solstice puts Earth left of the Sun, where its north pole leans sunward. @param {number} dd */
	const orbitAngle = (dd) => Math.PI + (2 * Math.PI * (dd - SEASON_DAYS.juneSolstice)) / 365.25;
	/** @param {number} dd */
	const orbitXY = (dd) => ({ x: SX + OA * Math.cos(orbitAngle(dd)), y: SY - OB * Math.sin(orbitAngle(dd)) });

	let earth = $derived(orbitXY(d));
	let nightTurn = $derived((Math.atan2(earth.y - SY, earth.x - SX) * 180) / Math.PI);
	const tilt = (OBLIQUITY * Math.PI) / 180;
	let axisTop = $derived({ x: earth.x + AXIS * Math.sin(tilt), y: earth.y - AXIS * Math.cos(tilt) });
	let axisBottom = $derived({ x: earth.x - AXIS * Math.sin(tilt), y: earth.y + AXIS * Math.cos(tilt) });

	const marks = [
		{ t: 'Jun solstice', dd: SEASON_DAYS.juneSolstice, dx: 0, dy: 44, anchor: 'middle' },
		{ t: 'Sep equinox', dd: SEASON_DAYS.septemberEquinox, dx: 0, dy: 34, anchor: 'middle' },
		{ t: 'Dec solstice', dd: SEASON_DAYS.decemberSolstice, dx: 0, dy: 44, anchor: 'middle' },
		{ t: 'Mar equinox', dd: SEASON_DAYS.marchEquinox, dx: 0, dy: -24, anchor: 'middle' }
	].map((m) => ({ ...m, ...orbitXY(m.dd) }));

	// Noon panel: the Sun on a quarter-circle above the horizon, toward the south (or north) as it really is.
	let sunDir = $derived(sunNorth ? -1 : 1);
	let sunPos = $derived({ x: OX + sunDir * ARC * Math.cos((alt * Math.PI) / 180), y: GY - ARC * Math.sin((alt * Math.PI) / 180) });
	let anglePath = $derived.by(() => {
		const r = 30;
		const a = Math.max(0, Math.min(90, alt));
		const end = { x: OX + sunDir * r * Math.cos((a * Math.PI) / 180), y: GY - r * Math.sin((a * Math.PI) / 180) };
		return `M ${OX + sunDir * r} ${GY} A ${r} ${r} 0 0 ${sunDir > 0 ? 0 : 1} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
	});

	let dayStart = $derived(GX + (GW * (12 - hours / 2)) / 24);
	let dayWidth = $derived((GW * hours) / 24);

	/** @param {number} v */
	const latText = (v) => (Math.round(v) === 0 ? '0° (equator)' : `${formatNumber(Math.abs(v), 3)}° ${v > 0 ? 'N' : 'S'}`);
	/** @param {number} h */
	const hm = (h) => {
		const m = Math.round(h * 60);
		return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
	};

	$effect(() => {
		if (!playing) return;
		let raf = 0;
		let last = performance.now();
		let acc = d;
		/** @param {number} ms */
		const tick = (ms) => {
			const dt = Math.min(0.05, (ms - last) / 1000);
			last = ms;
			acc = acc + dt * DAYS_PER_SECOND;
			if (acc >= 366) acc -= 365;
			d = Math.floor(acc);
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});

	// Drag Earth around its orbit.
	let dragging = false;
	/** @param {PointerEvent} e */
	const setFromPointer = (e) => {
		const box = /** @type {SVGSVGElement} */ (svg).getBoundingClientRect();
		const x = ((e.clientX - box.left) * W) / box.width;
		const y = ((e.clientY - box.top) * H) / box.height;
		const a = Math.atan2(-(y - SY) / OB, (x - SX) / OA);
		const frac = ((((a - Math.PI) / (2 * Math.PI)) % 1) + 1) % 1;
		d = ((Math.round(SEASON_DAYS.juneSolstice + frac * 365.25) - 1) % 365) + 1;
	};
	/** @param {PointerEvent} e */
	const down = (e) => {
		dragging = true;
		playing = false;
		/** @type {Element} */ (e.currentTarget).setPointerCapture(e.pointerId);
		setFromPointer(e);
	};
	/** @param {PointerEvent} e */
	const move = (e) => dragging && setFromPointer(e);
	/** @param {KeyboardEvent} e */
	const key = (e) => {
		const steps = /** @type {Record<string, number>} */ ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 30, PageDown: -30 });
		if (!(e.key in steps)) return;
		e.preventDefault();
		d = ((((d - 1 + steps[e.key]) % 365) + 365) % 365) + 1;
	};
</script>

<div class="viz-body">
	<svg bind:this={svg} class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="{dayToDate(d)} at {latText(lat)}: noon Sun {formatNumber(alt, 2)}° high, {hm(hours)} of daylight">
		<defs>
			<radialGradient id="{uid}-sun">
				<stop offset="0%" stop-color="#fff2b0" />
				<stop offset="60%" stop-color={SUN} />
				<stop offset="100%" stop-color="#e88a1a" />
			</radialGradient>
		</defs>

		<!-- Orbit (the back half is drawn before the Sun, the front half after) -->
		<ellipse cx={SX} cy={SY} rx={OA} ry={OB} fill="none" stroke="var(--axis)" stroke-dasharray="3 5" />
		{#each marks as m (m.t)}
			<circle cx={m.x} cy={m.y} r="2.5" fill="var(--muted)" />
			<text class="svg-muted" x={m.x + m.dx} y={m.y + m.dy} text-anchor={m.anchor}>{m.t}</text>
		{/each}
		<circle cx={SX} cy={SY} r="24" fill="url(#{uid}-sun)" />
		<text class="svg-muted" x={SX} y={SY + 40} text-anchor="middle">Sun</text>

		<g
			role="slider"
			tabindex="0"
			aria-label="Earth's place in its orbit: drag it, or use the arrow keys"
			aria-valuemin={1}
			aria-valuemax={365}
			aria-valuenow={d}
			aria-valuetext={dayToDate(d)}
			style="cursor: grab; touch-action: none"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={() => (dragging = false)}
			onpointercancel={() => (dragging = false)}
			onkeydown={key}
		>
			<circle cx={earth.x} cy={earth.y} r={ER + 12} fill="transparent" />
			<circle cx={earth.x} cy={earth.y} r={ER} fill="#4f95dd" />
			<!-- night side: the half facing away from the Sun -->
			<path d="M 0 {-ER} A {ER} {ER} 0 0 1 0 {ER} Z" fill="#0d1a33" fill-opacity="0.75" transform="translate({earth.x} {earth.y}) rotate({nightTurn})" />
			<line x1={axisBottom.x} y1={axisBottom.y} x2={axisTop.x} y2={axisTop.y} stroke="var(--text)" stroke-width="2" />
			<circle class="focus-ring" cx={earth.x} cy={earth.y} r={ER + 6} fill="none" stroke="var(--accent)" stroke-width="2" />
		</g>
		<text class="svg-label" x={axisTop.x + 3} y={axisTop.y - 3} font-size="11">N</text>
		<text class="svg-muted" x={SX} y={H - 8} text-anchor="middle">the axis always leans the same way in space — drag Earth</text>

		<!-- Noon Sun at this latitude -->
		<line x1={GX - 10} y1="18" x2={GX - 10} y2={H - 18} stroke="var(--grid)" />
		<text class="svg-label" x={OX} y="30" text-anchor="middle" font-weight="700">Noon Sun at {latText(lat)}</text>
		<rect x={GX} y="44" width={GW} height={GY - 44} rx="4" fill={alt > 0 ? '#9cc9ef' : NIGHT} />
		<rect x={GX} y={GY} width={GW} height="12" fill="#6b8e4e" />
		<path d="M {OX - ARC} {GY} A {ARC} {ARC} 0 0 1 {OX + ARC} {GY}" fill="none" stroke="rgba(0,0,0,0.25)" stroke-dasharray="2 4" />
		{#if alt > 0}
			<line x1={OX} y1={GY} x2={sunPos.x} y2={sunPos.y} stroke="#7a5a00" stroke-width="1.5" />
			<path d={anglePath} fill="none" stroke="#7a5a00" stroke-width="1.5" />
			<circle cx={sunPos.x} cy={sunPos.y} r="11" fill={SUN} stroke="#e88a1a" />
			<text x={OX + sunDir * 40} y={GY - 8} text-anchor={sunDir > 0 ? 'start' : 'end'} font-size="13" font-weight="700" style="fill: #1b2230">{formatNumber(alt, 3)}°</text>
		{:else}
			<text x={OX} y={GY - 70} text-anchor="middle" font-size="13" style="fill: #e6eaf2">Sun below the horizon all day</text>
			<text x={OX} y={GY - 52} text-anchor="middle" font-size="11.5" style="fill: #9aa4b6">polar night</text>
		{/if}
		<circle cx={OX} cy={GY - 5} r="4" fill="#222" />
		<text x={GX + 6} y={GY + 10} font-size="10.5" font-weight="700" style="fill: #fff">N</text>
		<text x={GX + GW - 6} y={GY + 10} font-size="10.5" font-weight="700" text-anchor="end" style="fill: #fff">S</text>

		<!-- Day length: one day, midnight to midnight -->
		<rect x={GX} y={BY} width={GW} height={BH} fill={NIGHT} rx="3" />
		<rect x={dayStart} y={BY} width={dayWidth} height={BH} fill={SUN} />
		{#each [0, 6, 12, 18, 24] as h (h)}
			<line x1={GX + (GW * h) / 24} y1={BY + BH} x2={GX + (GW * h) / 24} y2={BY + BH + 4} stroke="var(--axis)" />
			<text class="svg-muted" x={GX + (GW * h) / 24} y={BY + BH + 15} text-anchor="middle" font-size="10">{h === 12 ? 'noon' : h === 6 ? '6 am' : h === 18 ? '6 pm' : '12 am'}</text>
		{/each}
		<text class="svg-muted" x={OX} y={BY - 6} text-anchor="middle">daylight: {hm(hours)}</text>
	</svg>

	<div class="viz-controls">
		<Slider label="day of year" min={1} max={365} step={1} bind:value={d} format={(v) => dayToDate(v)} />
		<Slider label="latitude" min={-90} max={90} step={1} bind:value={lat} format={latText} />
		<button class="viz-btn" type="button" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play a year'}</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>date</b> {dayToDate(d)}</span>
		<span class="chip"><b>Sun's declination</b> {formatNumber(dec, 3)}°</span>
		<span class="chip"><b>noon altitude</b> {alt > 0 ? `${formatNumber(alt, 3)}° (to the ${Math.abs(dec - lat) < 0.05 ? 'zenith' : sunNorth ? 'north' : 'south'})` : 'below horizon'}</span>
		<span class="chip"><b>daylight</b> {hours >= 24 ? '24 h (midnight sun)' : hours <= 0 ? '0 h (polar night)' : hm(hours)}</span>
		{#if hours > 0 && hours < 24}
			<span class="chip"><b>sunrise · sunset</b> {clock12(12 - hours / 2)} · {clock12(12 + hours / 2)} sun time</span>
		{/if}
		<span class="chip"><b>north</b> {seasonOf(d, true)}</span>
		<span class="chip"><b>south</b> {seasonOf(d, false)}</span>
	</div>
	<p class="viz-note">Seasons come from the tilt, not distance (Earth is actually closest to the Sun in early January). Noon altitude = 90° − |latitude − declination|. Day length ignores refraction, which adds a few minutes.</p>
</div>

<style>
	.focus-ring {
		opacity: 0;
	}
	g[role='slider']:focus-visible {
		outline: none;
	}
	g[role='slider']:focus-visible .focus-ring {
		opacity: 1;
	}
	.viz-note {
		color: var(--muted);
		font-size: 0.85em;
		margin: 0.4em 0 0;
	}
</style>
