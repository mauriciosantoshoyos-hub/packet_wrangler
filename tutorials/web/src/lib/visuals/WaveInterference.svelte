<!-- Interference: two wave sources in a ripple tank (crests, bright and dark lines, path difference at a probe) or light through a double slit (fringes and intensity, spacing λL/d). -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { wavelengthToRgb } from './physviz.js';
	import { pathDifference, twoSourceIntensity, hyperbolaY, fringeSpacing, doubleSlitIntensity, dimRgb } from './waveviz.js';

	/** @typedef {'two-source' | 'double-slit'} Mode */
	/** @type {{ mode?: Mode, wavelength?: number, separation?: number }} */
	let { mode = 'two-source', wavelength, separation } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 360;
	const MID = H / 2;

	// Each mode keeps its own values, since the units differ (cm for ripples; nm and mm for light).
	const start = untrack(() => ({ mode, wavelength, separation }));
	let rippleLambda = $state(start.mode === 'two-source' && start.wavelength ? start.wavelength : 2);
	let rippleD = $state(start.mode === 'two-source' && start.separation ? start.separation : 6);
	let lightNm = $state(start.mode === 'double-slit' && start.wavelength ? start.wavelength : 550);
	let slitMm = $state(start.mode === 'double-slit' && start.separation ? start.separation : 0.2);
	let screenM = $state(1);
	let probe = $state(0);
	let envelope = $state(false);
	let showLines = $state(true);
	let phase = $state(0);
	let playing = $state(false);

	// ── two sources (ripple tank), 10 px per cm ──
	const PX = 10;
	const SX = 50; // sources' x
	const SCREEN = 460; // the screen's x
	const XS = (SCREEN - SX) / PX; // source-to-screen distance in cm
	/** @param {number} x cm from the sources */
	const tx = (x) => SX + x * PX;
	/** @param {number} y cm above the middle */
	const ty = (y) => MID - y * PX;

	let crests = $derived.by(() => {
		const rMax = Math.hypot(SCREEN - SX, MID + (rippleD * PX) / 2);
		const step = rippleLambda * PX;
		return Array.from({ length: Math.ceil(rMax / step) + 1 }, (_, k) => (k + phase) * step).filter((r) => r > 0.5);
	});

	/** Bright (Δ = mλ) and dark (Δ = (m + ½)λ) lines, as SVG paths. */
	let lines = $derived.by(() => {
		const out = [];
		for (let k = -40; k <= 40; k++) {
			const delta = (k / 2) * rippleLambda;
			if (Math.abs(delta) >= rippleD * 0.999) continue;
			const pts = Array.from({ length: 41 }, (_, i) => {
				const x = (XS * i) / 40;
				return `${i ? 'L' : 'M'}${tx(x).toFixed(1)} ${ty(hyperbolaY(rippleD, delta, x)).toFixed(1)}`;
			});
			out.push({ k, bright: k % 2 === 0, d: pts.join(' ') });
		}
		return out;
	});

	let screenCurve = $derived.by(() => {
		const pts = [];
		for (let py = 10; py <= H - 10; py += 2) {
			const i = twoSourceIntensity(rippleD, rippleLambda, XS, (MID - py) / PX);
			pts.push(`${(SCREEN + 12 + i * 110).toFixed(1)},${py}`);
		}
		return pts.join(' ');
	});

	let probeInfo = $derived.by(() => {
		const r1 = Math.hypot(XS, probe - rippleD / 2);
		const r2 = Math.hypot(XS, probe + rippleD / 2);
		const delta = pathDifference(rippleD, XS, probe);
		const cycles = delta / rippleLambda;
		const off = Math.abs(cycles - Math.round(cycles));
		const kind = off < 0.1 ? 'bright: crest meets crest' : off > 0.4 ? 'dark: crest meets trough' : 'in between';
		return { r1, r2, delta, cycles, kind, deg: ((((cycles * 360) % 360) + 360) % 360) };
	});

	// ── double slit ──
	const BAR = 110; // barrier x in the sketch
	const STRIP = 320; // screen strip x
	const MM = 15; // px per mm on the screen
	let lam = $derived(lightNm * 1e-9);
	let dM = $derived(slitMm * 1e-3);
	let width = $derived(envelope ? dM / 5 : 0);
	let spacing = $derived(fringeSpacing(lam, screenM, dM));
	let light = $derived(wavelengthToRgb(lightNm) ?? 'rgb(255, 255, 255)');
	/** @param {number} mm height on the screen */
	const sy = (mm) => MID - mm * MM;

	let strip = $derived.by(() => {
		const out = [];
		for (let py = 20; py < H - 20; py += 1.5) {
			const yM = ((MID - py) / MM) * 1e-3;
			out.push({ py, c: dimRgb(light, doubleSlitIntensity(yM, lam, screenM, dM, width)) });
		}
		return out;
	});
	let graph = $derived.by(() => {
		const pts = [`${STRIP + 40},${H - 20}`];
		for (let py = H - 20; py >= 20; py -= 1) {
			const yM = ((MID - py) / MM) * 1e-3;
			pts.push(`${(STRIP + 40 + doubleSlitIntensity(yM, lam, screenM, dM, width) * 190).toFixed(1)},${py}`);
		}
		pts.push(`${STRIP + 40},20`);
		return pts.join(' ');
	});
	let orders = $derived(
		[-3, -2, -1, 0, 1, 2, 3].filter((m) => Math.abs(m * spacing * 1e3) * MM < MID - 24)
	);

	$effect(() => {
		playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	});

	$effect(() => {
		if (!playing || mode !== 'two-source') return;
		let raf = 0;
		let last = performance.now();
		/** @param {number} ms */
		const tick = (ms) => {
			const dt = Math.min(0.05, (ms - last) / 1000);
			last = ms;
			phase = (phase + dt * 0.8) % 1; // 0.8 wavelengths per second
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label={mode === 'two-source' ? `Two wave sources ${rippleD} cm apart, wavelength ${rippleLambda} cm` : `Double slit, ${lightNm} nm light, slits ${slitMm} mm apart`}>
		<defs>
			<clipPath id="{uid}-tank"><rect x={SX} y="0" width={SCREEN - SX} height={H} /></clipPath>
		</defs>
		{#if mode === 'two-source'}
			<g clip-path="url(#{uid}-tank)">
				{#each [rippleD / 2, -rippleD / 2] as s, i (i)}
					{#each crests as r (r)}
						<circle cx={SX} cy={ty(s)} {r} fill="none" stroke={i ? 'var(--c2)' : 'var(--c1)'} stroke-opacity="0.3" stroke-width="1.2" />
					{/each}
				{/each}
				{#if showLines}
					{#each lines as l (l.k)}
						<path d={l.d} fill="none" stroke={l.bright ? 'var(--warn)' : 'var(--muted)'} stroke-width={l.bright ? 2 : 1.5} stroke-dasharray={l.bright ? undefined : '5 4'} />
					{/each}
				{/if}
			</g>
			{#each [rippleD / 2, -rippleD / 2] as s, i (i)}
				<circle cx={SX} cy={ty(s)} r="5" fill={i ? 'var(--c2)' : 'var(--c1)'} />
				<text class="svg-label" x={SX - 10} y={ty(s) + 4} text-anchor="end">S{i + 1}</text>
			{/each}

			<!-- the screen and its intensity -->
			<line x1={SCREEN} y1="0" x2={SCREEN} y2={H} stroke="var(--axis)" stroke-width="3" />
			<line x1={SCREEN + 12} y1="10" x2={SCREEN + 12} y2={H - 10} stroke="var(--grid)" />
			<polyline points={screenCurve} fill="none" stroke="var(--warn)" stroke-width="2" />
			<text class="svg-muted" x={SCREEN + 14} y={H - 2}>intensity →</text>

			<!-- the probe: both path lengths to one point -->
			<line x1={SX} y1={ty(rippleD / 2)} x2={SCREEN} y2={ty(probe)} stroke="var(--c1)" stroke-width="1.5" stroke-dasharray="2 3" />
			<line x1={SX} y1={ty(-rippleD / 2)} x2={SCREEN} y2={ty(probe)} stroke="var(--c2)" stroke-width="1.5" stroke-dasharray="2 3" />
			<circle cx={SCREEN} cy={ty(probe)} r="6" fill="var(--text)" />
			<text class="svg-muted" x={SX + 4} y="14">10 px = 1 cm · solid gold: bright (Δr = mλ) · dashed: dark (Δr = (m + ½)λ)</text>
		{:else}
			<!-- incoming light, the slits, rays to the bright fringes (sketch, not to scale) -->
			{#each Array.from({ length: 6 }, (_, i) => 14 + i * 16) as x (x)}
				<line x1={x} y1="60" x2={x} y2={H - 60} stroke={light} stroke-width="3" />
			{/each}
			<text class="svg-muted" x="10" y="50">{formatNumber(lightNm, 3)} nm light</text>
			<rect x={BAR - 3} y="20" width="6" height={MID - 20 - 14} fill="var(--axis)" />
			<rect x={BAR - 3} y={MID - 8} width="6" height="16" fill="var(--axis)" />
			<rect x={BAR - 3} y={MID + 14} width="6" height={H - 20 - MID - 14} fill="var(--axis)" />
			<text class="svg-muted" x={BAR} y="14" text-anchor="middle">two slits, d = {formatNumber(slitMm)} mm</text>
			{#each orders as m (m)}
				<line x1={BAR} y1={MID - 11} x2={STRIP} y2={sy(m * spacing * 1e3)} stroke={light} stroke-opacity="0.8" />
				<line x1={BAR} y1={MID + 11} x2={STRIP} y2={sy(m * spacing * 1e3)} stroke={light} stroke-opacity="0.8" />
			{/each}
			<text class="svg-muted" x={(BAR + STRIP) / 2} y={H - 8} text-anchor="middle">L = {formatNumber(screenM)} m (not to scale)</text>

			{#each strip as s (s.py)}
				<rect x={STRIP} y={s.py} width="26" height="1.6" fill={s.c} />
			{/each}
			<rect x={STRIP} y="20" width="26" height={H - 40} fill="none" stroke="var(--axis)" />
			<text class="svg-muted" x={STRIP + 13} y="14" text-anchor="middle">screen</text>

			<line x1={STRIP + 40} y1="20" x2={STRIP + 40} y2={H - 20} stroke="var(--axis)" />
			<polygon points={graph} fill={light} fill-opacity="0.35" stroke="var(--text)" stroke-width="1.5" />
			<text class="svg-muted" x={STRIP + 230} y={H - 6} text-anchor="end">intensity →</text>
			{#each orders as m (m)}
				<text class="svg-muted" x={STRIP + 236} y={sy(m * spacing * 1e3) + 4}>m = {formatNumber(m)}</text>
			{/each}
			{#if orders.includes(1)}
				<line x1={STRIP - 8} y1={sy(0)} x2={STRIP - 8} y2={sy(spacing * 1e3)} stroke="var(--warn)" stroke-width="2.5" />
				<text class="svg-label" x={STRIP - 12} y={(sy(0) + sy(spacing * 1e3)) / 2 + 4} text-anchor="end" style="fill: var(--warn)">Δy</text>
			{/if}
			<text class="svg-muted" x={STRIP + 40} y="14">screen height: 1 mm = {MM} px</text>
		{/if}
	</svg>

	<div class="viz-controls">
		<select class="viz-select" bind:value={mode} aria-label="Setup">
			<option value="two-source">Two sources (ripples)</option>
			<option value="double-slit">Double slit (light)</option>
		</select>
		{#if mode === 'two-source'}
			<Slider label="wavelength λ" min={1} max={5} step={0.1} bind:value={rippleLambda} unit="cm" />
			<Slider label="separation d" min={1} max={15} step={0.5} bind:value={rippleD} unit="cm" />
			<Slider label="probe height" min={-16} max={16} step={0.1} bind:value={probe} unit="cm" />
			<button class="viz-btn" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
			<button class="viz-btn" onclick={() => (showLines = !showLines)}>{showLines ? 'Hide lines' : 'Show lines'}</button>
		{:else}
			<Slider label="wavelength λ" min={380} max={750} step={1} bind:value={lightNm} unit="nm" digits={0} />
			<Slider label="slit separation d" min={0.05} max={0.5} step={0.01} bind:value={slitMm} unit="mm" />
			<Slider label="screen distance L" min={0.5} max={3} step={0.1} bind:value={screenM} unit="m" />
			<button class="viz-btn" onclick={() => (envelope = !envelope)}>{envelope ? 'Hide' : 'Show'} single-slit envelope</button>
		{/if}
	</div>

	<div class="viz-readout">
		{#if mode === 'two-source'}
			<span class="chip"><b>r₁</b> {formatNumber(probeInfo.r1)} cm</span>
			<span class="chip"><b>r₂</b> {formatNumber(probeInfo.r2)} cm</span>
			<span class="chip"><b>Δr = r₁ − r₂</b> {formatNumber(probeInfo.delta)} cm = {formatNumber(probeInfo.cycles)} λ</span>
			<span class="chip"><b>phase difference</b> {formatNumber(probeInfo.deg, 3)}°</span>
			<span class="chip" style="color: var(--warn)"><b>at the probe</b> {probeInfo.kind}</span>
			<span class="chip"><b>fringe spacing ≈ λL/d</b> {formatNumber((rippleLambda * XS) / rippleD)} cm</span>
		{:else}
			<span class="chip"><b>Δy = λL/d</b> {formatNumber(spacing * 1e3)} mm</span>
			<span class="chip"><b>first bright angle sin θ = λ/d</b> {formatNumber((Math.asin(Math.min(1, lam / dM)) * 180) / Math.PI)}°</span>
			<span class="chip"><b>I(y) = cos²(πdy/λL)</b>{envelope ? ' × envelope' : ''}</span>
			{#if envelope}<span class="chip"><b>slit width a = d/5</b> every 5th bright fringe goes missing</span>{/if}
			<span class="chip"><b>colour</b> <span style="display: inline-block; width: 0.9em; height: 0.9em; border-radius: 2px; vertical-align: -0.1em; background: {light}"></span></span>
		{/if}
	</div>
</div>
