<!-- A pressure–volume diagram for 1 mol of ideal gas (γ = 1.4): a Carnot or Otto cycle stepped stage by stage, or one process, with heat in/out, the work shaded and the efficiency. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { linear, ticks } from './scale.js';
	import {
		GAMMA_AIR, R_GAS, gasState, makeProcess, processPoints, processEnergy, carnotCycle, ottoCycle,
		cycleTotals, carnotEfficiency, ottoEfficiency
	} from './waveviz.js';

	/** @typedef {'carnot' | 'otto' | 'isothermal' | 'adiabatic' | 'isobaric' | 'isochoric'} Cycle */
	/** @type {{ cycle?: Cycle }} */
	let { cycle = 'carnot' } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 360;
	const L = 64;
	const R = 70;
	const T = 22;
	const B = 40;
	const G = GAMMA_AIR;
	const NR = R_GAS; // 1 mol
	const KIND_COLOR = /** @type {Record<string, string>} */ ({ isothermal: 'var(--c3)', adiabatic: 'var(--c4)', isobaric: 'var(--c5)', isochoric: 'var(--c6)' });
	const NAMES = /** @type {Record<Cycle, string[]>} */ ({
		carnot: ['1→2 isothermal expansion at Th', '2→3 adiabatic expansion', '3→4 isothermal compression at Tc', '4→1 adiabatic compression'],
		otto: ['1→2 compression stroke (adiabatic)', '2→3 ignition: heat in at constant volume', '3→4 power stroke (adiabatic)', '4→1 exhaust: heat out at constant volume'],
		isothermal: ['isothermal: T stays the same'],
		adiabatic: ['adiabatic: no heat in or out'],
		isobaric: ['isobaric: P stays the same'],
		isochoric: ['isochoric: V stays the same']
	});

	let th = $state(500);
	let tcRaw = $state(300);
	let ratio = $state(8);
	let tPeak = $state(1500);
	let endV = $state(30);
	let endT = $state(700);
	let step = $state(-1); // −1 shows the whole cycle
	let u = $state(0); // the moving dot's place, 0 to 1
	let playing = $state(false);

	let isCycle = $derived(cycle === 'carnot' || cycle === 'otto');
	let tc = $derived(Math.min(tcRaw, th - 20));
	let steps = $derived.by(() => {
		if (cycle === 'carnot') return carnotCycle(NR, th, tc, 10, 18, G);
		if (cycle === 'otto') return ottoCycle(NR, ratio, 300, tPeak, 40, G);
		const start = gasState(NR, 10, 400);
		return [makeProcess(cycle, start, cycle === 'isochoric' ? endT : endV, NR, G)];
	});
	let energies = $derived(steps.map((s) => processEnergy(s, G)));
	let totals = $derived(cycleTotals(steps, G));
	let curves = $derived(steps.map((s) => processPoints(s, G, 60)));
	let active = $derived(isCycle ? step : 0);

	let allStates = $derived(steps.flatMap((s) => [s.a, s.b]));
	let vMax = $derived(Math.max(...allStates.map((s) => s.V)) * 1.08);
	let pMax = $derived(Math.max(...allStates.map((s) => s.P)) * 1.1);
	let sx = $derived(linear([0, vMax], [L, W - R]));
	let sy = $derived(linear([0, pMax], [H - B, T]));
	let vTicks = $derived(ticks(0, vMax, 6));
	let pTicks = $derived(ticks(0, pMax, 5));
	let isotherms = $derived.by(() => {
		const ts = allStates.map((s) => s.T);
		return ticks(Math.min(...ts) * 0.7, Math.max(...ts) * 1.15, 4).filter((t) => t > 0);
	});

	// Isotherm labels at the right edge, nudged apart so they never overlap.
	let isoLabels = $derived.by(() => {
		const raw = isotherms.map((t) => ({ t, y: sy((NR * t) / vMax) })).filter((l) => l.y > T + 4 && l.y < H - B - 4).sort((a, b) => a.y - b.y);
		/** @type {{ t: number, y: number }[]} */
		const out = [];
		for (const l of raw) out.push({ t: l.t, y: out.length ? Math.max(l.y, out[out.length - 1].y + 13) : l.y });
		return out.filter((l) => l.y < H - B + 10);
	});
	// Where to put each state's number: pushed away from the middle of the cycle.
	let centre = $derived.by(() => {
		const xs = steps.map((s) => sx(s.a.V));
		const ys = steps.map((s) => sy(s.a.P));
		return { x: xs.reduce((a, b) => a + b, 0) / xs.length, y: ys.reduce((a, b) => a + b, 0) / ys.length };
	});
	/** @param {import('./waveviz.js').GasState} st */
	function labelAt(st) {
		const dx = sx(st.V) - centre.x;
		const dy = sy(st.P) - centre.y;
		const m = Math.hypot(dx, dy) || 1;
		return { x: sx(st.V) + (dx / m) * 14, y: sy(st.P) + (dy / m) * 14 + 4 };
	}

	/** @param {[number, number][]} pts [V, P] */
	const toPath = (pts) => pts.map(([v, p], i) => `${i ? 'L' : 'M'}${sx(v).toFixed(1)} ${sy(p).toFixed(1)}`).join(' ');
	/** @param {number} t */
	const isoPath = (t) => toPath(Array.from({ length: 50 }, (_, i) => { const v = vMax * (0.02 + (0.98 * i) / 49); return /** @type {[number, number]} */ ([v, (NR * t) / v]); }));

	let shade = $derived.by(() => {
		if (active < 0) return { d: toPath(curves.flat()) + ' Z', color: 'var(--accent)' };
		const pts = curves[active];
		const e = energies[active];
		if (Math.abs(e.W) < 1e-9) return null;
		const end = pts[pts.length - 1];
		return { d: `${toPath(pts)} L ${sx(end[0])} ${sy(0)} L ${sx(pts[0][0])} ${sy(0)} Z`, color: e.W > 0 ? 'var(--ok)' : 'var(--warn)' };
	});

	let track = $derived(active < 0 ? curves.flat() : curves[active]);
	let dot = $derived(track[Math.min(track.length - 1, Math.floor(u * track.length))]);

	/** @param {number} j joules */
	const fmtJ = (j) => (Math.abs(j) >= 1000 ? `${formatNumber(j / 1000)} kJ` : `${formatNumber(j)} J`);
	/** @param {number} q */
	const heatLabel = (q) => (Math.abs(q) < 1e-9 ? 'Q = 0' : q > 0 ? `Q in ${fmtJ(q)}` : `Q out ${fmtJ(-q)}`);
	/** @param {number} q */
	const heatColor = (q) => (Math.abs(q) < 1e-9 ? 'var(--muted)' : q > 0 ? 'var(--bad)' : 'var(--c1)');

	// A new setup starts from the first point of the whole picture.
	$effect(() => {
		void cycle;
		untrack(() => {
			step = -1;
			u = 0;
		});
	});

	$effect(() => {
		playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	});

	$effect(() => {
		if (!playing) return;
		let raf = 0;
		let last = performance.now();
		const period = active < 0 && isCycle ? 6 : 2.5; // seconds per lap
		/** @param {number} ms */
		const tick = (ms) => {
			const dt = Math.min(0.05, (ms - last) / 1000);
			last = ms;
			u = (u + dt / period) % 1;
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});

	/** @param {number} d +1 or −1 */
	function move(d) {
		step = step < 0 ? (d > 0 ? 0 : 3) : (step + d + 4) % 4;
		u = 0;
	}
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Pressure–volume diagram: {NAMES[cycle][Math.max(0, active)]}">
		<defs>
			<clipPath id="{uid}-plot"><rect x={L} y={T} width={W - L - R} height={H - T - B} /></clipPath>
		</defs>
		{#each vTicks as v (v)}
			<line x1={sx(v)} y1={T} x2={sx(v)} y2={H - B} stroke="var(--grid)" />
			<text class="svg-muted" x={sx(v)} y={H - B + 16} text-anchor="middle">{formatNumber(v)}</text>
		{/each}
		{#each pTicks as p (p)}
			<line x1={L} y1={sy(p)} x2={W - R} y2={sy(p)} stroke="var(--grid)" />
			<text class="svg-muted" x={L - 6} y={sy(p) + 4} text-anchor="end">{formatNumber(p)}</text>
		{/each}
		<g clip-path="url(#{uid}-plot)">
			{#each isotherms as t (t)}
				<path d={isoPath(t)} fill="none" stroke="var(--muted)" stroke-opacity="0.35" stroke-dasharray="2 4" />
			{/each}
		</g>
		{#each isoLabels as l (l.t)}
			<text class="svg-muted" x={W - R + 4} y={l.y + 4}>{formatNumber(l.t)} K</text>
		{/each}
		<line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="var(--axis)" stroke-width="1.5" />
		<line x1={L} y1={T} x2={L} y2={H - B} stroke="var(--axis)" stroke-width="1.5" />
		<text class="svg-muted" x={W - R} y={H - 6} text-anchor="end">volume V (L)</text>
		<text class="svg-muted" x={L} y={T - 8} text-anchor="middle">P (kPa)</text>

		{#if shade}
			<path d={shade.d} fill={shade.color} fill-opacity="0.22" stroke="none" />
		{/if}
		{#each curves as pts, i (i)}
			<path d={toPath(pts)} fill="none" stroke={KIND_COLOR[steps[i].kind]} stroke-width={active === i ? 4 : 2.5} stroke-opacity={active < 0 || active === i ? 1 : 0.35} />
		{/each}
		{#each steps as s, i (i)}
			{@const mid = curves[i][30]}
			{#if active < 0 || active === i}
				{@const right = sx(mid[0]) > L + 0.7 * (W - L - R)}
				<text class="svg-label" x={sx(mid[0]) + (right ? -8 : 8)} y={sy(mid[1]) - 8} text-anchor={right ? 'end' : 'start'} style="fill: {heatColor(energies[i].Q)}">{heatLabel(energies[i].Q)}</text>
			{/if}
			{#if isCycle}
				<circle cx={sx(s.a.V)} cy={sy(s.a.P)} r="4.5" fill="var(--text)" />
				{@const at = labelAt(s.a)}
				<text class="svg-label" x={at.x} y={at.y} text-anchor="middle">{i + 1}</text>
			{:else}
				<circle cx={sx(s.a.V)} cy={sy(s.a.P)} r="4.5" fill="var(--text)" />
				<circle cx={sx(s.b.V)} cy={sy(s.b.P)} r="4.5" fill="var(--text)" />
				<text class="svg-label" x={sx(s.a.V) - 8} y={sy(s.a.P) - 8} text-anchor="end">start</text>
				<text class="svg-label" x={sx(s.b.V) + 8} y={sy(s.b.P) - 8}>end</text>
			{/if}
		{/each}
		{#if dot}
			<circle cx={sx(dot[0])} cy={sy(dot[1])} r="7" fill="var(--accent)" stroke="var(--panel)" stroke-width="2" />
		{/if}
		{#if shade}
			<text class="svg-muted" x={L + 8} y={H - B - 8}>shaded: {active < 0 ? 'net work per cycle (enclosed area)' : energies[active].W > 0 ? 'work done by the gas (area under the curve)' : 'work done on the gas (area under the curve)'}</text>
		{:else}
			<text class="svg-muted" x={L + 8} y={H - B - 8}>no area under a vertical line: W = 0 when V stays the same</text>
		{/if}
	</svg>

	<div class="viz-controls">
		<select class="viz-select" bind:value={cycle} aria-label="Cycle or process">
			<option value="carnot">Carnot cycle</option>
			<option value="otto">Otto cycle (petrol engine)</option>
			<option value="isothermal">Isothermal process</option>
			<option value="adiabatic">Adiabatic process</option>
			<option value="isobaric">Isobaric process</option>
			<option value="isochoric">Isochoric process</option>
		</select>
		{#if cycle === 'carnot'}
			<Slider label="hot Th" min={350} max={800} step={10} bind:value={th} unit="K" digits={0} />
			<Slider label="cold Tc" min={200} max={th - 20} step={10} bind:value={tcRaw} unit="K" digits={0} />
		{:else if cycle === 'otto'}
			<Slider label="compression ratio r" min={2} max={12} step={0.5} bind:value={ratio} />
			<Slider label="peak temperature" min={1000} max={2500} step={50} bind:value={tPeak} unit="K" digits={0} />
		{:else if cycle === 'isochoric'}
			<Slider label="final temperature" min={100} max={800} step={10} bind:value={endT} unit="K" digits={0} />
		{:else}
			<Slider label="final volume" min={4} max={40} step={0.5} bind:value={endV} unit="L" />
		{/if}
		{#if isCycle}
			<button class="viz-btn" onclick={() => move(-1)} aria-label="Previous step">◀</button>
			<button class="viz-btn" onclick={() => ((step = -1), (u = 0))} disabled={step < 0}>Whole cycle</button>
			<button class="viz-btn" onclick={() => move(1)} aria-label="Next step">▶</button>
		{/if}
		<button class="viz-btn" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
	</div>

	<div class="viz-readout">
		{#if active < 0}
			<span class="chip" style="color: var(--bad)"><b>heat in</b> {fmtJ(totals.qIn)}</span>
			<span class="chip" style="color: var(--c1)"><b>heat out</b> {fmtJ(totals.qOut)}</span>
			<span class="chip"><b>net work = Qin − Qout</b> {fmtJ(totals.wNet)}</span>
			<span class="chip"><b>efficiency W/Qin</b> {formatNumber(totals.efficiency * 100, 3)}%</span>
			{#if cycle === 'carnot'}
				<span class="chip"><b>1 − Tc/Th</b> {formatNumber(carnotEfficiency(th, tc) * 100, 3)}%</span>
			{:else}
				<span class="chip"><b>1 − r^(1−γ)</b> {formatNumber(ottoEfficiency(ratio, G) * 100, 3)}%</span>
			{/if}
		{:else}
			{@const e = energies[active]}
			<span class="chip" style="color: {KIND_COLOR[steps[active].kind]}"><b>step</b> {NAMES[cycle][active]}</span>
			<span class="chip" style="color: {heatColor(e.Q)}"><b>Q</b> {fmtJ(e.Q)}</span>
			<span class="chip"><b>W by gas</b> {fmtJ(e.W)}</span>
			<span class="chip"><b>ΔU = Q − W</b> {fmtJ(e.dU)}</span>
			<span class="chip"><b>T</b> {formatNumber(steps[active].a.T)} → {formatNumber(steps[active].b.T)} K</span>
		{/if}
		<span class="chip"><b>gas</b> 1 mol, γ = 1.4</span>
	</div>
</div>
