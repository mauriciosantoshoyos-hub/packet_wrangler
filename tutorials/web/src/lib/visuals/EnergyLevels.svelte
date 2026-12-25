<!-- Hydrogen's energy levels n = 1 to 6 and the photon given off when the electron drops from an upper to a lower level. -->
<script>
	import { untrack } from 'svelte';
	import { formatNumber } from '#lib/expr.js';
	import { linear } from './scale.js';
	import { hydrogenLevel, hydrogenTransition, wavelengthToRgb, bandOf } from './physviz.js';

	/** @type {{ upper?: number, lower?: number }} */
	let { upper = 3, lower = 2 } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 370;
	const LX0 = 120;
	const LX1 = 430;
	const LEVELS = [1, 2, 3, 4, 5, 6];
	const COLX = [0, 150, 220, 290, 350, 395]; // column for each lower level (index = n)

	/** @param {number} v @param {number} lo @param {number} hi */
	const toInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)));
	let up = $state(untrack(() => toInt(upper, 2, 6)));
	let lo = $state(untrack(() => toInt(lower, 1, toInt(upper, 2, 6) - 1)));

	const y = linear([-13.6, 0], [335, 50]);

	// Spread the level labels so the crowded upper levels stay readable.
	const labelY = LEVELS.reduce((acc, n, i) => {
		const want = y(hydrogenLevel(n)) + 4;
		return [...acc, i === 0 ? want : Math.min(want, acc[i - 1] - 13)];
	}, /** @type {number[]} */ ([]));

	let tr = $derived(hydrogenTransition(up, lo));
	let colour = $derived(wavelengthToRgb(tr.wavelengthNm));
	let visible = $derived(tr.wavelengthNm >= 380 && tr.wavelengthNm <= 700);
	let bandName = $derived(bandOf(tr.wavelengthNm * 1e-9).name);
	let stroke = $derived(visible && colour ? colour : 'var(--accent)');

	/** x of the arrow for a transition, inside its series column. */
	/** @param {number} u @param {number} l */
	const arrowX = (u, l) => COLX[l] + (u - l - 1) * 7;
	let ax = $derived(arrowX(up, lo));
	let yTop = $derived(y(hydrogenLevel(up)));
	let yBot = $derived(y(hydrogenLevel(lo)));
	let yMid = $derived((yTop + yBot) / 2);
	let wiggle = $derived.by(() => {
		const pts = [];
		for (let i = 0; i <= 60; i++) pts.push(`${(ax + 8 + i).toFixed(1)},${(yMid + 5 * Math.sin(i / 2.2)).toFixed(1)}`);
		return pts.join(' ');
	});

	const all = LEVELS.flatMap((u) => LEVELS.filter((l) => l < u && l <= 5).map((l) => ({ u, l })));

	const balmer = [3, 4, 5, 6].map((u) => ({ u, nm: hydrogenTransition(u, 2).wavelengthNm }));
	const SX = linear([380, 700], [450, 590]);

	/** @param {Event} ev */
	function setUpper(ev) {
		up = Number(/** @type {HTMLSelectElement} */ (ev.currentTarget).value);
		if (lo >= up) lo = up - 1;
	}
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Hydrogen energy levels; electron drops from n = {up} to n = {lo}">
		<defs>
			<marker id="{uid}-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
				<path d="M0 0 L10 5 L0 10 z" fill={stroke} />
			</marker>
		</defs>

		<line x1={LX0} y1={y(0)} x2={LX1} y2={y(0)} stroke="var(--muted)" stroke-dasharray="4 4" />
		<text class="svg-muted" x={LX1 + 6} y={y(0) - 6}>0 eV: electron set free</text>
		{#each LEVELS as n, i (n)}
			{@const ly = y(hydrogenLevel(n))}
			<line x1={LX0} y1={ly} x2={LX1} y2={ly} stroke={n === up || n === lo ? 'var(--text)' : 'var(--axis)'} stroke-width={n === up || n === lo ? 2.5 : 1.5} />
			<line x1={LX0 - 4} y1={labelY[i] - 4} x2={LX0} y2={ly} stroke="var(--grid)" />
			<text class="svg-label" x={LX0 - 8} y={labelY[i]} text-anchor="end" font-weight={n === up || n === lo ? 'bold' : 'normal'}>n={n}  {formatNumber(hydrogenLevel(n))} eV</text>
		{/each}

		{#each all as t (t.u * 10 + t.l)}
			<line x1={arrowX(t.u, t.l)} y1={y(hydrogenLevel(t.u))} x2={arrowX(t.u, t.l)} y2={y(hydrogenLevel(t.l))} stroke="var(--muted)" stroke-opacity="0.35" />
		{/each}
		<text class="svg-muted" x={COLX[1]} y="352" text-anchor="middle">Lyman (UV)</text>
		<text class="svg-muted" x={COLX[2] + 10} y={y(hydrogenLevel(2)) + 16} text-anchor="middle">Balmer</text>
		<text class="svg-muted" x={COLX[3] + 6} y={y(hydrogenLevel(3)) + 15} text-anchor="middle">Paschen</text>

		<line x1={ax} y1={yTop} x2={ax} y2={yBot - 2} stroke={stroke} stroke-width="3.5" marker-end="url(#{uid}-a)" />
		<polyline points={wiggle} fill="none" stroke={stroke} stroke-width="2" />
		<text class="svg-label" x={ax + 72} y={yMid + 4}>photon</text>

		<!-- hydrogen's visible (Balmer) lines -->
		<text class="svg-muted" x="520" y="232" text-anchor="middle">hydrogen's visible lines</text>
		<rect x="450" y="240" width="140" height="34" fill="black" />
		{#each balmer as b (b.u)}
			<line x1={SX(b.nm)} y1="240" x2={SX(b.nm)} y2="274" stroke={wavelengthToRgb(b.nm)} stroke-width={up === b.u && lo === 2 ? 4 : 2} />
		{/each}
		{#if lo === 2}
			<polygon points="{SX(tr.wavelengthNm) - 5},286 {SX(tr.wavelengthNm) + 5},286 {SX(tr.wavelengthNm)},278" fill="var(--text)" />
		{/if}
		<text class="svg-muted" x="450" y="300">380 nm</text>
		<text class="svg-muted" x="590" y="300" text-anchor="end">700 nm</text>
	</svg>

	<div class="viz-controls">
		<label class="viz-select-label">from
			<select class="viz-select" value={up} onchange={setUpper} aria-label="Upper level">
				{#each [2, 3, 4, 5, 6] as n (n)}<option value={n}>n = {n}</option>{/each}
			</select>
		</label>
		<label class="viz-select-label">down to
			<select class="viz-select" bind:value={lo} aria-label="Lower level">
				{#each LEVELS.filter((n) => n < up) as n (n)}<option value={n}>n = {n}</option>{/each}
			</select>
		</label>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>series</b> {tr.series}</span>
		<span class="chip"><b>ΔE</b> {formatNumber(tr.energyEv)} eV</span>
		<span class="chip"><b>λ = 1240 eV·nm / ΔE</b> {formatNumber(tr.wavelengthNm)} nm</span>
		<span class="chip"><b>band</b> {bandName}</span>
		{#if visible && colour}
			<span class="chip"><b>colour</b> <span class="swatch" style="background: {colour}"></span></span>
		{/if}
	</div>
</div>

<style>
	.swatch {
		display: inline-block;
		width: 1.6em;
		height: 0.9em;
		vertical-align: middle;
		border-radius: 3px;
		border: 1px solid var(--axis);
	}
	.viz-select-label {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
	}
</style>
