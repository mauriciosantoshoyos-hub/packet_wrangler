<!-- Titration of 25 mL of 0.1 M acid with 0.1 M NaOH: pH curve, equivalence, half-equivalence and indicator colour. -->
<script>
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { linear, clamp } from './scale.js';
	import { titrationPH, titrationCurve, titrationStage, equivalenceVolume, INDICATORS, indicatorColor } from './chemviz.js';

	/** @type {{ acid?: 'strong' | 'weak', pKa?: number, indicator?: 'phenolphthalein' | 'methyl-orange' | 'bromothymol-blue' }} */
	let { acid = 'weak', pKa = 4.76, indicator = 'phenolphthalein' } = $props();

	const uid = $props.id();
	// svelte-ignore state_referenced_locally
	let kind = $state(acid === 'strong' ? 'strong' : 'weak');
	// svelte-ignore state_referenced_locally
	let pk = $state(clamp(pKa, 2, 10));
	// svelte-ignore state_referenced_locally
	let ind = $state(indicator in INDICATORS ? indicator : 'phenolphthalein');
	let vb = $state(0);

	const VMAX = 50;
	const L = 46;
	const R = 372;
	const T = 18;
	const B = 316;
	const x = linear([0, VMAX], [L, R]);
	const y = linear([0, 14], [B, T]);

	let setup = $derived({ acid: /** @type {'strong' | 'weak'} */ (kind), pKa: pk });
	let veq = $derived(equivalenceVolume(setup));
	let curve = $derived(titrationCurve(setup, VMAX, 250));
	let path = $derived(curve.map(([v, p], i) => `${i ? 'L' : 'M'}${x(v).toFixed(1)} ${y(p).toFixed(1)}`).join(''));
	let pH = $derived(titrationPH(setup, vb));
	let stage = $derived(titrationStage(setup, vb));
	let info = $derived(INDICATORS[ind]);
	let colour = $derived(indicatorColor(info, pH));
	let pHeq = $derived(titrationPH(setup, veq));
	let hh = $derived(kind === 'weak' && vb > 0 && vb < veq ? pk + Math.log10(vb / (veq - vb)) : null);

	// Burette and flask: the burette empties and the flask fills as base is added.
	let buretteTop = $derived(28 + (vb / VMAX) * 112);
	let level = $derived(318 - 34 - (vb / VMAX) * 56);
	/** @param {number} yy height inside the flask @returns {number} half-width of the flask there */
	const halfWidth = (yy) => (yy <= 222 ? 15 : 15 + ((yy - 222) / (330 - 222)) * 70);
	let liquid = $derived(`M${495 - halfWidth(level)} ${level} L${495 + halfWidth(level)} ${level} L${495 + 82} 326 Q495 334 ${495 - 82} 326 Z`);
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 600 360" role="img" aria-label="Titration curve: after {formatNumber(vb, 3)} mL NaOH the pH is {formatNumber(pH, 3)}">
		<defs>
			<linearGradient id="{uid}-band" x1="0" y1="1" x2="0" y2="0">
				<stop offset="0" stop-color={indicatorColor(info, info.lo).css} />
				<stop offset="1" stop-color={indicatorColor(info, info.hi).css} />
			</linearGradient>
		</defs>
		{#each [0, 2, 4, 6, 8, 10, 12, 14] as p (p)}
			<line x1={L} y1={y(p)} x2={R} y2={y(p)} stroke="var(--grid)" />
			<text x={L - 6} y={y(p) + 4} text-anchor="end" class="svg-muted">{p}</text>
		{/each}
		{#each [0, 10, 20, 30, 40, 50] as v (v)}
			<text x={x(v)} y={B + 15} text-anchor="middle" class="svg-muted">{v}</text>
		{/each}
		<rect x={L} y={y(info.hi)} width={R - L} height={y(info.lo) - y(info.hi)} fill="url(#{uid}-band)" opacity="0.55" />
		<text x={R - 4} y={y(info.hi) - 4} text-anchor="end" class="svg-muted">{info.name} changes here</text>
		{#if kind === 'weak'}
			<rect x={x(veq / 11)} y={T} width={x((10 * veq) / 11) - x(veq / 11)} height={B - T} fill="var(--c3)" fill-opacity="0.08" />
			<text x={x(veq / 2)} y={T + 14} text-anchor="middle" class="svg-muted">buffer region</text>
			<circle cx={x(veq / 2)} cy={y(titrationPH(setup, veq / 2))} r="5" fill="var(--c3)" />
			<text x={x(veq / 2) + 8} y={y(titrationPH(setup, veq / 2)) + 16} class="svg-muted">half-equivalence: pH = pKa</text>
		{/if}
		<line x1={x(veq)} y1={T} x2={x(veq)} y2={B} stroke="var(--axis)" stroke-dasharray="5 4" />
		<circle cx={x(veq)} cy={y(pHeq)} r="5" fill="var(--accent)" />
		<text x={x(veq) + 7} y={y(pHeq) + 4} class="svg-muted">equivalence, pH {formatNumber(pHeq, 3)}</text>
		<line x1={L} y1={y(7)} x2={R} y2={y(7)} stroke="var(--axis)" stroke-width="0.8" stroke-dasharray="2 3" />
		<path d={path} fill="none" stroke="var(--c1)" stroke-width="2.5" />
		<line x1={x(vb)} y1={B} x2={x(vb)} y2={y(pH)} stroke="var(--c2)" stroke-dasharray="3 3" />
		<circle cx={x(vb)} cy={y(pH)} r="7" fill="var(--c2)" stroke="var(--bg)" stroke-width="2" />
		<rect x={L} y={T} width={R - L} height={B - T} fill="none" stroke="var(--axis)" />
		<text x={(L + R) / 2} y="350" text-anchor="middle" class="svg-muted">NaOH added (mL)</text>
		<text x="12" y={(T + B) / 2} text-anchor="middle" class="svg-muted" transform="rotate(-90 12 {(T + B) / 2})">pH</text>

		<!-- burette -->
		<rect x="487" y="20" width="16" height="124" rx="3" fill="none" stroke="var(--axis)" stroke-width="1.5" />
		<rect x="489" y={buretteTop} width="12" height={142 - buretteTop} fill="var(--c1)" fill-opacity="0.18" />
		<path d="M491 144 L499 144 L496 162 L494 162 Z" fill="var(--axis)" />
		<text x="510" y="40" class="svg-muted">0.1 M NaOH</text>
		<text x="510" y="56" class="svg-muted">{formatNumber(vb, 3)} mL used</text>
		<!-- flask -->
		<path d={liquid} fill="var(--c1)" fill-opacity="0.08" />
		<path d={liquid} fill={colour.css} />
		<path d="M480 186 L480 222 L413 326 Q495 334 577 326 L510 222 L510 186" fill="none" stroke="var(--axis)" stroke-width="2" stroke-linejoin="round" />
		<text x="495" y="350" text-anchor="middle" class="svg-label">pH {formatNumber(pH, 3)}</text>
		<text x="408" y="200" text-anchor="end" class="svg-muted">25 mL</text>
		<text x="408" y="214" text-anchor="end" class="svg-muted">0.1 M acid</text>
	</svg>
	<div class="viz-controls">
		<Slider label="NaOH added" min={0} max={VMAX} step={0.1} bind:value={vb} unit="mL" digits={3} />
		{#if kind === 'weak'}<button class="viz-btn" onclick={() => (vb = veq / 2)}>Half-equivalence</button>{/if}
		<button class="viz-btn" onclick={() => (vb = veq)}>Equivalence</button>
	</div>
	<div class="viz-controls">
		<select class="viz-select" aria-label="Acid" bind:value={kind}>
			<option value="strong">Strong acid (HCl)</option>
			<option value="weak">Weak acid (HA)</option>
		</select>
		{#if kind === 'weak'}<Slider label="pKa" min={2} max={10} step={0.01} bind:value={pk} digits={3} />{/if}
		<select class="viz-select" aria-label="Indicator" bind:value={ind}>
			{#each Object.entries(INDICATORS) as [key, it] (key)}<option value={key}>{it.name} ({it.lo}–{it.hi})</option>{/each}
		</select>
	</div>
	<div class="viz-readout">
		<span class="chip"><b>pH</b> {formatNumber(pH, 3)}</span>
		<span class="chip"><b>Stage</b> {stage}</span>
		{#if hh !== null}<span class="chip"><b>Henderson–Hasselbalch</b> pKa + log([A⁻]/[HA]) = {formatNumber(hh, 3)}</span>{/if}
		<span class="chip"><b>{info.name}</b> {colour.name}</span>
	</div>
	<p class="note">An indicator suits a titration when its colour change sits on the steep part of the curve around equivalence: phenolphthalein for a weak acid, almost any of the three for a strong acid.</p>
</div>

<style>
	.note {
		margin: 0;
		font-size: 0.9em;
		color: var(--muted);
	}
</style>
