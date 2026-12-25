<!-- Labelled animal or plant cell: click an organelle (or its name) to read what it does. -->
<script>
	/** @type {{ kind?: 'animal' | 'plant' }} */
	let { kind = 'animal' } = $props();

	/**
	 * @typedef {{ t: 'circle' | 'ellipse' | 'path' | 'rect', a: Record<string, string | number> }} Shape
	 * @typedef {{ id: string, name: string, fn: string, color: string, shapes: Shape[] }} Organelle
	 */

	const FN = {
		membrane: 'A phospholipid bilayer with embedded proteins that surrounds the cell and controls what enters and leaves.',
		nucleus: "Holds the cell's DNA inside a double membrane (the nuclear envelope) and controls which genes are expressed; mRNA leaves through nuclear pores.",
		nucleolus: 'A dense region inside the nucleus where ribosomal RNA is made and ribosome subunits are assembled.',
		rough: 'Membrane sheets studded with ribosomes; it makes proteins bound for membranes, lysosomes or export, and starts folding them.',
		smooth: 'Tubular membranes with no ribosomes; it makes lipids and steroids, breaks down some drugs and toxins, and stores calcium ions.',
		golgi: 'A stack of flattened sacs that modifies, sorts and packages proteins and lipids from the ER into vesicles for their destinations.',
		mito: "Carry out aerobic respiration, making most of the cell's ATP; they have their own DNA and a folded inner membrane (cristae).",
		ribo: 'Read mRNA and link amino acids into proteins; free ribosomes make proteins that stay in the cytosol.',
		lyso: 'Membrane sacs of digestive enzymes that break down worn-out organelles, food particles and engulfed microbes.',
		centrioles: 'A pair of short microtubule cylinders at right angles; in the centrosome they help organise the spindle that separates chromosomes during division.',
		wall: 'A rigid layer, mainly cellulose, outside the membrane; it gives the plant cell its shape and stops it bursting when it takes in water.',
		chloro: 'Carry out photosynthesis: chlorophyll in their stacked thylakoids captures light, and the energy is used to make sugar from CO₂ and water.',
		vacuole: "A large sac of cell sap that stores water, ions and wastes; its water pressure (turgor) presses outward and keeps the cell firm."
	};

	/** @param {number} cx @param {number} cy @param {number} rot @returns {Shape[]} */
	const mito = (cx, cy, rot) => [
		{ t: 'ellipse', a: { cx, cy, rx: 30, ry: 14, transform: `rotate(${rot} ${cx} ${cy})`, 'fill-opacity': 0.35 } },
		{ t: 'path', a: { d: `M${cx - 22} ${cy} l6 -8 l6 16 l6 -16 l6 16 l6 -16 l6 16 l6 -8`, transform: `rotate(${rot} ${cx} ${cy})`, fill: 'none' } }
	];
	/** @param {number} cx @param {number} cy @param {number} rot @returns {Shape[]} */
	const chloro = (cx, cy, rot) => [
		{ t: 'ellipse', a: { cx, cy, rx: 34, ry: 17, transform: `rotate(${rot} ${cx} ${cy})`, 'fill-opacity': 0.35 } },
		...[-16, -5, 6, 17].map((dx) => /** @type {Shape} */ ({ t: 'rect', a: { x: cx + dx - 4, y: cy - 7, width: 8, height: 14, rx: 2, transform: `rotate(${rot} ${cx} ${cy})`, 'fill-opacity': 0.8 } }))
	];
	/** @param {number} cx @param {number} cy @param {number} r0 @param {number} a0 @param {number} a1 @param {boolean} dots @returns {Shape[]} */
	const er = (cx, cy, r0, a0, a1, dots) =>
		[0, 1, 2].flatMap((k) => {
			const r = r0 + k * 12;
			/** @param {number} deg */
			const p = (deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
			const [x0, y0] = p(a0);
			const [x1, y1] = p(a1);
			/** @type {Shape[]} */
			const arc = [{ t: 'path', a: { d: `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`, fill: 'none', 'stroke-width': 4 } }];
			const n = Math.round(((a1 - a0) / 180) * Math.PI * r / 11);
			return dots
				? [...arc, ...Array.from({ length: n }, (_, i) => { const [x, y] = p(a0 + ((a1 - a0) * (i + 0.5)) / n); return /** @type {Shape} */ ({ t: 'circle', a: { cx: (x + 4).toFixed(1), cy: (y - 3).toFixed(1), r: 2.2, 'fill-opacity': 1 } }); })]
				: arc;
		});
	/** @param {number} x @param {number} y @returns {Shape[]} */
	const smooth = (x, y) =>
		[0, 1, 2].map((k) => ({ t: /** @type {const} */ ('path'), a: { d: `M${x} ${y + k * 13} q12 -10 24 0 t24 0 t24 0 t24 0`, fill: 'none', 'stroke-width': 5, 'stroke-linecap': 'round' } }));
	/** @param {number} x @param {number} y @returns {Shape[]} */
	const golgi = (x, y) => [
		...[0, 1, 2, 3].map((k) => /** @type {Shape} */ ({ t: 'path', a: { d: `M${x - 34 + k * 3} ${y + k * 11} q${34 - k * 3} -16 ${68 - k * 6} 0`, fill: 'none', 'stroke-width': 6, 'stroke-linecap': 'round' } })),
		{ t: 'circle', a: { cx: x + 44, cy: y + 4, r: 5, 'fill-opacity': 0.5 } },
		{ t: 'circle', a: { cx: x - 42, cy: y + 30, r: 4, 'fill-opacity': 0.5 } }
	];
	/** @param {number[][]} pts @returns {Shape[]} */
	const dots = (pts) => pts.map(([cx, cy]) => ({ t: /** @type {const} */ ('circle'), a: { cx, cy, r: 2.6, 'fill-opacity': 1 } }));
	/** @param {number[][]} pts @returns {Shape[]} */
	const lysos = (pts) => pts.map(([cx, cy]) => ({ t: /** @type {const} */ ('circle'), a: { cx, cy, r: 11, 'fill-opacity': 0.4 } }));

	/** @type {Organelle[]} */
	const ANIMAL = [
		{ id: 'membrane', name: 'Cell membrane', fn: FN.membrane, color: 'var(--axis)', shapes: [{ t: 'ellipse', a: { cx: 300, cy: 180, rx: 275, ry: 160, fill: 'none', 'stroke-width': 4 } }] },
		{ id: 'smooth', name: 'Smooth ER', fn: FN.smooth, color: 'var(--c5)', shapes: smooth(110, 230) },
		{ id: 'rough', name: 'Rough ER', fn: FN.rough, color: 'var(--c6)', shapes: er(260, 170, 74, -70, 70, true) },
		{ id: 'nucleus', name: 'Nucleus', fn: FN.nucleus, color: 'var(--c4)', shapes: [{ t: 'circle', a: { cx: 260, cy: 170, r: 62, 'fill-opacity': 0.22 } }, { t: 'circle', a: { cx: 260, cy: 170, r: 56, fill: 'none', 'stroke-dasharray': '6 4' } }] },
		{ id: 'nucleolus', name: 'Nucleolus', fn: FN.nucleolus, color: 'var(--c4)', shapes: [{ t: 'circle', a: { cx: 245, cy: 160, r: 18, 'fill-opacity': 0.75 } }] },
		{ id: 'golgi', name: 'Golgi apparatus', fn: FN.golgi, color: 'var(--c2)', shapes: golgi(430, 225) },
		{ id: 'mito', name: 'Mitochondria', fn: FN.mito, color: 'var(--warn)', shapes: [...mito(140, 120, -20), ...mito(450, 110, 25), ...mito(330, 290, 5)] },
		{ id: 'ribo', name: 'Ribosomes', fn: FN.ribo, color: 'var(--c6)', shapes: dots([[180, 80], [200, 300], [400, 70], [500, 160], [250, 270], [120, 180], [390, 180], [530, 230], [80, 150], [460, 290]]) },
		{ id: 'lyso', name: 'Lysosomes', fn: FN.lyso, color: 'var(--bad)', shapes: lysos([[520, 190], [180, 290], [360, 60]]) },
		{ id: 'centrioles', name: 'Centrioles', fn: FN.centrioles, color: 'var(--c3)', shapes: [{ t: 'rect', a: { x: 462, y: 274, width: 26, height: 10, rx: 2, 'fill-opacity': 0.7 } }, { t: 'rect', a: { x: 494, y: 264, width: 10, height: 26, rx: 2, 'fill-opacity': 0.7 } }] }
	];

	/** @type {Organelle[]} */
	const PLANT = [
		{ id: 'wall', name: 'Cell wall', fn: FN.wall, color: 'var(--c3)', shapes: [{ t: 'rect', a: { x: 20, y: 16, width: 560, height: 328, rx: 14, fill: 'none', 'stroke-width': 10 } }] },
		{ id: 'membrane', name: 'Cell membrane', fn: FN.membrane, color: 'var(--axis)', shapes: [{ t: 'rect', a: { x: 32, y: 28, width: 536, height: 304, rx: 10, fill: 'none', 'stroke-width': 3 } }] },
		{ id: 'vacuole', name: 'Central vacuole', fn: FN.vacuole, color: 'var(--c1)', shapes: [{ t: 'rect', a: { x: 220, y: 70, width: 270, height: 200, rx: 60, 'fill-opacity': 0.16 } }] },
		{ id: 'smooth', name: 'Smooth ER', fn: FN.smooth, color: 'var(--c5)', shapes: smooth(70, 255) },
		{ id: 'rough', name: 'Rough ER', fn: FN.rough, color: 'var(--c6)', shapes: er(115, 120, 58, -60, 80, true) },
		{ id: 'nucleus', name: 'Nucleus', fn: FN.nucleus, color: 'var(--c4)', shapes: [{ t: 'circle', a: { cx: 115, cy: 120, r: 48, 'fill-opacity': 0.22 } }, { t: 'circle', a: { cx: 115, cy: 120, r: 43, fill: 'none', 'stroke-dasharray': '6 4' } }] },
		{ id: 'nucleolus', name: 'Nucleolus', fn: FN.nucleolus, color: 'var(--c4)', shapes: [{ t: 'circle', a: { cx: 104, cy: 112, r: 14, 'fill-opacity': 0.75 } }] },
		{ id: 'golgi', name: 'Golgi apparatus', fn: FN.golgi, color: 'var(--c2)', shapes: golgi(250, 295) },
		{ id: 'mito', name: 'Mitochondria', fn: FN.mito, color: 'var(--warn)', shapes: [...mito(385, 300, 0), ...mito(530, 170, 80)] },
		{ id: 'chloro', name: 'Chloroplasts', fn: FN.chloro, color: 'var(--ok)', shapes: [...chloro(300, 48, 0), ...chloro(470, 300, -10), ...chloro(530, 70, 30), ...chloro(85, 205, 70)] },
		{ id: 'ribo', name: 'Ribosomes', fn: FN.ribo, color: 'var(--c6)', shapes: dots([[200, 50], [190, 200], [540, 250], [420, 50], [60, 300], [320, 320], [200, 140]]) }
	];

	// svelte-ignore state_referenced_locally
	let cellKind = $state(kind === 'plant' ? 'plant' : 'animal');
	/** @type {string | null} */
	let picked = $state(null);
	let parts = $derived(cellKind === 'plant' ? PLANT : ANIMAL);
	let current = $derived(parts.find((p) => p.id === picked) ?? null);

	/** @param {string} id */
	const pick = (id) => (picked = picked === id ? null : id);
	/** @param {KeyboardEvent} e @param {string} id */
	const key = (e, id) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			pick(id);
		}
	};
