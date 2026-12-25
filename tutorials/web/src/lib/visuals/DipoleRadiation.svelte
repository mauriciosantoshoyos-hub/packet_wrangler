<!-- A half-wave dipole antenna radiating: electric-field ripples spreading out (strongest broadside, none along the antenna), its radiation pattern, and λ = c/f with the antenna lengths. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { C_LIGHT, antennaLengths, dipolePattern, radioBand } from './waveviz.js';

	/** @type {{ frequency?: number, showField?: boolean }} */
	let { frequency = 146, showField = true } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 360;
	const AX = 200; // antenna centre
	const AY = 180;
	const LPX = 100; // one wavelength on screen, px (the picture is drawn in wavelengths)
	const RMAX = 230;
	const VIS_PERIOD = 1.25; // seconds per cycle on screen
	const PCX = 515; // pattern plot centre
	const PCY = 110;
	const PR = 62;

	let logF = $state(untrack(() => Math.log10(Math.min(3000, Math.max(1, frequency || 146)))));
	let cycle = $state(0); // 0 to 1: where in one oscillation we are
	let playing = $state(false);

	let mhz = $derived(Math.pow(10, logF));
	let len = $derived(antennaLengths(mhz));
	let periodNs = $derived(1e3 / mhz);

	// Mask: the ripples fade with direction as the dipole pattern, zero along the antenna (straight up and down).
	const wedges = Array.from({ length: 90 }, (_, i) => {
		const a0 = (i * 4 * Math.PI) / 180;
		const a1 = ((i + 1) * 4 * Math.PI) / 180;
		const r = RMAX + 40;
		const p = (/** @type {number} */ a) => `${(AX + r * Math.sin(a)).toFixed(1)} ${(AY - r * Math.cos(a)).toFixed(1)}`;
		return { d: `M ${AX} ${AY} L ${p(a0)} L ${p(a1)} Z`, op: dipolePattern((a0 + a1) / 2) };
	});

	// Far field E ∝ −dI/dt at the retarded time. With antenna current I = cos(2πφ), the field
	// at the broadside points up (along +antenna) where 2π(φ − r/λ) = −π/2 + 2πn.
	let crests = $derived(Array.from({ length: 4 }, (_, k) => (cycle + 0.25 + k) * LPX).filter((r) => r > 0.4 * LPX && r < RMAX));
	let troughs = $derived(Array.from({ length: 4 }, (_, k) => (cycle + 0.75 + k - 1) * LPX).filter((r) => r > 0.4 * LPX && r < RMAX));
	let arrows = $derived(
		Array.from({ length: 11 }, (_, i) => 0.5 * LPX + i * 0.18 * LPX).map((r) => {
			const e = -Math.sin(2 * Math.PI * (cycle - r / LPX)) * Math.min(1, (0.8 * LPX) / r);
			return { x: AX + r, e };
		})
	);
	let current = $derived(Math.cos(2 * Math.PI * cycle));
	let charge = $derived(Math.sin(2 * Math.PI * cycle)); // charge on the top arm, dq/dt = I

	let pattern = $derived(
		Array.from({ length: 181 }, (_, i) => {
			const a = (i * 2 * Math.PI) / 180;
			const r = PR * dipolePattern(a);
			return `${i ? 'L' : 'M'}${(PCX + r * Math.sin(a)).toFixed(1)} ${(PCY - r * Math.cos(a)).toFixed(1)}`;
		}).join(' ') + ' Z'
	);

	/** @param {number} m metres */
	const fmtLen = (m) => (m >= 1 ? `${formatNumber(m)} m` : `${formatNumber(m * 100)} cm`);

	$effect(() => {
		playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	});

	$effect(() => {
		if (!playing || !showField) return;
		let raf = 0;
		let last = performance.now();
		/** @param {number} ms */
		const tick = (ms) => {
			const dt = Math.min(0.05, (ms - last) / 1000);
			last = ms;
			cycle = (cycle + dt / VIS_PERIOD) % 1;
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Half-wave dipole at {formatNumber(mhz)} MHz: wavelength {fmtLen(len.lambda)}, antenna {fmtLen(len.half)}">
		<defs>
			<mask id="{uid}-pattern" maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
				{#each wedges as w, i (i)}
					<path d={w.d} fill="white" fill-opacity={w.op} />
				{/each}
			</mask>
			<marker id="{uid}-e" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
				<path d="M0 0 L10 5 L0 10 z" fill="var(--text)" />
			</marker>
		</defs>

		{#if showField}
			<g mask="url(#{uid}-pattern)">
				{#each crests as r (r)}
					<circle cx={AX} cy={AY} {r} fill="none" stroke="var(--c2)" stroke-width="3" stroke-opacity={Math.min(1, (1.2 * LPX) / r)} />
				{/each}
				{#each troughs as r (r)}
					<circle cx={AX} cy={AY} {r} fill="none" stroke="var(--c1)" stroke-width="3" stroke-opacity={Math.min(1, (1.2 * LPX) / r)} />
				{/each}
			</g>
			<!-- E along the broadside line: parallel to the antenna -->
			{#each arrows as a, i (i)}
				{#if Math.abs(a.e) > 0.08}
					<line x1={a.x} y1={AY} x2={a.x} y2={AY - a.e * 22} stroke="var(--text)" stroke-width="1.5" marker-end="url(#{uid}-e)" />
				{/if}
			{/each}
			<line x1={AX + 0.5 * LPX} y1={AY} x2={AX + RMAX} y2={AY} stroke="var(--grid)" />
		{/if}

		<!-- the antenna: two arms, fed in the middle -->
		<line x1={AX} y1={AY - LPX / 4} x2={AX} y2={AY - 3} stroke="var(--text)" stroke-width="4" stroke-linecap="round" />
		<line x1={AX} y1={AY + 3} x2={AX} y2={AY + LPX / 4} stroke="var(--text)" stroke-width="4" stroke-linecap="round" />
		<circle cx={AX - 10} cy={AY} r="3" fill="var(--warn)" />
		<line x1={AX - 10} y1={AY} x2={AX} y2={AY} stroke="var(--warn)" stroke-width="1.5" />
		{#if showField}
			<text class="svg-label" x={AX - 10} y={AY - LPX / 4 + 4} text-anchor="end" style="fill: {charge > 0 ? 'var(--bad)' : 'var(--c1)'}; font-size: {12 + 8 * Math.abs(charge)}px">{charge > 0.15 ? '+' : charge < -0.15 ? '−' : ''}</text>
			<text class="svg-label" x={AX - 10} y={AY + LPX / 4 + 4} text-anchor="end" style="fill: {charge < 0 ? 'var(--bad)' : 'var(--c1)'}; font-size: {12 + 8 * Math.abs(charge)}px">{charge < -0.15 ? '+' : charge > 0.15 ? '−' : ''}</text>
			{#if Math.abs(current) > 0.15}
				<line x1={AX + 10} y1={AY + current * 18} x2={AX + 10} y2={AY - current * 18} stroke="var(--warn)" stroke-width="2" marker-end="url(#{uid}-e)" />
			{/if}
		{/if}
		<line x1={AX - 34} y1={AY - LPX / 4} x2={AX - 34} y2={AY + LPX / 4} stroke="var(--muted)" />
		<text class="svg-muted" x={AX - 38} y={AY + 4} text-anchor="end">λ/2 = {fmtLen(len.half)}</text>

		<!-- a wavelength ruler along the bottom -->
		<line x1={AX} y1={H - 30} x2={AX + LPX} y2={H - 30} stroke="var(--text)" stroke-width="2" />
		<line x1={AX} y1={H - 35} x2={AX} y2={H - 25} stroke="var(--text)" stroke-width="2" />
		<line x1={AX + LPX} y1={H - 35} x2={AX + LPX} y2={H - 25} stroke="var(--text)" stroke-width="2" />
		<text class="svg-label" x={AX + LPX / 2} y={H - 38} text-anchor="middle">λ = {fmtLen(len.lambda)}</text>

		<!-- radiation pattern -->
		<rect x={PCX - PR - 22} y={PCY - PR - 26} width={2 * PR + 44} height={2 * PR + 60} rx="8" fill="var(--panel)" stroke="var(--grid)" />
		<text class="svg-muted" x={PCX} y={PCY - PR - 10} text-anchor="middle">pattern (antenna vertical)</text>
		<line x1={PCX} y1={PCY - PR} x2={PCX} y2={PCY + PR} stroke="var(--text)" stroke-width="2" />
		<circle cx={PCX} cy={PCY} r={PR} fill="none" stroke="var(--grid)" />
		<path d={pattern} fill="var(--c2)" fill-opacity="0.25" stroke="var(--c2)" stroke-width="2" />
		<text class="svg-muted" x={PCX} y={PCY + PR + 14} text-anchor="middle">strongest broadside,</text>
		<text class="svg-muted" x={PCX} y={PCY + PR + 27} text-anchor="middle">zero off the ends</text>

		{#if showField}
			<text class="svg-muted" x={W - 8} y={H - 22} text-anchor="end">orange: E up · blue: E down</text>
			<text class="svg-muted" x={W - 8} y={H - 8} text-anchor="end">Slowed down: real waves move at c, one λ every {formatNumber(periodNs)} ns</text>
		{/if}
	</svg>

	<div class="viz-controls">
		<Slider label="frequency f" min={0} max={Math.log10(3000)} step={0.002} bind:value={logF} format={(v) => formatNumber(Math.pow(10, v)) + ' MHz'} />
		<button class="viz-btn" onclick={() => (logF = Math.log10(146))}>2 m band (146 MHz)</button>
		<button class="viz-btn" onclick={() => (logF = Math.log10(462.6))}>GMRS (462.6 MHz)</button>
		{#if showField}<button class="viz-btn" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>{/if}
		<button class="viz-btn" onclick={() => (showField = !showField)}>{showField ? 'Hide field' : 'Show field'}</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>λ = c/f</b> {fmtLen(len.lambda)}</span>
		<span class="chip" style="color: var(--c2)"><b>half-wave dipole λ/2</b> {fmtLen(len.half)}</span>
		<span class="chip"><b>quarter-wave λ/4</b> {fmtLen(len.quarter)}</span>
		<span class="chip"><b>cut length ≈ 0.95 × λ/2</b> {fmtLen(len.cut)}</span>
		<span class="chip"><b>band</b> {radioBand(mhz)}</span>
		<span class="chip"><b>c</b> {formatNumber(C_LIGHT, 4)} m/s</span>
	</div>
</div>
