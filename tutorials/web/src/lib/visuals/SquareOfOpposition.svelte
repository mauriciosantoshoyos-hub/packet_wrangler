<!-- The square of opposition for A, E, I and O statements: assume a corner true or false and see what follows, on the traditional or the modern reading. -->
<script>
	import { CORNERS, squareInfer, squareSentence } from './structviz.js';

	/** @typedef {import('./structviz.js').Corner} Corner */

	/** @type {{ subject?: string, predicate?: string }} */
	let { subject = 'dogs', predicate = 'mammals' } = $props();

	const uid = $props.id();
	let s = $derived(subject);
	let p = $derived(predicate);
	let modern = $state(false);
	/** @type {{ corner: Corner, value: boolean } | null} */
	let assumed = $state(null);

	let result = $derived(assumed ? squareInfer(assumed.corner, assumed.value, modern) : null);

	const AT = /** @type {Record<Corner, [number, number]>} */ ({ A: [150, 110], E: [450, 110], I: [150, 290], O: [450, 290] });
	const NAME = { A: 'universal affirmative', E: 'universal negative', I: 'particular affirmative', O: 'particular negative' };
	const BW = 120;
	const BH = 62;

	/** Click cycles: not assumed → true → false → not assumed. @param {Corner} c */
	const cycle = (c) => {
		if (!assumed || assumed.corner !== c) assumed = { corner: c, value: true };
		else if (assumed.value) assumed = { corner: c, value: false };
		else assumed = null;
	};
	/** @param {Corner} c @returns {(e: KeyboardEvent) => void} */
	const keys = (c) => (e) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			cycle(c);
		}
	};
	/** @param {Corner} c */
	const valueOf = (c) => (result ? result[c].value : null);
	/** @param {boolean | null} v */
	const word = (v) => (v === null ? (result ? 'undetermined' : '') : v ? 'TRUE' : 'FALSE');
</script>