</script>

<div class="viz-body">
	<div class="viz-controls">
		<button class="viz-btn" aria-pressed={cellKind === 'animal'} onclick={() => ((cellKind = 'animal'), (picked = null))}>Animal cell</button>
		<button class="viz-btn" aria-pressed={cellKind === 'plant'} onclick={() => ((cellKind = 'plant'), (picked = null))}>Plant cell</button>
	</div>
	<svg class="viz-svg" viewBox="0 0 600 360" role="img" aria-label="{cellKind} cell diagram">
		{#if cellKind === 'animal'}
			<ellipse cx="300" cy="180" rx="275" ry="160" fill="var(--panel)" />
		{:else}
			<rect x="32" y="28" width="536" height="304" rx="10" fill="var(--panel)" />
		{/if}
		{#each parts as o (o.id)}
			<g
				class="part"
				class:on={picked === o.id}
				class:dim={picked !== null && picked !== o.id}
				role="button"
				tabindex="-1"
				aria-label={o.name}
				fill={o.color}
				stroke={o.color}
				stroke-width="1.5"
				onclick={() => pick(o.id)}
				onkeydown={(e) => key(e, o.id)}
			>
				<title>{o.name}</title>
				{#each o.shapes as s, i (i)}
					{#if s.t === 'circle'}<circle {...s.a} />
					{:else if s.t === 'ellipse'}<ellipse {...s.a} />
					{:else if s.t === 'rect'}<rect {...s.a} />
					{:else}<path {...s.a} />{/if}
				{/each}
			</g>
		{/each}
	</svg>
	<div class="viz-controls legend">
		{#each parts as o (o.id)}
			<button class="viz-btn" aria-pressed={picked === o.id} onclick={() => pick(o.id)}>
				<span class="swatch" style:background={o.color}></span>{o.name}
			</button>
		{/each}
	</div>
	<div class="viz-readout">
		{#if current}
			<span class="chip"><b>{current.name}</b> {current.fn}</span>
		{:else}
			<span class="chip"><b>Tip</b> click a part of the cell, or a name above, to see what it does</span>
		{/if}
	</div>
</div>

<style>
	.part {
		cursor: pointer;
		transition: opacity 0.15s;
	}
	.part:hover,
	.part.on {
		stroke: var(--accent);
	}
	.part.on {
		stroke-width: 3;
	}
	.part.dim {
		opacity: 0.4;
	}
	.legend .viz-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}
	.swatch {
		width: 0.7rem;
		height: 0.7rem;
		border-radius: 50%;
		display: inline-block;
	}
	@media (prefers-reduced-motion: reduce) {
		.part {
			transition: none;
		}
	}
</style>
