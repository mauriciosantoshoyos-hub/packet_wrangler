<!-- Truth table for an editable propositional formula, with subformula columns and tautology / contradiction / contingent verdict. -->
<script>
	import { parseFormula, truthTable } from './csviz.js';

	/** @type {{ formula: string, editable?: boolean }} */
	let { formula, editable = true } = $props();

	let src = $derived(formula ?? '');
	let parsed = $derived(parseFormula(src));
	let table = $derived(parsed.ok ? truthTable(parsed.node) : null);
	let picked = $derived.by(() => (table, -1));
	let mainCol = $derived(table ? table.columns.length - 1 : 0);
	let trueRows = $derived(table ? table.rows.filter((r) => r.values[mainCol]).length : 0);

	const VERDICT = {
		tautology: { text: 'Tautology: true in every row', colour: 'var(--ok)' },
		contradiction: { text: 'Contradiction: false in every row', colour: 'var(--bad)' },
		contingent: { text: 'Contingent: true in some rows, false in others', colour: 'var(--warn)' }
	};
	/** @param {boolean} v */
	const tf = (v) => (v ? 'T' : 'F');
	/** @param {number} i */
	const pick = (i) => (picked = picked === i ? -1 : i);
</script>

<div class="viz-body">
	{#if editable}
		<div class="viz-controls">
			<input class="viz-input formula" bind:value={src} spellcheck="false" autocomplete="off" aria-label="Formula" />
			<span class="svg-muted">p q r s &nbsp; ! not &nbsp; & and &nbsp; | or &nbsp; -> implies &nbsp; &lt;-&gt; iff</span>
		</div>
	{/if}

	{#if !parsed.ok}
		<div class="viz-readout"><span class="chip" style="color: var(--bad)"><b>Can't read the formula</b> {parsed.error}</span></div>
	{:else if table}
		<div class="tt-wrap">
			<table class="viz-table tt">
				<thead>
					<tr>
						{#each table.vars as v (v)}<th class="var">{v}</th>{/each}
						{#each table.columns as c, j (j)}<th class:main={j === mainCol} class:sub={j !== mainCol}>{c}</th>{/each}
					</tr>
				</thead>
				<tbody>
					{#each table.rows as row, i (i)}
						<tr class:picked={picked === i} onclick={() => pick(i)}>
							{#each table.vars as v (v)}<td class="var" class:t={row.env[v]}>{tf(row.env[v])}</td>{/each}
							{#each row.values as val, j (j)}
								<td class:main={j === mainCol} class:sub={j !== mainCol} class:t={val} class:f={!val}>{tf(val)}</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<div class="viz-readout">
			<span class="chip" style="color: {VERDICT[table.kind].colour}"><b>{VERDICT[table.kind].text.split(':')[0]}</b>{VERDICT[table.kind].text.slice(VERDICT[table.kind].text.indexOf(':'))}</span>
			<span class="chip"><b>True in</b> {trueRows} of {table.rows.length} rows</span>
			{#if picked >= 0}
				<span class="chip"><b>Row {picked + 1}</b> {table.vars.map((v) => `${v} = ${tf(table.rows[picked].env[v])}`).join(', ')} gives {tf(table.rows[picked].values[mainCol])}</span>
			{:else}
				<span class="chip svg-muted">Click a row to highlight it</span>
			{/if}
		</div>
	{/if}
</div>

<style>
	.formula {
		flex: 1;
		min-width: 12em;
		font-family: ui-monospace, monospace;
		font-size: 1.05em;
	}
	.tt-wrap {
		overflow-x: auto;
	}
	.tt th,
	.tt td {
		text-align: center;
		white-space: nowrap;
	}
	.tt tbody tr {
		cursor: pointer;
	}
	.tt th.var,
	.tt td.var {
		font-weight: 700;
	}
	.tt th.var + th:not(.var),
	.tt td.var + td:not(.var) {
		border-left: 2px solid var(--axis);
	}
	.tt th.sub,
	.tt td.sub {
		color: var(--muted);
	}
	.tt th.main {
		color: var(--accent);
		border-left: 2px solid var(--axis);
	}
	.tt td.main {
		font-weight: 700;
		border-left: 2px solid var(--axis);
	}
	.tt td.main.t {
		color: var(--ok);
	}
	.tt td.main.f {
		color: var(--bad);
	}
	.tt tr.picked td {
		background: color-mix(in srgb, var(--accent) 22%, transparent);
	}
</style>
