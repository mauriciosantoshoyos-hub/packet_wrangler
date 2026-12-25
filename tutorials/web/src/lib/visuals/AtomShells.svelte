<!-- Bohr-model atom for elements 1–20: nucleus, electron shells and valence electrons. -->
<script>
	import Slider from './Slider.svelte';
	import { clamp } from './scale.js';
	import { ELEMENTS, bohrShells, valenceElectrons } from './lifeviz.js';

	/** @type {{ z?: number }} */
	let { z = 6 } = $props();

	// svelte-ignore state_referenced_locally
	let atomic = $state(clamp(Math.round(z), 1, 20));
	let spinning = $state(false);
	// Start moving only in the browser, and not at all if the reader asked for reduced motion.
	$effect(() => {
		if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) spinning = true;
	});
	let angle = $state(0);

	let el = $derived(ELEMENTS[atomic - 1]);
	let shells = $derived(bohrShells(atomic));
	let valence = $derived(valenceElectrons(atomic));
	const radii = [62, 96, 130, 164];
	const cx = 300;
	const cy = 180;

	$effect(() => {
		if (!spinning) return;
		let id = 0;
		let last = performance.now();
		/** @param {number} now */
		const tick = (now) => {
			angle = (angle + ((now - last) / 1000) * 0.35) % (2 * Math.PI);
			last = now;
			id = requestAnimationFrame(tick);
		};
		id = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(id);
	});

	/**
	 * Where electron K of N sits on shell S, turning slower on outer shells.
	 * @param {number} s @param {number} k @param {number} n
	 */
	const electron = (s, k, n) => {
		const a = angle / (s + 1) + (2 * Math.PI * k) / n - Math.PI / 2;
		return { x: cx + radii[s] * Math.cos(a), y: cy + radii[s] * Math.sin(a) };
	};
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 600 360" role="img" aria-label="Bohr model of {el.name}: shells {shells.join(', ')}">
		{#each shells as _, s (s)}
			<circle {cx} {cy} r={radii[s]} fill="none" stroke="var(--grid)" stroke-width="1.5" />
		{/each}
		<circle {cx} {cy} r="36" fill="var(--c4)" fill-opacity="0.25" stroke="var(--c4)" stroke-width="1.5" />
		<text x={cx} y={cy - 4} text-anchor="middle" class="svg-label">{atomic} p⁺</text>
		<text x={cx} y={cy + 14} text-anchor="middle" class="svg-label">{el.mass - atomic} n</text>
		{#each shells as n, s (s)}
			{#each Array(n) as _, k (k)}
				{@const p = electron(s, k, n)}
				<circle cx={p.x} cy={p.y} r="6.5" fill={s === shells.length - 1 ? 'var(--accent)' : 'var(--c1)'} />
			{/each}
		{/each}
		<text x="20" y="40" class="svg-label" font-size="34" font-weight="700">{el.symbol}</text>
		<text x="20" y="62" class="svg-muted">{el.name}</text>
		<text x="20" y="80" class="svg-muted">{el.symbol}-{el.mass}</text>
		<circle cx="470" cy="330" r="6" fill="var(--accent)" />
		<text x="482" y="334" class="svg-muted">valence electron</text>
	</svg>
	<div class="viz-controls">
		<Slider label="Atomic number Z" min={1} max={20} step={1} bind:value={atomic} digits={2} />
		<button class="viz-btn" onclick={() => (spinning = !spinning)}>{spinning ? 'Pause' : 'Spin'}</button>
	</div>
	<div class="viz-readout">
		<span class="chip"><b>Element</b> {el.name} ({el.symbol})</span>
		<span class="chip"><b>Protons</b> {atomic}</span>
		<span class="chip"><b>Neutrons</b> {el.mass - atomic}</span>
		<span class="chip"><b>Electrons</b> {atomic}</span>
		<span class="chip"><b>Shells</b> {shells.join(', ')}</span>
		<span class="chip"><b>Valence</b> {valence}</span>
	</div>
	<p class="svg-muted note">Bohr shells are a simplified model: real electrons occupy orbitals, not neat circles. Neutrons shown are for the most common isotope.</p>
</div>

<style>
	.note {
		margin: 0.4rem 0 0;
		font-size: 0.85em;
		color: var(--muted);
	}
</style>
