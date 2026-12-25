<!-- Orbital box diagram for elements 1–36: Aufbau order, Hund's rule and Pauli pairs, with the electron configuration. -->
<script>
	import Slider from './Slider.svelte';
	import { clamp } from './scale.js';
	import { ELEMENTS_36, electronConfiguration, orbitalBoxes, configString, unpairedElectrons, isAufbauException } from './chemviz.js';

	/** @type {{ z?: number }} */
	let { z = 8 } = $props();

	// svelte-ignore state_referenced_locally
	let atomic = $state(clamp(Math.round(z), 1, 36));
	let el = $derived(ELEMENTS_36[atomic - 1]);
	let subs = $derived(electronConfiguration(atomic));
	let full = $derived(configString(atomic));
	let short = $derived(configString(atomic, true));
	let unpaired = $derived(unpairedElectrons(atomic));
	let exception = $derived(isAufbauException(atomic));
	// The subshell that took the newest electron: the highest-energy one that holds any.
	let newest = $derived(exception ? '3d' : (subs.findLast((s) => s.electrons > 0)?.name ?? ''));

	const BOX = 30;
	const COL = /** @type {Record<number, number>} */ ({ 0: 90, 1: 200, 2: 360 });
	/** @param {number} i position in Aufbau order */
	const rowY = (i) => 322 - i * 39;
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 600 360" role="img" aria-label="Orbital diagram of {el.name}: {full}">
		<line x1="22" y1="330" x2="22" y2="40" stroke="var(--axis)" stroke-width="1.5" />
		<path d="M16 48 L22 34 L28 48 Z" fill="var(--axis)" />
		<text x="16" y="200" class="svg-muted" text-anchor="middle" transform="rotate(-90 16 200)">energy</text>
		{#each subs as s, i (s.name)}
			{@const y = rowY(i)}
			{@const x0 = COL[s.l]}
			{@const hot = s.name === newest}
			<text x={x0 - 8} y={y + 5} text-anchor="end" class="svg-label" font-weight={hot ? 700 : 400}>{s.name}</text>
			{#each orbitalBoxes(s.electrons, s.l) as b, k (k)}
				{@const bx = x0 + k * BOX}
				<rect
					x={bx}
					y={y - BOX / 2}
					width={BOX}
					height={BOX}
					fill={hot ? 'var(--accent)' : 'var(--panel-2)'}
					fill-opacity={hot ? 0.14 : 1}
					stroke={s.electrons ? 'var(--axis)' : 'var(--grid)'}
					stroke-dasharray={s.electrons ? '' : '3 3'}
				/>
				{#if b.up}
					<line x1={bx + 10} y1={y + 10} x2={bx + 10} y2={y - 8} stroke="var(--c1)" stroke-width="2.2" />
					<path d="M{bx + 5} {y - 4} L{bx + 10} {y - 12} L{bx + 15} {y - 4} Z" fill="var(--c1)" />
				{/if}
				{#if b.down}
					<line x1={bx + 20} y1={y - 10} x2={bx + 20} y2={y + 8} stroke="var(--c2)" stroke-width="2.2" />
					<path d="M{bx + 15} {y + 4} L{bx + 20} {y + 12} L{bx + 25} {y + 4} Z" fill="var(--c2)" />
				{/if}
			{/each}
			<text x={x0 + (2 * s.l + 1) * BOX + 8} y={y + 5} class="svg-muted">{s.electrons}/{s.capacity}</text>
		{/each}
		<rect x="452" y="214" width="128" height="116" rx="10" fill="var(--panel-2)" stroke="var(--axis)" />
		<text x="462" y="236" class="svg-muted">{atomic}</text>
		<text x="516" y="284" text-anchor="middle" class="svg-label" font-size="44" font-weight="700">{el.symbol}</text>
		<text x="516" y="314" text-anchor="middle" class="svg-muted">{el.name}</text>
		<line x1="452" y1="44" x2="470" y2="44" stroke="var(--c1)" stroke-width="2.2" />
		<text x="476" y="48" class="svg-muted">↑ spin up</text>
		<text x="476" y="66" class="svg-muted">↓ spin down</text>
		<line x1="452" y1="62" x2="470" y2="62" stroke="var(--c2)" stroke-width="2.2" />
	</svg>
	<div class="viz-controls">
		<Slider label="Atomic number Z" min={1} max={36} step={1} bind:value={atomic} digits={0} />
		<button class="viz-btn" disabled={atomic <= 1} onclick={() => (atomic = Math.max(1, atomic - 1))}>− electron</button>
		<button class="viz-btn" disabled={atomic >= 36} onclick={() => (atomic = Math.min(36, atomic + 1))}>+ electron</button>
	</div>
	<div class="viz-readout">
		<span class="chip"><b>Element</b> {el.name} ({el.symbol}), Z = {atomic}</span>
		<span class="chip"><b>Configuration</b> {full}</span>
		<span class="chip"><b>Short form</b> {short}</span>
		<span class="chip"><b>Unpaired</b> {unpaired}</span>
		{#if exception}
			<span class="chip warn"><b>Exception</b> one 4s electron moves to 3d: a {atomic === 24 ? 'half-filled' : 'filled'} 3d set is more stable</span>
		{/if}
	</div>
	<p class="note">Fill lowest energy first (Aufbau: 1s 2s 2p 3s 3p 4s 3d 4p). In a set of equal orbitals, one electron each with parallel spins before any pair up (Hund). At most two per box, with opposite spins (Pauli).</p>
</div>

<style>
	.warn {
		border-color: var(--warn);
	}
	.note {
		margin: 0;
		font-size: 0.9em;
		color: var(--muted);
	}
</style>
