<!-- Punnett square for one or two genes: offspring genotypes, phenotypes and their ratios. -->
<script>
	import { seriesColor } from './scale.js';
	import { parseGenotype, punnett, genotypeString, phenotypeOf } from './lifeviz.js';

	/** @type {{ p1?: string, p2?: string }} */
	let { p1 = 'Aa', p2 = 'Aa' } = $props();

	/** @param {string} s @returns {import('./lifeviz.js').Gene[]} */
	const read = (s) => {
		const r = parseGenotype(s);
		return r.ok ? r.genes : [{ letter: 'A', dominant: 1 }];
	};
	// svelte-ignore state_referenced_locally
	const first = [read(p1), read(p2)];
	const geneCount0 = Math.max(first[0].length, first[1].length);
	const letters = [first[0][0]?.letter ?? 'A', first[0][1]?.letter ?? (first[0][0]?.letter === 'B' ? 'C' : 'B')];
	/** @param {import('./lifeviz.js').Gene[]} g @returns {(0|1|2)[]} */
	const counts = (g) => [g[0]?.dominant ?? 1, g[1]?.dominant ?? 1];

	let genes = $state(geneCount0);
	let mom = $state(counts(first[0]));
	let dad = $state(counts(first[1]));

	/** @param {(0|1|2)[]} c */
	const toGenes = (c) => c.slice(0, genes).map((d, i) => ({ letter: letters[i], dominant: d }));
	let g1 = $derived(toGenes(mom));
	let g2 = $derived(toGenes(dad));
	let cross = $derived(punnett(g1, g2));
	let total = $derived(cross.rows.length * cross.cols.length);
	let phenoIndex = $derived(Object.fromEntries(cross.phenotypes.map((p, i) => [p.label, i])));

	const GX = 80;
	const GY = 70;
	const GS = 260;
	let cell = $derived(GS / cross.cols.length);

	/** @param {number} i @returns {string} */
	const option = (i) => letters[i];
	/** @param {number} d @param {number} i */
	const pairText = (d, i) => (d === 2 ? option(i) + option(i) : d === 1 ? option(i) + option(i).toLowerCase() : option(i).toLowerCase() + option(i).toLowerCase());
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 600 360" role="img" aria-label="Punnett square {genotypeString(g1)} × {genotypeString(g2)}">
		<text x={GX + GS / 2} y="24" text-anchor="middle" class="svg-label">Parent 2: {genotypeString(g2)} — gametes</text>
		<text x="18" y={GY + GS / 2} text-anchor="middle" class="svg-label" transform="rotate(-90 18 {GY + GS / 2})">Parent 1: {genotypeString(g1)} — gametes</text>
		{#each cross.cols as gam, j (j)}
			<text x={GX + cell * (j + 0.5)} y={GY - 10} text-anchor="middle" class="svg-label" font-weight="700">{gam}</text>
		{/each}
		{#each cross.rows as gam, i (i)}
			<text x={GX - 10} y={GY + cell * (i + 0.5) + 5} text-anchor="end" class="svg-label" font-weight="700">{gam}</text>
		{/each}
		{#each cross.cells as row, i (i)}
			{#each row as g, j (j)}
				<rect x={GX + cell * j} y={GY + cell * i} width={cell} height={cell} fill={seriesColor(phenoIndex[phenotypeOf(g)])} fill-opacity="0.28" stroke="var(--axis)" />
				<text x={GX + cell * (j + 0.5)} y={GY + cell * (i + 0.5) + 5} text-anchor="middle" class="svg-label" font-size={genes === 1 ? 20 : 14}>{g}</text>
			{/each}
		{/each}

		<text x="372" y="40" class="svg-label" font-weight="700">Phenotypes</text>
		{#each cross.phenotypes as p, k (p.label)}
			{@const y = 58 + k * 44}
			<rect x="372" y={y} width={(p.count / total) * 200} height="18" fill={seriesColor(k)} fill-opacity="0.75" />
			<text x="372" y={y + 32} class="svg-muted">{p.label} — {p.count}/{total}</text>
		{/each}
	</svg>
	<div class="viz-controls">
		<select class="viz-select" bind:value={genes} aria-label="Number of genes">
			<option value={1}>One gene</option>
			<option value={2}>Two genes</option>
		</select>
		{#each [0, 1].slice(0, genes) as gi (gi)}
			<label>Parent 1 {letters[gi]}:
				<select class="viz-select" bind:value={mom[gi]}>
					{#each [2, 1, 0] as d (d)}<option value={d}>{pairText(d, gi)}</option>{/each}
				</select>
			</label>
		{/each}
		{#each [0, 1].slice(0, genes) as gi (gi)}
			<label>Parent 2 {letters[gi]}:
				<select class="viz-select" bind:value={dad[gi]}>
					{#each [2, 1, 0] as d (d)}<option value={d}>{pairText(d, gi)}</option>{/each}
				</select>
			</label>
		{/each}
	</div>
	<div class="viz-readout">
		<span class="chip"><b>Genotypes</b> {cross.genotypes.map((g) => `${g.ratio} ${g.label}`).join(' : ')}</span>
		<span class="chip"><b>Phenotypes</b> {cross.phenotypes.map((p) => `${p.ratio} ${p.label}`).join(' : ')}</span>
		<span class="chip"><b>{letters[0]}_</b> has at least one {letters[0]}: shows the dominant trait</span>
		<span class="chip"><b>{letters[0].toLowerCase()}{letters[0].toLowerCase()}</b> shows the recessive trait</span>
	</div>
</div>
