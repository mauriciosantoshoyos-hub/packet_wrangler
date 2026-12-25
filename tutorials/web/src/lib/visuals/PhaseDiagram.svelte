<!-- Phase diagram (log pressure against temperature) for water or CO₂: drag the state point to read its phase. -->
<script>
	import { formatNumber } from '#lib/expr.js';
	import { linear, ticks, clamp } from './scale.js';
	import { toViewBox } from './mathviz.js';
	import { substanceById, phaseAt, boundaryAt, phaseCurves, meltingTemperature, boilingTemperature, ATM } from './chemviz.js';

	/** @type {{ substance?: 'water' | 'carbon-dioxide' }} */
	let { substance = 'water' } = $props();

	const W = 600;
	const H = 360;
	const L = 78;
	const R = 584;
	const T = 16;
	const B = 316;

	// svelte-ignore state_referenced_locally
	let id = $state(substance === 'carbon-dioxide' ? 'carbon-dioxide' : 'water');
	let s = $derived(substanceById(id));
	let temp = $state(25);
	let logP = $state(Math.log10(ATM));

	let xOf = $derived(linear(s.tRange, [L, R]));
	let yOf = $derived(linear([Math.log10(s.pRange[0]), Math.log10(s.pRange[1])], [B, T]));
	/** @param {[number, number]} q @returns {string} */
	const pt = (q) => `${xOf(q[0]).toFixed(1)},${yOf(Math.log10(q[1])).toFixed(1)}`;

	let curves = $derived(phaseCurves(s));
	let regions = $derived.by(() => {
		const [t0, t1] = s.tRange;
		const [p0, p1] = s.pRange;
		const sub = curves.sublimation;
		const first = sub[0];
		const startsOnFloor = first[0] > t0 + 1e-9;
		/** @type {[number, number]} */ const crit = [s.critical.t, s.critical.p];
		const topMelt = curves.melting[curves.melting.length - 1];
		/** @param {[number, number][]} ps */
		const poly = (ps) => ps.map(pt).join(' ');
		return {
			solid: poly([...(startsOnFloor ? /** @type {[number, number][]} */ ([[t0, p0]]) : []), ...sub, ...curves.melting, [t0, p1]]),
			gas: poly([[startsOnFloor ? first[0] : t0, p0], ...sub, ...curves.vaporization, [t1, s.critical.p], [t1, p0]]),
			liquid: poly([...curves.melting, [topMelt[0], p1], [s.critical.t, p1], crit, ...curves.vaporization.toReversed()]),
			super: poly([crit, [s.critical.t, p1], [t1, p1], [t1, s.critical.p]])
		};
	});
	/** @param {[number, number][]} ps */
	const line = (ps) => ps.map(pt).join(' ');

	let pressure = $derived(10 ** logP);
	let phase = $derived(phaseAt(s, temp, pressure));
	let boundary = $derived(boundaryAt(s, temp, pressure, (s.tRange[1] - s.tRange[0]) * 0.006, 0.05));
	const NAMES = /** @type {Record<string, string>} */ ({ solid: 'Solid', liquid: 'Liquid', gas: 'Gas', supercritical: 'Supercritical fluid' });
	const COLORS = /** @type {Record<string, string>} */ ({ solid: 'var(--c1)', liquid: 'var(--c3)', gas: 'var(--c5)', supercritical: 'var(--c4)' });

	let tTicks = $derived(ticks(s.tRange[0], s.tRange[1], 7));
	let pTicks = $derived(Array.from({ length: Math.round(Math.log10(s.pRange[1] / s.pRange[0])) + 1 }, (_, i) => Math.log10(s.pRange[0]) + i));

	/** @param {number} p pressure in Pa */
	function siPressure(p) {
		if (p >= 1e6) return `${formatNumber(p / 1e6, 3)} MPa`;
		if (p >= 1e3) return `${formatNumber(p / 1e3, 3)} kPa`;
		return `${formatNumber(p, 3)} Pa`;
	}
	/** @param {number} lg log₁₀ of a pressure in Pa */
	function tickLabel(lg) {
		if (s.unit === 'atm') return `${formatNumber(10 ** lg / ATM, 1)} atm`;
		const p = 10 ** lg;
		return p >= 1e6 ? `${formatNumber(p / 1e6, 1)} MPa` : p >= 1e3 ? `${formatNumber(p / 1e3, 1)} kPa` : `${formatNumber(p, 1)} Pa`;
	}
	/** @param {string} next */
	function choose(next) {
		id = next;
		temp = 25;
		logP = Math.log10(ATM);
	}

	// One-click states: the two special points and room conditions.
	let presets = $derived([
		{ label: 'Triple point', t: s.triple.t, p: s.triple.p },
		{ label: 'Critical point', t: s.critical.t, p: s.critical.p },
		{ label: '25 °C, 1 atm', t: 25, p: ATM }
	]);
	let atm1 = $derived(id === 'water'
		? [{ t: meltingTemperature(s, ATM), text: 'melts 0 °C' }, { t: boilingTemperature(s, ATM), text: 'boils 100 °C' }]
		: [{ t: boilingTemperature(s, ATM), text: 'sublimes −78.5 °C' }]);
	let labels = $derived(id === 'water'
		? [{ k: 'solid', t: -42, p: 3e4, text: 'SOLID' }, { k: 'liquid', t: 170, p: 4e6, text: 'LIQUID' }, { k: 'gas', t: 240, p: 60, text: 'GAS' }]
		: [{ k: 'solid', t: -96, p: 30 * ATM, text: 'SOLID' }, { k: 'liquid', t: -20, p: 300 * ATM, text: 'LIQUID' }, { k: 'gas', t: 5, p: 0.05 * ATM, text: 'GAS' }]);

	/** @type {SVGSVGElement | undefined} */
	let svg = $state();
	let dragging = $state(false);
	/** @param {PointerEvent} e */
	function setFromPointer(e) {
		if (!svg) return;
		const [x, y] = toViewBox(e.clientX, e.clientY, svg.getBoundingClientRect(), W, H);
		const k = (s.tRange[1] - s.tRange[0]) / (R - L);
		temp = Math.round(clamp(s.tRange[0] + (x - L) * k, s.tRange[0], s.tRange[1]) * 10) / 10;
		const lg0 = Math.log10(s.pRange[0]);
		const lg1 = Math.log10(s.pRange[1]);
		logP = clamp(lg0 + ((B - y) / (B - T)) * (lg1 - lg0), lg0, lg1);
	}
	/** @param {PointerEvent} e */
	function down(e) {
		dragging = true;
		/** @type {Element} */ (e.currentTarget).setPointerCapture(e.pointerId);
		setFromPointer(e);
	}
	/** @param {KeyboardEvent} e */
	function key(e) {
		const big = e.shiftKey;
		const lg0 = Math.log10(s.pRange[0]);
		const lg1 = Math.log10(s.pRange[1]);
		const dt = big ? 10 : 1;
		if (e.key === 'ArrowRight') temp = clamp(temp + dt, s.tRange[0], s.tRange[1]);
		else if (e.key === 'ArrowLeft') temp = clamp(temp - dt, s.tRange[0], s.tRange[1]);
		else if (e.key === 'ArrowUp') logP = clamp(logP + (big ? 0.5 : 0.05), lg0, lg1);
		else if (e.key === 'ArrowDown') logP = clamp(logP - (big ? 0.5 : 0.05), lg0, lg1);
		else return;
		e.preventDefault();
	}
