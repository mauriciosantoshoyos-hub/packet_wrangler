<!-- A 4 × 4 world of coloured shapes and a quantified statement about it, true or false, with the witness or counterexample highlighted. -->
<script>
	import { DEFAULT_WORLD, QUANT_STATEMENTS, WORLD_SIDE, cycleCell, cellPlace } from './structviz.js';
	import { wrapText } from './lifeviz.js';

	/** @typedef {import('./structviz.js').Cell} Cell */

	/** @type {{ statement?: number }} */
	let { statement = 0 } = $props();

	let pick = $derived(Math.max(0, Math.min(QUANT_STATEMENTS.length - 1, Math.round(Number(statement) || 0))));
	/** @type {Cell[]} */
	let world = $state([...DEFAULT_WORLD]);
	let st = $derived(QUANT_STATEMENTS[pick]);
	let verdict = $derived(st.evaluate(world));

	const CELL = 80;
	const X0 = 20;
	const Y0 = 20;
	const FILL = { red: 'var(--bad)', blue: 'var(--c1)', green: 'var(--ok)' };

	/** @param {number} i */
	const click = (i) => (world = world.map((c, k) => (k === i ? cycleCell(c) : c)));
	/** @param {number} i @returns {(e: KeyboardEvent) => void} */
	const keys = (i) => (e) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			click(i);
		}
	};
	/** @param {number} i */
	const xy = (i) => [X0 + (i % WORLD_SIDE) * CELL + CELL / 2, Y0 + Math.floor(i / WORLD_SIDE) * CELL + CELL / 2];
	/** @param {number} cx @param {number} cy */
	const tri = (cx, cy) => `${cx},${cy - 26} ${cx + 27},${cy + 21} ${cx - 27},${cy + 21}`;

	let formalLines = $derived(wrapText(st.formal, 24));
	let englishLines = $derived(wrapText(st.english, 32));
	let noteLines = $derived(wrapText(verdict.note, 33));
	let noteY = $derived(40 + formalLines.length * 22 + 6 + englishLines.length * 17 + 10);
</script>

<div class="viz-body">
	<div class="viz-controls">
		<select class="viz-select" bind:value={pick} aria-label="Statement">
			{#each QUANT_STATEMENTS as q, i (i)}<option value={i}>{q.english}</option>{/each}
		</select>
		<button class="viz-btn" onclick={() => (world = [...DEFAULT_WORLD])}>Reset world</button>
		<button class="viz-btn" onclick={() => (world = Array(WORLD_SIDE * WORLD_SIDE).fill(null))}>Empty world</button>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 360" role="img" aria-label="{st.english} {verdict.note}">
		{#each world as c, i (i)}
			{@const [cx, cy] = xy(i)}
			{@const marked = verdict.cells.includes(i)}
			<g class="cell" class:wit={marked && verdict.role === 'witness'} class:cex={marked && verdict.role === 'counterexample'}
				role="button" tabindex="0" aria-label="{cellPlace(i)}: {c ? `${c.colour} ${c.shape}` : 'empty'}. Click to change."
				onclick={() => click(i)} onkeydown={keys(i)}>
				<rect x={cx - CELL / 2 + 2} y={cy - CELL / 2 + 2} width={CELL - 4} height={CELL - 4} rx="8" />
				{#if c?.shape === 'circle'}<circle {cx} {cy} r="25" fill={FILL[c.colour]} />
				{:else if c?.shape === 'square'}<rect x={cx - 23} y={cy - 23} width="46" height="46" rx="3" fill={FILL[c.colour]} />
				{:else if c?.shape === 'triangle'}<polygon points={tri(cx, cy)} fill={FILL[c.colour]} />{/if}
			</g>
		{/each}
		{#if verdict.role}
			{#each verdict.cells as i, n (i)}
				{@const [cx, cy] = xy(i)}
				{#if verdict.cells.length === 2 && verdict.role === 'counterexample'}
					<text class="tag" x={cx + CELL / 2 - 10} y={cy - CELL / 2 + 16} text-anchor="end">{n === 0 ? 'x' : 'y'}</text>
				{/if}
			{/each}
		{/if}
		<text class="svg-muted" x={X0} y={Y0 + 4 * CELL + 16}>click a cell: shape and colour cycle, then empty</text>

		<g class="side">
			{#each formalLines as line, i (i)}
				<text class="formal" x="370" y={40 + i * 22} font-size="15">{line}</text>
			{/each}
			{#each englishLines as line, i (i)}
				<text class="svg-muted" x="370" y={40 + formalLines.length * 22 + 6 + i * 17} font-size="13">{line}</text>
			{/each}
			<rect class="verdict" class:yes={verdict.value} class:no={!verdict.value} x="370" y={noteY - 4} width="120" height="40" rx="8" />
			<text class="verdict-t" x="430" y={noteY + 16} text-anchor="middle" dominant-baseline="central" font-size="20">{verdict.value ? 'TRUE' : 'FALSE'}</text>
			{#each noteLines as line, i (i)}
				<text class="svg-label" x="370" y={noteY + 60 + i * 17}>{line}</text>
			{/each}
		</g>
	</svg>

	<div class="viz-readout">
		<span class="chip"><span class="key wit"></span> witness (makes ∃ true)</span>
		<span class="chip"><span class="key cex"></span> counterexample (makes ∀ false)</span>
		<span class="chip"><b>RightOf(y, x)</b> y is in the same row, further right</span>
	</div>
</div>

<style>
	.cell {
		cursor: pointer;
	}
	.cell rect:first-child {
		fill: var(--panel-2);
		stroke: var(--grid);
		stroke-width: 2;
	}
	.cell.wit rect:first-child {
		fill: color-mix(in srgb, var(--ok) 16%, var(--panel));
		stroke: var(--ok);
		stroke-width: 4;
	}
	.cell.cex rect:first-child {
		fill: color-mix(in srgb, var(--bad) 14%, var(--panel));
		stroke: var(--bad);
		stroke-width: 4;
		stroke-dasharray: 8 4;
	}
	.cell:focus {
		outline: none;
	}
	.cell:focus-visible rect:first-child {
		stroke: var(--accent);
		stroke-width: 4;
	}
	.tag {
		fill: var(--bad);
		font-weight: 800;
		font-size: 14px;
	}
	.formal {
		fill: var(--text);
		font-family: var(--mono);
	}
	.verdict.yes {
		fill: var(--ok);
	}
	.verdict.no {
		fill: var(--bad);
	}
	.verdict-t {
		fill: var(--bg) !important;
		font-weight: 800;
	}
	.key {
		display: inline-block;
		width: 0.9em;
		height: 0.9em;
		border-radius: 3px;
		vertical-align: -0.1em;
	}
	.key.wit {
		border: 2px solid var(--ok);
		background: color-mix(in srgb, var(--ok) 16%, var(--panel));
	}
	.key.cex {
		border: 2px dashed var(--bad);
		background: color-mix(in srgb, var(--bad) 14%, var(--panel));
	}
</style>
