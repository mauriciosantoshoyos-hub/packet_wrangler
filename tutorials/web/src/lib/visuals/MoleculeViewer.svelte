<!-- Rotatable 3-D ball-and-stick molecule: VSEPR shape, bond angles and lone pairs (drag or arrow keys to turn). -->
<script>
	import { MOLECULES, moleculeById, projectMolecule, chirality, CPK } from './chemviz.js';

	/** @type {{ molecule?: string, showLonePairs?: boolean }} */
	let { molecule = 'water', showLonePairs = true } = $props();

	const W = 600;
	const H = 360;
	// svelte-ignore state_referenced_locally
	const start = moleculeById(molecule);
	let id = $state(start.id);
	// svelte-ignore state_referenced_locally
	let lonePairs = $state(showLonePairs);
	let yaw = $state(start.view[0]);
	let pitch = $state(start.view[1]);
	let spinning = $state(false);
	let touched = $state(false);

	let mol = $derived(moleculeById(id));
	let items = $derived(projectMolecule(mol, yaw, pitch, { width: W, height: H, lonePairs }));
	let hand = $derived(mol.mirror ? chirality(mol, 0, [4, 3, 2, 1]) : null);

	// Gentle auto-spin in the browser until the reader touches it, never with reduced motion.
	$effect(() => {
		if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) spinning = true;
	});
	$effect(() => {
		if (!spinning || touched) return;
		let raf = 0;
		let last = performance.now();
		/** @param {number} now */
		const tick = (now) => {
			yaw = (yaw + ((now - last) / 1000) * 0.4) % (2 * Math.PI);
			last = now;
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});

	/** @param {string} next */
	function choose(next) {
		id = next;
		[yaw, pitch] = moleculeById(next).view;
	}

	/** @type {{ x: number, y: number } | null} */
	let drag = $state(null);
	/** @param {PointerEvent} e */
	function down(e) {
		touched = true;
		drag = { x: e.clientX, y: e.clientY };
		/** @type {Element} */ (e.currentTarget).setPointerCapture(e.pointerId);
	}
	/** @param {PointerEvent} e */
	function move(e) {
		if (!drag) return;
		yaw += (e.clientX - drag.x) * 0.01;
		pitch += (e.clientY - drag.y) * 0.01;
		drag = { x: e.clientX, y: e.clientY };
	}
	/** @param {KeyboardEvent} e */
	function key(e) {
		const step = e.shiftKey ? 0.5 : 0.12;
		if (e.key === 'ArrowLeft') yaw -= step;
		else if (e.key === 'ArrowRight') yaw += step;
		else if (e.key === 'ArrowUp') pitch -= step;
		else if (e.key === 'ArrowDown') pitch += step;
		else return;
		touched = true;
		e.preventDefault();
	}
	/** @param {string} el */
	const color = (el) => CPK[el] ?? CPK.C;
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="{mol.name}, {mol.formula}: {mol.shape}, {mol.angles}">
		{#if mol.mirror}
			<line x1={W / 2} y1="20" x2={W / 2} y2={H - 30} stroke="var(--axis)" stroke-dasharray="6 5" />
			<text x={W / 2} y="14" text-anchor="middle" class="svg-muted">mirror</text>
			<text x={W / 4} y={H - 12} text-anchor="middle" class="svg-label">{hand}-enantiomer</text>
			<text x={(3 * W) / 4} y={H - 12} text-anchor="middle" class="svg-label">{hand === 'R' ? 'S' : 'R'}-enantiomer</text>
		{/if}
		{#each items as it, i (i)}
			{#if it.kind === 'bond'}
				{#each it.lines as [x1, y1, x2, y2], j (j)}
					<line {x1} {y1} {x2} {y2} stroke="var(--axis)" stroke-width={it.width} stroke-linecap="round" />
				{/each}
			{:else if it.kind === 'ring'}
				<polyline points={it.points} fill="none" stroke="var(--accent)" stroke-width={it.width} />
			{:else if it.kind === 'lp'}
				<g transform="translate({it.x} {it.y}) rotate({(Math.atan2(it.uy, it.ux) * 180) / Math.PI})">
					<ellipse rx={it.r * 1.5} ry={it.r} fill="var(--c4)" fill-opacity="0.22" stroke="var(--c4)" stroke-width="1.2" />
					<circle cx="0" cy={-it.r * 0.4} r={Math.max(1.6, it.r * 0.22)} fill="var(--c4)" />
					<circle cx="0" cy={it.r * 0.4} r={Math.max(1.6, it.r * 0.22)} fill="var(--c4)" />
				</g>
			{:else}
				<circle cx={it.x} cy={it.y} r={it.r} fill={color(it.el).fill} stroke={color(it.el).stroke} stroke-width="1.2" />
				<circle cx={it.x - it.r * 0.35} cy={it.y - it.r * 0.35} r={it.r * 0.3} fill="#ffffff" fill-opacity="0.35" />
				{#if it.r > 10}
					<text x={it.x} y={it.y + it.r * 0.3} text-anchor="middle" font-size={Math.min(18, it.r * 0.8)} font-weight="600" style="fill: {color(it.el).text}">{it.el}</text>
				{/if}
			{/if}
		{/each}
		<rect
			x="0"
			y="0"
			width={W}
			height={H}
			fill="transparent"
			style="cursor: {drag ? 'grabbing' : 'grab'}; touch-action: none"
			role="button"
			tabindex="0"
			aria-label="Turn the molecule: drag, or use the arrow keys"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={() => (drag = null)}
			onpointercancel={() => (drag = null)}
			onkeydown={key}
		/>
	</svg>
	<div class="viz-controls">
		<select class="viz-select" aria-label="Molecule" value={id} onchange={(e) => choose(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
			{#each MOLECULES as m (m.id)}<option value={m.id}>{m.name} ({m.formula})</option>{/each}
		</select>
		<button class="viz-btn" aria-pressed={lonePairs} disabled={!mol.lps.length} onclick={() => (lonePairs = !lonePairs)}>Lone pairs</button>
		<button class="viz-btn" onclick={() => ((touched = true), ([yaw, pitch] = mol.view))}>Reset view</button>
		<span class="svg-muted hint">Drag to turn · arrow keys work too</span>
	</div>
	<div class="viz-readout">
		<span class="chip"><b>Formula</b> {mol.formula}</span>
		<span class="chip"><b>Shape</b> {mol.shape}</span>
		<span class="chip"><b>Bond angles</b> {mol.angles}</span>
		<span class="chip"><b>Lone pairs</b> {mol.lonePairs}</span>
	</div>
	<p class="note">{mol.note}</p>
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