</script>

<div class="viz-body">
	<svg bind:this={svg} class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Phase diagram of {s.name}; the point at {formatNumber(temp, 3)} °C and {siPressure(pressure)} is {NAMES[phase]}">
		<polygon points={regions.solid} fill="var(--c1)" fill-opacity="0.16" />
		<polygon points={regions.liquid} fill="var(--c3)" fill-opacity="0.16" />
		<polygon points={regions.gas} fill="var(--c5)" fill-opacity="0.14" />
		<polygon points={regions.super} fill="var(--c4)" fill-opacity="0.16" />
		{#each tTicks as t (t)}
			<line x1={xOf(t)} y1={T} x2={xOf(t)} y2={B} stroke="var(--grid)" />
			<text x={xOf(t)} y={B + 16} text-anchor="middle" class="svg-muted">{formatNumber(t, 3)}</text>
		{/each}
		{#each pTicks as lg (lg)}
			<line x1={L} y1={yOf(lg)} x2={R} y2={yOf(lg)} stroke="var(--grid)" />
			<text x={L - 6} y={yOf(lg) + 4} text-anchor="end" class="svg-muted">{tickLabel(lg)}</text>
		{/each}
		<rect x={L} y={T} width={R - L} height={B - T} fill="none" stroke="var(--axis)" />
		<text x={(L + R) / 2} y={H - 8} text-anchor="middle" class="svg-muted">temperature (°C)</text>
		<text x="12" y={(T + B) / 2} text-anchor="middle" class="svg-muted" transform="rotate(-90 12 {(T + B) / 2})">pressure (log scale)</text>

		<line x1={L} y1={yOf(Math.log10(ATM))} x2={R} y2={yOf(Math.log10(ATM))} stroke="var(--axis)" stroke-dasharray="5 4" />
		<text x={R - 4} y={yOf(Math.log10(ATM)) - 5} text-anchor="end" class="svg-muted">1 atm</text>
		{#each atm1 as m (m.text)}
			<circle cx={xOf(m.t)} cy={yOf(Math.log10(ATM))} r="3.5" fill="var(--axis)" />
			<text x={xOf(m.t) + 6} y={yOf(Math.log10(ATM)) + 14} class="svg-muted">{m.text}</text>
		{/each}

		<polyline points={line(curves.sublimation)} fill="none" stroke="var(--text)" stroke-width="2" />
		<polyline points={line(curves.vaporization)} fill="none" stroke="var(--text)" stroke-width="2" />
		<polyline points={line(curves.melting)} fill="none" stroke="var(--text)" stroke-width="2" />
		<line x1={xOf(s.critical.t)} y1={yOf(Math.log10(s.critical.p))} x2={xOf(s.critical.t)} y2={T} stroke="var(--c4)" stroke-dasharray="4 4" />
		<line x1={xOf(s.critical.t)} y1={yOf(Math.log10(s.critical.p))} x2={R} y2={yOf(Math.log10(s.critical.p))} stroke="var(--c4)" stroke-dasharray="4 4" />

		{#each labels as lab (lab.k)}
			<text x={xOf(lab.t)} y={yOf(Math.log10(lab.p))} text-anchor="middle" class="svg-label" font-weight="700" style="fill: {COLORS[lab.k]}">{lab.text}</text>
		{/each}
		{#if yOf(Math.log10(s.critical.p)) - T > 50}
			<text x={(xOf(s.critical.t) + R) / 2} y={(yOf(Math.log10(s.critical.p)) + T) / 2 - 4} text-anchor="middle" class="svg-label" font-weight="700" style="fill: var(--c4)">Supercritical</text>
			<text x={(xOf(s.critical.t) + R) / 2} y={(yOf(Math.log10(s.critical.p)) + T) / 2 + 11} text-anchor="middle" class="svg-label" font-weight="700" style="fill: var(--c4)">fluid</text>
		{:else}
			<text x={(xOf(s.critical.t) + R) / 2} y={(yOf(Math.log10(s.critical.p)) + T) / 2 + 4} text-anchor="middle" class="svg-label" font-size="11" font-weight="700" style="fill: var(--c4)">Supercritical fluid</text>
		{/if}
		<circle cx={xOf(s.triple.t)} cy={yOf(Math.log10(s.triple.p))} r="5" fill="var(--text)" />
		<text x={xOf(s.triple.t) + 8} y={yOf(Math.log10(s.triple.p)) + 15} class="svg-muted">triple point</text>
		<circle cx={xOf(s.critical.t)} cy={yOf(Math.log10(s.critical.p))} r="5" fill="var(--text)" />
		<text x={xOf(s.critical.t) - 8} y={yOf(Math.log10(s.critical.p)) - 8} text-anchor="end" class="svg-muted">critical point</text>
		{#if id === 'water'}
			<text x={xOf(meltingTemperature(s, s.pRange[1])) + 8} y={T + 30} class="svg-muted">← ice–water line tilts left</text>
		{/if}

		<rect
			x={L}
			y={T}
			width={R - L}
			height={B - T}
			fill="transparent"
			style="cursor: crosshair; touch-action: none"
			role="presentation"
			onpointerdown={down}
			onpointermove={(e) => dragging && setFromPointer(e)}
			onpointerup={() => (dragging = false)}
			onpointercancel={() => (dragging = false)}
		/>
		<circle
			cx={xOf(temp)}
			cy={yOf(logP)}
			r="9"
			fill={COLORS[phase]}
			stroke="var(--bg)"
			stroke-width="2.5"
			style="cursor: grab; touch-action: none"
			role="slider"
			tabindex="0"
			aria-label="State point: arrow keys change temperature and pressure"
			aria-valuenow={temp}
			aria-valuetext="{formatNumber(temp, 3)} °C, {siPressure(pressure)}: {NAMES[phase]}"
			onpointerdown={down}
			onpointermove={(e) => dragging && setFromPointer(e)}
			onpointerup={() => (dragging = false)}
			onpointercancel={() => (dragging = false)}
			onkeydown={key}
		/>
	</svg>
	<div class="viz-controls">
		<select class="viz-select" aria-label="Substance" value={id} onchange={(e) => choose(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
			<option value="water">Water (H₂O)</option>
			<option value="carbon-dioxide">Carbon dioxide (CO₂)</option>
		</select>
		{#each presets as p (p.label)}
			<button class="viz-btn" onclick={() => ((temp = p.t), (logP = Math.log10(p.p)))}>{p.label}</button>
		{/each}
		<span class="hint">Drag the dot · arrow keys (Shift for big steps)</span>
	</div>
	<div class="viz-readout">
		<span class="chip"><b>Phase</b> <span style="color: {COLORS[phase]}; font-weight: 700">{NAMES[phase]}</span></span>
		<span class="chip"><b>T</b> {formatNumber(temp, 4)} °C</span>
		<span class="chip"><b>P</b> {siPressure(pressure)} = {formatNumber(pressure / ATM, 3)} atm</span>
		{#if boundary}<span class="chip"><b>Boundary</b> {boundary}</span>{/if}
		<span class="chip"><b>Triple</b> {formatNumber(s.triple.t, 3)} °C, {id === 'water' ? '611.657 Pa' : '5.11 atm (5.18 bar)'}</span>
		<span class="chip"><b>Critical</b> {formatNumber(s.critical.t, 3)} °C, {id === 'water' ? '22.06 MPa' : '72.8 atm'}</span>
	</div>
	<p class="note">
		{#if id === 'water'}
			Water's solid–liquid line slopes backwards: ice is less dense than water, so squeezing it melts it. Lines are where two phases coexist.
		{:else}
			At 1 atm CO₂ never melts: dry ice turns straight to gas at −78.5 °C. Liquid CO₂ needs more than 5.11 atm.
		{/if}
		Pressure is on a log scale: each grid line is 10 times the one below.
	</p>
</div>

<style>
	.hint {
		font-size: 0.85em;
		color: var(--muted);
	}
	.note {
		margin: 0;
		font-size: 0.9em;
		color: var(--muted);
	}
</style>
