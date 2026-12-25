<!-- AC to DC: a 12 V peak, 50 Hz sine, its half- or full-wave rectified output, and the capacitor-smoothed output with its ripple. -->
<script>
	import Slider from './Slider.svelte';
	import { clamp, linear } from './scale.js';
	import { rectifierSim } from './structviz.js';
	import { formatSI, roundSig } from './lifeviz.js';

	/** @type {{ mode?: 'half' | 'full', c?: number, load?: number }} */
	let { mode = 'full', c = 0.0001, load = 1000 } = $props();

	let m = $derived(mode === 'half' ? 'half' : 'full');
	let lc = $derived(clamp(Math.log10(Number(c) > 0 ? Number(c) : 1e-4), -6, -2));
	let lr = $derived(clamp(Math.log10(Number(load) > 0 ? Number(load) : 1000), 1, 4));
	let C = $derived(roundSig(10 ** lc));
	let R = $derived(roundSig(10 ** lr));
	let sim = $derived(rectifierSim({ mode: /** @type {'half' | 'full'} */ (m), c: C, load: R }));

	const X0 = 60;
	const X1 = 580;
	const fx = linear([0, 0.06], [X0, X1]);
	const inY = linear([-13, 13], [130, 20]);
	const outY = linear([0, 12], [330, 170]);
	/** @param {number[]} vs @param {(v: number) => number} fy */
	const path = (vs, fy) => vs.map((v, k) => `${k ? 'L' : 'M'}${fx(sim.t[k]).toFixed(1)} ${fy(v).toFixed(1)}`).join(' ');

	let hi = $derived(Math.max(...sim.smooth));
	let lo = $derived(Math.min(...sim.smooth));
	let rough = $derived(sim.rippleEstimate > 0.25 * sim.vpk);
	/** @param {number} v */
	const fmtC = (v) => formatSI(roundSig(10 ** v), 'F');
	/** @param {number} v */
	const fmtR = (v) => formatSI(roundSig(10 ** v), 'Ω');
	/** @param {number} x @param {string} u */
	const si = (x, u) => formatSI(x, u);
</script>

<div class="viz-body">
	<div class="viz-controls">
		<select class="viz-select" bind:value={m} aria-label="Rectifier">
			<option value="full">Full-wave bridge (4 diodes)</option>
			<option value="half">Half-wave (1 diode)</option>
		</select>
		<Slider label="C" min={-6} max={-2} step={0.01} bind:value={lc} format={fmtC} />
		<Slider label="Load" min={1} max={4} step={0.01} bind:value={lr} format={fmtR} />
	</div>

	<svg class="viz-svg" viewBox="0 0 600 370" role="img" aria-label="{m === 'full' ? 'Full' : 'Half'}-wave rectifier, C {si(C, 'F')}, load {si(R, 'Ω')}: ripple {si(sim.ripple, 'V')} peak to peak">
		<!-- input -->
		<text class="svg-label" x={X0} y="14">Input: 12 V peak, 50 Hz</text>
		<line class="axis" x1={X0} y1={inY(0)} x2={X1} y2={inY(0)} />
		{#each [12, -12] as v (v)}
			<line class="grid" x1={X0} y1={inY(v)} x2={X1} y2={inY(v)} />
			<text class="svg-muted" x={X0 - 6} y={inY(v) + 4} text-anchor="end">{v > 0 ? '+' : '−'}12 V</text>
		{/each}
		<text class="svg-muted" x={X0 - 6} y={inY(0) + 4} text-anchor="end">0</text>
		<path class="wave vin" d={path(sim.vin, inY)} />

		<!-- output -->
		<text class="svg-label" x={X0} y="160">Output across the load</text>
		{#each [0, 4, 8, 12] as v (v)}
			<line class={v === 0 ? 'axis' : 'grid'} x1={X0} y1={outY(v)} x2={X1} y2={outY(v)} />
			<text class="svg-muted" x={X0 - 6} y={outY(v) + 4} text-anchor="end">{v} V</text>
		{/each}
		<path class="wave rect" d={path(sim.rect, outY)} />
		<rect class="band" x={X0} y={outY(hi)} width={X1 - X0} height={Math.max(0.5, outY(lo) - outY(hi))} />
		<path class="wave smooth" d={path(sim.smooth, outY)} />
		<text class="svg-muted" x={X1} y={outY(hi) - 5} text-anchor="end">ripple {si(sim.ripple, 'V')}</text>

		{#each [0, 10, 20, 30, 40, 50, 60] as ms (ms)}
			<line class="axis" x1={fx(ms / 1000)} y1="330" x2={fx(ms / 1000)} y2="335" />
			<text class="svg-muted" x={fx(ms / 1000)} y="349" text-anchor="middle">{ms} ms</text>
		{/each}
		<g class="legend">
			<line x1="330" y1="364" x2="352" y2="364" class="wave rect" />
			<text class="svg-muted" x="356" y="368">rectified (no capacitor)</text>
			<line x1="476" y1="364" x2="498" y2="364" class="wave smooth" />
			<text class="svg-muted" x="502" y="368">smoothed</text>
		</g>
	</svg>

	<div class="viz-readout">
		<span class="chip"><b>Peak out</b> 12 − {sim.drop} = {si(sim.vpk, 'V')} ({m === 'full' ? 'two diode drops' : 'one diode drop'})</span>
		<span class="chip"><b>Ripple (simulated)</b> {si(sim.ripple, 'V')}</span>
		<span class="chip"><b>≈ I / (f C)</b> {si(sim.rippleEstimate, 'V')}{rough ? ' (rough: only good for small ripple)' : ''}</span>
		<span class="chip"><b>f</b> {sim.rippleFreq} Hz ripple</span>
		<span class="chip"><b>Load current</b> {si(sim.current, 'A')}</span>
		<span class="chip"><b>Average DC</b> {si(sim.avg, 'V')}</span>
		<span class="chip"><b>RC</b> {si(R * C, 's')}</span>
	</div>
</div>

<style>
	.axis {
		stroke: var(--axis);
	}
	.grid {
		stroke: var(--grid);
	}
	.wave {
		fill: none;
		stroke-linejoin: round;
	}
	.vin {
		stroke: var(--c1);
		stroke-width: 2;
	}
	.rect {
		stroke: var(--c2);
		stroke-width: 1.5;
		stroke-dasharray: 5 4;
	}
	.smooth {
		stroke: var(--ok);
		stroke-width: 3;
	}
	.band {
		fill: color-mix(in srgb, var(--warn) 22%, transparent);
	}
</style>