<div class="viz-body">
	<div class="viz-controls">
		<label class="svg-muted">S <input class="viz-input term" bind:value={s} maxlength="24" aria-label="Subject term" /></label>
		<label class="svg-muted">P <input class="viz-input term" bind:value={p} maxlength="24" aria-label="Predicate term" /></label>
		<select class="viz-select" bind:value={modern} aria-label="Reading">
			<option value={false}>Traditional (assumes some S exist)</option>
			<option value={true}>Modern / Boolean (S may be empty)</option>
		</select>
		<button class="viz-btn" onclick={() => (assumed = null)} disabled={!assumed}>Clear</button>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 400" role="img" aria-label="Square of opposition. {assumed ? `Assuming ${assumed.corner} ${assumed.value}: ` + CORNERS.map((c) => `${c} ${word(valueOf(c)) || 'unknown'}`).join(', ') : 'Click a corner to assume it true or false.'}">
		<defs>
			<marker id="{uid}-down" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
				<path d="M0 0 L10 5 L0 10 Z" class="tip" class:lost={modern} />
			</marker>
		</defs>
		<!-- relations -->
		<line class="rel" class:lost={modern} x1={150 + BW / 2} y1="110" x2={450 - BW / 2} y2="110" />
		<text class="svg-muted" class:gone={modern} x="300" y="100" text-anchor="middle">contraries: not both true</text>
		<line class="rel" class:lost={modern} x1={150 + BW / 2} y1="290" x2={450 - BW / 2} y2="290" />
		<text class="svg-muted" class:gone={modern} x="300" y="310" text-anchor="middle">subcontraries: not both false</text>
		{#each [150, 450] as x (x)}
			<line class="rel" class:lost={modern} x1={x} y1={110 + BH / 2} x2={x} y2={290 - BH / 2 - 2} marker-end="url(#{uid}-down)" />
			<text class="svg-muted" class:gone={modern} x={x === 150 ? x - 10 : x + 10} y="196" text-anchor={x === 150 ? 'end' : 'start'}>subaltern</text>
			<text class="svg-muted" class:gone={modern} x={x === 150 ? x - 10 : x + 10} y="211" text-anchor={x === 150 ? 'end' : 'start'} font-size="10">truth ↓ falsity ↑</text>
		{/each}
		<line class="rel diag" x1={150 + BW / 2} y1={110 + BH / 2} x2={450 - BW / 2} y2={290 - BH / 2} />
		<line class="rel diag" x1={450 - BW / 2} y1={110 + BH / 2} x2={150 + BW / 2} y2={290 - BH / 2} />
		<rect x="236" y="186" width="128" height="20" rx="4" class="lbl-bg" />
		<text class="svg-label" x="300" y="196" text-anchor="middle" dominant-baseline="central" font-size="12">contradictories</text>

		{#each CORNERS as c (c)}
			{@const [x, y] = AT[c]}
			{@const v = valueOf(c)}
			{@const top = c === 'A' || c === 'E'}
			<g class="corner" class:t={v === true} class:f={v === false} class:u={result !== null && v === null} class:mine={assumed?.corner === c}
				role="button" tabindex="0" aria-label="{c}: {squareSentence(c, s, p)} {word(v) || 'not set'}. Click to assume true, false, or clear."
				onclick={() => cycle(c)} onkeydown={keys(c)}>
				<rect x={x - BW / 2} y={y - BH / 2} width={BW} height={BH} rx="10" />
				<text x={x - BW / 2 + 16} y={y} dominant-baseline="central" font-size="28" class="letter">{c}</text>
				<text x={x + 14} y={y - 8} text-anchor="middle" dominant-baseline="central" font-size="13" class="val">{word(v) || 'click'}</text>
				<text x={x + 14} y={y + 12} text-anchor="middle" dominant-baseline="central" font-size="10" class="val sub">{assumed?.corner === c ? 'assumed' : ''}</text>
			</g>
			<text class="svg-label" x={x} y={top ? 44 : 356} text-anchor="middle" font-size="14">{squareSentence(c, s, p)}</text>
			<text class="svg-muted" x={x} y={top ? 62 : 374} text-anchor="middle">{NAME[c]}</text>
		{/each}
	</svg>

	{#if result}
		<table class="viz-table why">
			<tbody>
				{#each CORNERS as c (c)}
					<tr class:t={result[c].value === true} class:f={result[c].value === false}>
						<th>{c}</th>
						<td class="left">{squareSentence(c, s, p)}</td>
						<td>{word(result[c].value)}</td>
						<td class="left muted">{result[c].why}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}

	<div class="viz-readout">
		<span class="chip"><b>Try</b> click a corner: true → false → clear</span>
		<span class="chip"><b>Reading</b> {modern ? 'modern: only the diagonals (contradictories) survive, since "All S are P" is true when there are no S' : 'traditional: assumes at least one S exists'}</span>
	</div>
</div>

<style>
	.term {
		min-width: 6rem;
		width: 8rem;
	}
	.rel {
		stroke: var(--axis);
		stroke-width: 2.5;
	}
	.rel.lost {
		stroke: var(--grid);
		stroke-dasharray: 6 5;
	}
	.rel.diag {
		stroke: var(--c4);
	}
	.tip {
		fill: var(--axis);
	}
	.tip.lost {
		fill: var(--grid);
	}
	.gone {
		opacity: 0.45;
		text-decoration: line-through;
	}
	.lbl-bg {
		fill: var(--panel);
		stroke: var(--c4);
	}
	.corner {
		cursor: pointer;
	}
	.corner rect {
		fill: var(--panel);
		stroke: var(--text);
		stroke-width: 2;
	}
	.corner .letter {
		fill: var(--text);
		font-weight: 800;
	}
	.corner .val {
		fill: var(--muted);
		font-weight: 700;
	}
	.corner .val.sub {
		font-weight: 400;
	}
	.corner.t rect {
		fill: color-mix(in srgb, var(--ok) 22%, var(--panel));
		stroke: var(--ok);
	}
	.corner.t .val {
		fill: var(--ok);
	}
	.corner.f rect {
		fill: color-mix(in srgb, var(--bad) 18%, var(--panel));
		stroke: var(--bad);
	}
	.corner.f .val {
		fill: var(--bad);
	}
	.corner.u rect {
		stroke-dasharray: 5 4;
		stroke: var(--axis);
	}
	.corner.mine rect {
		stroke-width: 4;
	}
	.corner:focus {
		outline: none;
	}
	.corner:focus-visible rect {
		stroke: var(--accent);
		stroke-width: 4;
	}
	.why {
		width: 100%;
	}
	.why .left {
		text-align: left;
	}
	.why .muted {
		color: var(--muted);
		font-size: 0.85rem;
	}
	.why tr.t td:nth-child(3) {
		color: var(--ok);
		font-weight: 700;
	}
	.why tr.f td:nth-child(3) {
		color: var(--bad);
		font-weight: 700;
	}
</style>
