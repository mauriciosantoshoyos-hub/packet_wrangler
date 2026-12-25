<!-- DNA coding strand → mRNA → codons → amino acids, using the standard genetic code. -->
<script>
	import { translate } from './lifeviz.js';

	/** @type {{ dna?: string }} */
	let { dna = 'ATGGCCTTTAAGTGA' } = $props();

	// svelte-ignore state_referenced_locally
	const initial = dna;
	let text = $state(initial);
	let r = $derived(translate(text));
	let firstStop = $derived(r.codons.findIndex((c) => c.aa.one === '*'));

	/** @param {string} b */
	const baseColor = (b) => ({ A: 'var(--c1)', T: 'var(--c2)', U: 'var(--c2)', G: 'var(--c3)', C: 'var(--c4)' })[b] ?? 'var(--muted)';
	/** @param {string} rna */
	const toDna = (rna) => rna.replace(/U/g, 'T');
</script>

<div class="viz-body">
	<div class="viz-controls">
		<label class="dna-input">DNA coding strand (5′→3′)
			<input class="viz-select" type="text" spellcheck="false" autocomplete="off" bind:value={text} />
		</label>
		<button class="viz-btn" onclick={() => (text = initial)}>Reset</button>
	</div>

	<div class="strip" role="img" aria-label="Translation: {r.protein || 'no amino acids'}">
		<div class="col head">
			<span>DNA</span><span>mRNA</span><span>amino acid</span>
		</div>
		{#if r.lead}
			<div class="col muted" title="before the start codon: not translated">
				<span class="bases">{#each toDna(r.lead) as b, i (i)}<i style:color={baseColor(b)}>{b}</i>{/each}</span>
				<span class="bases">{#each r.lead as b, i (i)}<i style:color={baseColor(b)}>{b}</i>{/each}</span>
				<span class="aa">—</span>
			</div>
		{/if}
		{#each r.codons as c, i (i)}
			<div class="col codon" class:start={i === 0 && r.start >= 0} class:stop={i === firstStop} class:muted={c.afterStop}>
				<span class="bases">{#each toDna(c.codon) as b, k (k)}<i style:color={baseColor(b)}>{b}</i>{/each}</span>
				<span class="bases">{#each c.codon as b, k (k)}<i style:color={baseColor(b)}>{b}</i>{/each}</span>
				<span class="aa" title={c.aa.name}><b>{c.aa.three}</b> {c.aa.one === '*' ? '■' : c.aa.one}</span>
			</div>
		{/each}
		{#if r.tail}
			<div class="col muted" title="leftover bases: not a full codon">
				<span class="bases">{toDna(r.tail)}</span><span class="bases">{r.tail}</span><span class="aa">…</span>
			</div>
		{/if}
	</div>

	<div class="viz-readout">
		<span class="chip"><b>Frame</b> {r.start >= 0 ? `from the first ATG (base ${r.start + 1})` : 'no ATG found, reading from base 1'}</span>
		<span class="chip"><b>Protein</b> {r.protein || '—'} ({r.protein.length} aa)</span>
		<span class="chip"><b>Stop</b> {r.stopped ? `${r.codons[firstStop].codon} ends the chain` : 'none reached'}</span>
		{#if r.dna.length !== text.replace(/\s/g, '').length}
			<span class="chip"><b>Note</b> letters other than A, C, G, T (or U) were ignored</span>
		{/if}
	</div>
	<p class="note">The mRNA matches the coding strand with U in place of T. Stop codons: UAA, UAG, UGA.</p>
</div>

<style>
	.dna-input {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		flex: 1 1 18rem;
	}
	.dna-input input {
		font-family: ui-monospace, monospace;
		letter-spacing: 0.08em;
		width: 100%;
	}
	.strip {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin: 0.6rem 0;
		font-family: ui-monospace, monospace;
	}
	.col {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.15rem;
		padding: 0.3rem 0.45rem;
		border: 1px solid var(--grid);
		border-radius: 6px;
		background: var(--panel);
		color: var(--text);
	}
	.col.head {
		align-items: flex-end;
		border-color: transparent;
		background: none;
		color: var(--muted);
		font-family: inherit;
		font-size: 0.85em;
	}
	.col.head span {
		line-height: 1.55;
	}
	.bases i {
		font-style: normal;
		font-weight: 700;
	}
	.aa {
		font-size: 0.9em;
	}
	.codon.start {
		border-color: var(--ok);
		box-shadow: inset 0 0 0 1px var(--ok);
	}
	.codon.stop {
		border-color: var(--bad);
		box-shadow: inset 0 0 0 1px var(--bad);
	}
	.muted {
		opacity: 0.45;
	}
	.note {
		margin: 0.4rem 0 0;
		font-size: 0.85em;
		color: var(--muted);
	}
</style>
