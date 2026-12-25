<!-- A drawn circuit schematic (series, parallel, divider, RC, LC, op-amps) with part sliders and live readouts. -->
<script>
	import Slider from './Slider.svelte';
	import { clamp, linear } from './scale.js';
	import { formatNumber } from '../expr.js';
	import {
		formatSI, roundSig, seriesCircuit, parallelCircuit, dividerCircuit, rcCutoff, rcGain, lcResonance, opamp,
		logTicks, resistorPath, inductorPath, capacitorPath, batteryPaths, groundPath, pointAlong
	} from './lifeviz.js';

	/**
	 * @typedef {'series' | 'parallel' | 'divider' | 'rc' | 'lc' | 'opamp-inverting' | 'opamp-noninverting'} Kind
	 * @typedef {[number, number]} Pt
	 * @typedef {{ t: 'R' | 'C' | 'L' | 'bat' | 'src', a: Pt, b: Pt, label?: string, sub?: string, at: Pt, subAt?: Pt, anchor?: 'start' | 'middle' | 'end' }} Part
	 */

	/** @type {{ kind: Kind, v?: number, r1?: number, r2?: number, c?: number, l?: number }} */
	let { kind, v = 9, r1 = 1000, r2 = 2200, c = 1e-7, l = 1e-3 } = $props();

	const KINDS = ['series', 'parallel', 'divider', 'rc', 'lc', 'opamp-inverting', 'opamp-noninverting'];
	/** @param {number} x @param {number} lo @param {number} hi */
	const logOf = (x, lo, hi) => clamp(Math.log10(x > 0 ? x : 10 ** lo), lo, hi);

	// svelte-ignore state_referenced_locally
	let volts = $state(clamp(v, 1, 24));
	// svelte-ignore state_referenced_locally
	let lr1 = $state(logOf(r1, 1, 5));
	// svelte-ignore state_referenced_locally
	let lr2 = $state(logOf(r2, 1, 5));
	// svelte-ignore state_referenced_locally
	let lc = $state(logOf(c, -9, -4));
	// svelte-ignore state_referenced_locally
	let ll = $state(logOf(l, -6, -1));
	let vin = $state(0.5);
	let running = $state(false);
	// Start moving only in the browser, and not at all if the reader asked for reduced motion.
	$effect(() => {
		if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) running = true;
	});

	let R1 = $derived(roundSig(10 ** lr1));
	let R2 = $derived(roundSig(10 ** lr2));
	let C = $derived(roundSig(10 ** lc));
	let L = $derived(roundSig(10 ** ll));
	let fc = $derived(rcCutoff(R1, C));
	// svelte-ignore state_referenced_locally
	let lf = $state(clamp(Math.log10(rcCutoff(roundSig(10 ** lr1), roundSig(10 ** lc))), -2, 8));
	let f = $derived(10 ** lf);

	let ser = $derived(seriesCircuit(volts, R1, R2));
	let par = $derived(parallelCircuit(volts, R1, R2));
	let div = $derived(dividerCircuit(volts, R1, R2));
	let gain = $derived(rcGain(f, fc));
	let f0 = $derived(lcResonance(L, C));
	let amp = $derived(opamp(kind === 'opamp-inverting' ? 'inverting' : 'noninverting', vin, R1, R2, volts));

	/** @param {number} x @param {string} u */
	const si = (x, u) => formatSI(x, u);
	/** @param {number} lv */
	const fmtR = (lv) => si(roundSig(10 ** lv), 'Ω');
	/** @param {number} lv */
	const fmtC = (lv) => si(roundSig(10 ** lv), 'F');
	/** @param {number} lv */
	const fmtL = (lv) => si(roundSig(10 ** lv), 'H');
	/** @param {number} lv */
	const fmtF = (lv) => si(roundSig(10 ** lv, 3), 'Hz');

	/** @type {{ wires: string[], parts: Part[], nodes: Pt[], terminals: { p: Pt, label: string }[], grounds: Pt[], loops: { pts: Pt[], i: number }[] }} */
	let sch = $derived.by(() => {
		const bat = /** @type {Part} */ ({ t: 'bat', a: [100, 130], b: [100, 210], label: si(volts, 'V'), at: [64, 175], anchor: 'end' });
		if (kind === 'series')
			return {
				wires: ['M100 130 L100 60 L230 60', 'M370 60 L500 60 L500 110', 'M500 210 L500 270 L100 270 L100 210'],
				parts: [bat, { t: 'R', a: [230, 60], b: [370, 60], label: `R1 = ${si(R1, 'Ω')}`, sub: `${si(ser.v1, 'V')}`, at: [300, 36], subAt: [300, 88] }, { t: 'R', a: [500, 110], b: [500, 210], label: `R2 = ${si(R2, 'Ω')}`, sub: `${si(ser.v2, 'V')}`, at: [524, 160], anchor: 'start' }],
				nodes: [], terminals: [], grounds: [],
				loops: [{ pts: [[100, 270], [100, 60], [500, 60], [500, 270]], i: ser.i }]
			};
		if (kind === 'parallel')
			return {
				wires: ['M100 130 L100 60 L460 60 L460 110', 'M300 60 L300 110', 'M300 220 L300 270', 'M460 220 L460 270 L100 270 L100 210'],
				parts: [bat, { t: 'R', a: [300, 110], b: [300, 220], label: `R1 = ${si(R1, 'Ω')}`, sub: si(par.i1, 'A'), at: [318, 165], anchor: 'start' }, { t: 'R', a: [460, 110], b: [460, 220], label: `R2 = ${si(R2, 'Ω')}`, sub: si(par.i2, 'A'), at: [478, 165], anchor: 'start' }],
				nodes: [[300, 60], [300, 270]], terminals: [], grounds: [],
				loops: [{ pts: [[100, 270], [100, 60], [300, 60], [300, 270]], i: par.i1 }, { pts: [[100, 270], [100, 60], [460, 60], [460, 270]], i: par.i2 }]
			};
		if (kind === 'divider')
			return {
				wires: ['M100 130 L100 60 L320 60 L320 75', 'M320 155 L320 175', 'M320 165 L470 165', 'M320 255 L320 270 L100 270 L100 210', 'M470 270 L320 270'],
				parts: [bat, { t: 'R', a: [320, 75], b: [320, 155], label: `R1 = ${si(R1, 'Ω')}`, at: [340, 118], anchor: 'start' }, { t: 'R', a: [320, 175], b: [320, 255], label: `R2 = ${si(R2, 'Ω')}`, at: [340, 218], anchor: 'start' }],
				nodes: [[320, 165], [320, 270]], terminals: [{ p: [476, 165], label: `Vout = ${si(div.vout, 'V')}` }, { p: [476, 270], label: '0 V' }], grounds: [[200, 270]],
				loops: [{ pts: [[100, 270], [100, 60], [320, 60], [320, 270]], i: div.i }]
			};
		if (kind === 'rc')
			return {
				wires: ['M100 148 L100 60 L180 60', 'M300 60 L470 60', 'M470 270 L100 270 L100 192'],
				parts: [{ t: 'src', a: [100, 148], b: [100, 192], label: 'Vin', at: [64, 175], anchor: 'end' }, { t: 'R', a: [180, 60], b: [300, 60], label: `R = ${si(R1, 'Ω')}`, at: [240, 36] }, { t: 'C', a: [380, 60], b: [380, 270], label: `C = ${si(C, 'F')}`, at: [404, 170], anchor: 'start' }],
				nodes: [[380, 60], [380, 270]], terminals: [{ p: [476, 60], label: 'Vout' }, { p: [476, 270], label: '' }], grounds: [[240, 270]], loops: []
			};
		if (kind === 'lc')
			return {
				wires: ['M220 60 L380 60', 'M220 270 L380 270'],
				parts: [{ t: 'C', a: [220, 60], b: [220, 270], label: `C = ${si(C, 'F')}`, at: [196, 170], anchor: 'end' }, { t: 'L', a: [380, 60], b: [380, 270], label: `L = ${si(L, 'H')}`, at: [404, 170], anchor: 'start' }],
				nodes: [], terminals: [], grounds: [], loops: []
			};
		if (kind === 'opamp-inverting')
			return {
				wires: ['M66 140 L120 140', 'M230 140 L300 140', 'M250 140 L250 70 L300 70', 'M440 70 L460 70 L460 170', 'M400 170 L520 170', 'M300 200 L270 200 L270 214'],
				parts: [{ t: 'R', a: [120, 140], b: [230, 140], label: `R1 = ${si(R1, 'Ω')}`, at: [175, 118] }, { t: 'R', a: [300, 70], b: [440, 70], label: `R2 = ${si(R2, 'Ω')} (feedback)`, at: [370, 46] }],
				nodes: [[250, 140], [460, 170]], terminals: [{ p: [60, 140], label: `Vin = ${si(vin, 'V')}` }, { p: [526, 170], label: `Vout = ${si(amp.vout, 'V')}` }], grounds: [[270, 214]], loops: []
			};
		if (kind === 'opamp-noninverting')
			return {
				wires: ['M66 200 L300 200', 'M250 140 L300 140', 'M250 140 L250 70 L300 70', 'M440 70 L460 70 L460 170', 'M400 170 L520 170', 'M130 140 L130 150'],
				parts: [{ t: 'R', a: [250, 140], b: [130, 140], label: `R1 = ${si(R1, 'Ω')}`, at: [190, 118] }, { t: 'R', a: [300, 70], b: [440, 70], label: `R2 = ${si(R2, 'Ω')} (feedback)`, at: [370, 46] }],
				nodes: [[250, 140], [460, 170]], terminals: [{ p: [60, 200], label: `Vin = ${si(vin, 'V')}` }, { p: [526, 170], label: `Vout = ${si(amp.vout, 'V')}` }], grounds: [[130, 150]], loops: []
			};
		return { wires: [], parts: [], nodes: [], terminals: [], grounds: [], loops: [] };
	});

	// ----- current dots and the LC energy swing, driven by one animation clock
	let offsets = $state.raw([0, 0]);
	let clock = $state(0);
	const animated = $derived(['series', 'parallel', 'divider', 'lc'].includes(kind));
	/** Dot speed in SVG units per second: faster for more current (log scale). @param {number} i */
	const speedOf = (i) => 16 * clamp(Math.log10(Math.abs(i) * 1e6), 0.25, 7);
	/** @param {Pt[]} pts */
	const perimeter = (pts) => pts.reduce((s, p, k) => { const q = pts[(k + 1) % pts.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);

	$effect(() => {
		if (!running || !animated) return;
		let id = 0;
		let last = performance.now();
		/** @param {number} now */
		const tick = (now) => {
			const dt = Math.min(0.05, (now - last) / 1000);
			last = now;
			offsets = sch.loops.map((lp, k) => ((offsets[k] ?? 0) + speedOf(lp.i) * dt) % perimeter(lp.pts));
			clock = clock + dt;
			id = requestAnimationFrame(tick);
		};
		id = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(id);
	});

	let dots = $derived(
		sch.loops.flatMap((lp, k) => {
			const per = perimeter(lp.pts);
			const n = Math.floor(per / 36);
			return Array.from({ length: n }, (_, j) => pointAlong(lp.pts, ((offsets[k] ?? 0) / per + j / n) % 1));
		})
	);
	// The real LC swing is far too fast to see, so the drawing shows one cycle every 2 s.
	let eC = $derived(Math.cos(Math.PI * clock) ** 2);

	// ----- small plots under the schematic
	const PX = { x0: 60, x1: 580, y0: 20, y1: 180 };
	const fx = linear([-2, 8], [PX.x0, PX.x1]);
	const dbY = linear([-60, 5], [PX.y1, PX.y0]);
	// Points below the −60 dB floor are left off rather than drawn flat along it.
	let bode = $derived(
		Array.from({ length: 401 }, (_, k) => -2 + (10 * k) / 400)
			.map((lfk) => ({ lfk, db: rcGain(10 ** lfk, fc).db }))
			.filter((p) => p.db >= -60)
			.map((p, k) => `${k ? 'L' : 'M'}${fx(p.lfk).toFixed(1)} ${dbY(p.db).toFixed(1)}`)
			.join(' ')
	);
	let ampY = $derived(linear([-volts * 1.25, volts * 1.25], [PX.y1, PX.y0]));
	const vinX = linear([-5, 5], [PX.x0, PX.x1]);
	let transfer = $derived(
		Array.from({ length: 101 }, (_, k) => {
			const x = -5 + k / 10;
			const o = opamp(kind === 'opamp-inverting' ? 'inverting' : 'noninverting', x, R1, R2, volts);
			return `${k ? 'L' : 'M'}${vinX(x).toFixed(1)} ${ampY(o.vout).toFixed(1)}`;
		}).join(' ')
	);
</script>

<div class="viz-body">
	{#if !KINDS.includes(kind)}
		<p class="viz-error">Unknown circuit kind "{kind}". Use one of: {KINDS.join(', ')}.</p>
	{:else}
		<svg class="viz-svg" viewBox="0 0 600 320" role="img" aria-label="{kind} circuit schematic">
			<g class="wire">
				{#each sch.wires as d, i (i)}<path {d} />{/each}
				{#each sch.parts as p, i (i)}
					{#if p.t === 'R'}<path d={resistorPath(p.a, p.b)} />
					{:else if p.t === 'C'}<path d={capacitorPath(p.a, p.b)} />
					{:else if p.t === 'L'}<path d={inductorPath(p.a, p.b)} />
					{:else if p.t === 'bat'}
						{@const bp = batteryPaths(p.a, p.b)}
						<path d={bp.wires} /><path d={bp.long} /><path d={bp.short} stroke-width="5" />
						<text x={bp.plus[0]} y={bp.plus[1] + 4} class="svg-label" stroke="none">+</text>
					{:else if p.t === 'src'}
						<circle cx={p.a[0]} cy={(p.a[1] + p.b[1]) / 2} r={(p.b[1] - p.a[1]) / 2} />
						<path d="M{p.a[0] - 11} {(p.a[1] + p.b[1]) / 2} q5.5 -10 11 0 t11 0" />
					{/if}
				{/each}
				{#each sch.grounds as g, i (i)}<path d={groundPath(g)} />{/each}
				{#if kind.startsWith('opamp')}
					<path d="M300 110 L300 230 L400 170 Z" fill="var(--panel)" />
					<text x="308" y="146" class="svg-label" stroke="none">−</text>
					<text x="308" y="206" class="svg-label" stroke="none">+</text>
					<text x="350" y="256" text-anchor="middle" class="svg-muted" stroke="none">ideal op-amp, ±{formatNumber(volts, 3)} V supply</text>
				{/if}
			</g>
			{#each sch.nodes as n, i (i)}<circle cx={n[0]} cy={n[1]} r="4" fill="var(--text)" />{/each}
			{#each sch.terminals as t, i (i)}
				<circle cx={t.p[0]} cy={t.p[1]} r="5" fill="var(--bg)" stroke="var(--text)" stroke-width="2" />
				<text x={t.p[0] + (t.p[0] < 100 ? -6 : 10)} y={t.p[1] + (t.p[0] < 100 ? 24 : 5)} class="svg-label">{t.label}</text>
			{/each}
			{#each sch.parts as p, i (i)}
				{#if p.label}<text x={p.at[0]} y={p.at[1]} text-anchor={p.anchor ?? 'middle'} class="svg-label">{p.label}</text>{/if}
				{#if p.sub}<text x={p.subAt?.[0] ?? p.at[0]} y={p.subAt?.[1] ?? p.at[1] + 18} text-anchor={p.anchor ?? 'middle'} class="svg-muted">{p.sub}</text>{/if}
			{/each}
			{#each dots as d, i (i)}<circle cx={d[0]} cy={d[1]} r="3.5" fill="var(--accent)" />{/each}
			{#if kind === 'lc'}
				<text x="500" y="70" text-anchor="middle" class="svg-muted">energy</text>
				<rect x="470" y={260 - 170 * eC} width="24" height={170 * eC} fill="var(--c1)" fill-opacity="0.8" />
				<rect x="506" y={260 - 170 * (1 - eC)} width="24" height={170 * (1 - eC)} fill="var(--c2)" fill-opacity="0.8" />
				<line x1="462" y1="260" x2="538" y2="260" stroke="var(--axis)" />
				<text x="482" y="280" text-anchor="middle" class="svg-muted">C</text>
				<text x="518" y="280" text-anchor="middle" class="svg-muted">L</text>
				<text x="500" y="300" text-anchor="middle" class="svg-muted">(slowed down)</text>
			{/if}
			{#if kind === 'series' || kind === 'parallel' || kind === 'divider'}
				<text x="590" y="312" text-anchor="end" class="svg-muted">dots show current: faster = more</text>
			{/if}
		</svg>

		{#if kind === 'rc'}
			<svg class="viz-svg" viewBox="0 0 600 220" role="img" aria-label="Gain against frequency, cutoff {si(fc, 'Hz')}">
				{#each [-60, -40, -20, 0] as db (db)}
					<line x1={PX.x0} y1={dbY(db)} x2={PX.x1} y2={dbY(db)} stroke="var(--grid)" />
					<text x={PX.x0 - 6} y={dbY(db) + 4} text-anchor="end" class="svg-muted">{db} dB</text>
				{/each}
				<line x1={PX.x0} y1={dbY(-3)} x2={PX.x1} y2={dbY(-3)} stroke="var(--warn)" stroke-dasharray="5 4" />
				<text x={PX.x1} y={dbY(-3) + 14} text-anchor="end" class="svg-muted">−3 dB</text>
				{#each logTicks(0.01, 1e8) as t, k (t)}
					<line x1={fx(Math.log10(t))} y1={PX.y1} x2={fx(Math.log10(t))} y2={PX.y1 + 5} stroke="var(--axis)" />
					{#if k % 2 === 0}<text x={fx(Math.log10(t))} y={PX.y1 + 18} text-anchor="middle" class="svg-muted">{si(t, 'Hz')}</text>{/if}
				{/each}
				<path d={bode} fill="none" stroke="var(--c1)" stroke-width="2.5" />
				{#if fc >= 0.01 && fc <= 1e8}
					<line x1={fx(Math.log10(fc))} y1={PX.y0} x2={fx(Math.log10(fc))} y2={PX.y1} stroke="var(--warn)" stroke-dasharray="5 4" />
					<text x={fx(Math.log10(fc)) + 5} y={PX.y0 + 12} class="svg-label">fc</text>
				{/if}
				{#if gain.db >= -60}<circle cx={fx(lf)} cy={dbY(gain.db)} r="5" fill="var(--accent)" />{/if}
				<text x={PX.x1} y={PX.y1 + 36} text-anchor="end" class="svg-muted">frequency (log scale) →</text>
			</svg>
		{:else if kind.startsWith('opamp')}
			<svg class="viz-svg" viewBox="0 0 600 220" role="img" aria-label="Output voltage against input voltage">
				<line x1={PX.x0} y1={ampY(0)} x2={PX.x1} y2={ampY(0)} stroke="var(--axis)" />
				<line x1={vinX(0)} y1={PX.y0} x2={vinX(0)} y2={PX.y1} stroke="var(--axis)" />
				{#each [volts, -volts] as rail (rail)}
					<line x1={PX.x0} y1={ampY(rail)} x2={PX.x1} y2={ampY(rail)} stroke="var(--bad)" stroke-dasharray="5 4" />
					<text x={PX.x0 - 6} y={ampY(rail) + 4} text-anchor="end" class="svg-muted">{rail > 0 ? '+' : '−'}{formatNumber(volts, 3)} V</text>
				{/each}
				{#each [-5, -2.5, 2.5, 5] as x (x)}
					<text x={vinX(x)} y={PX.y1 + 18} text-anchor="middle" class="svg-muted">{formatNumber(x, 2)} V</text>
				{/each}
				<path d={transfer} fill="none" stroke="var(--c1)" stroke-width="2.5" />
				<circle cx={vinX(vin)} cy={ampY(amp.vout)} r="5" fill={amp.clipped ? 'var(--bad)' : 'var(--accent)'} />
				<text x={PX.x1} y={PX.y1 + 36} text-anchor="end" class="svg-muted">Vin → (red dashes: supply rails)</text>
				<text x={PX.x0 + 4} y={PX.y0 + 4} class="svg-muted">Vout</text>
			</svg>
		{/if}

		<div class="viz-controls">
			{#if kind !== 'rc' && kind !== 'lc'}
				<Slider label={kind.startsWith('opamp') ? 'Supply ±V' : 'Battery V'} min={1} max={24} step={0.5} bind:value={volts} unit="V" />
			{/if}
			{#if kind === 'opamp-inverting' || kind === 'opamp-noninverting'}
				<Slider label="Vin" min={-5} max={5} step={0.05} bind:value={vin} unit="V" />
			{/if}
			{#if kind !== 'lc'}
				<Slider label={kind === 'rc' ? 'R' : kind === 'opamp-noninverting' ? 'R1 (to ground)' : kind === 'opamp-inverting' ? 'R1 (input)' : 'R1'} min={1} max={5} bind:value={lr1} format={fmtR} />
			{/if}
			{#if kind !== 'rc' && kind !== 'lc'}
				<Slider label={kind.startsWith('opamp') ? 'R2 (feedback)' : 'R2'} min={1} max={5} bind:value={lr2} format={fmtR} />
			{/if}
			{#if kind === 'rc' || kind === 'lc'}
				<Slider label="C" min={-9} max={-4} bind:value={lc} format={fmtC} />
			{/if}
			{#if kind === 'lc'}
				<Slider label="L" min={-6} max={-1} bind:value={ll} format={fmtL} />
			{/if}
			{#if kind === 'rc'}
				<Slider label="Test frequency" min={-2} max={8} bind:value={lf} format={fmtF} />
			{/if}
			{#if animated}
				<button class="viz-btn" onclick={() => (running = !running)}>{running ? 'Pause' : 'Play'}</button>
			{/if}
		</div>

		<div class="viz-readout">
			{#if kind === 'series'}
				<span class="chip"><b>R total</b> {si(ser.r, 'Ω')}</span>
				<span class="chip"><b>Current</b> {si(ser.i, 'A')}</span>
				<span class="chip"><b>V1</b> {si(ser.v1, 'V')}</span>
				<span class="chip"><b>V2</b> {si(ser.v2, 'V')}</span>
				<span class="chip"><b>P1</b> {si(ser.p1, 'W')}</span>
				<span class="chip"><b>P2</b> {si(ser.p2, 'W')}</span>
			{:else if kind === 'parallel'}
				<span class="chip"><b>R total</b> {si(par.r, 'Ω')}</span>
				<span class="chip"><b>Current</b> {si(par.i, 'A')}</span>
				<span class="chip"><b>I1</b> {si(par.i1, 'A')}</span>
				<span class="chip"><b>I2</b> {si(par.i2, 'A')}</span>
				<span class="chip"><b>V each</b> {si(volts, 'V')}</span>
				<span class="chip"><b>P1</b> {si(par.p1, 'W')}</span>
				<span class="chip"><b>P2</b> {si(par.p2, 'W')}</span>
			{:else if kind === 'divider'}
				<span class="chip"><b>Vout</b> {si(div.vout, 'V')} = V·R2/(R1+R2)</span>
				<span class="chip"><b>Ratio</b> {formatNumber(div.ratio, 3)}</span>
				<span class="chip"><b>Current</b> {si(div.i, 'A')}</span>
			{:else if kind === 'rc'}
				<span class="chip"><b>Cutoff fc</b> {si(fc, 'Hz')} = 1/(2πRC)</span>
				<span class="chip"><b>τ = RC</b> {si(R1 * C, 's')}</span>
				<span class="chip"><b>At {si(f, 'Hz')}</b> gain {formatNumber(gain.ratio, 3)} ({formatNumber(gain.db, 3)} dB)</span>
			{:else if kind === 'lc'}
				<span class="chip"><b>Resonance f</b> {si(f0, 'Hz')} = 1/(2π√(LC))</span>
				<span class="chip"><b>Period</b> {si(1 / f0, 's')}</span>
			{:else if kind.startsWith('opamp')}
				<span class="chip"><b>Gain</b> {formatNumber(amp.gain, 3)} = {kind === 'opamp-inverting' ? '−R2/R1' : '1 + R2/R1'}</span>
				<span class="chip"><b>Vout</b> {si(amp.vout, 'V')}</span>
				{#if amp.clipped}<span class="chip warn"><b>Clipped</b> would be {si(amp.ideal, 'V')}, but the output can't pass the rails</span>{/if}
			{/if}
		</div>
	{/if}
</div>

<style>
	.wire {
		fill: none;
		stroke: var(--text);
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.wire text {
		fill: var(--text);
	}
	.wire .svg-muted {
		fill: var(--muted);
	}
	.chip.warn {
		border-color: var(--warn);
		color: var(--warn);
	}
	.viz-error {
		color: var(--bad);
	}
</style>
