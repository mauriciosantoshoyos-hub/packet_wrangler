<!-- A resistor with its 4 colour bands (digit, digit, multiplier, tolerance): pick bands to read the value, or type a value to see its bands. -->
<script>
	import { DIGIT_COLOURS, MULTIPLIERS, TOLERANCES, resistorCode, resistorValue, parseOhms } from './structviz.js';
	import { formatSI } from './lifeviz.js';
	import { formatNumber } from '../expr.js';

	/** @type {{ value?: number, tolerance?: number }} */
	let { value = 4700, tolerance = 5 } = $props();

	let start = $derived.by(() => {
		const c = resistorCode(Number(value));
		return c.ok ? c : /** @type {{ d1: number, d2: number, exp: number }} */ ({ d1: 4, d2: 7, exp: 2 });
	});
	let d1 = $derived(start.d1);
	let d2 = $derived(start.d2);
	let exp = $derived(start.exp);
	/** The tolerance band closest to the prop. */
	let tol = $derived(TOLERANCES.reduce((best, t) => (Math.abs(t.pct - Number(tolerance)) < Math.abs(best.pct - Number(tolerance)) ? t : best), TOLERANCES[6]).pct);
	let typed = $state('');
	let note = $state('');
	let noteBad = $state(false);

	let ohms = $derived(resistorValue(d1, d2, exp));
	let mult = $derived(MULTIPLIERS.find((m) => m.exp === exp) ?? MULTIPLIERS[2]);
	let tband = $derived(TOLERANCES.find((t) => t.pct === tol) ?? TOLERANCES[6]);
	let bands = $derived([
		{ x: 192, c: DIGIT_COLOURS[d1], role: 'digit 1', means: String(d1) },
		{ x: 238, c: DIGIT_COLOURS[d2], role: 'digit 2', means: String(d2) },
		{ x: 284, c: mult, role: 'multiplier', means: `× ${multLabel(exp)}` },
		{ x: 392, c: tband, role: 'tolerance', means: `± ${tol}%` }
	]);
	/** @param {number} x */
	const si = (x) => formatSI(x, 'Ω');
	/** Multiplier for people: 0.01, 0.1, 1, 10, 100, 1k … 1G. @param {number} e */
	const multLabel = (e) => (e < 3 ? String(Number(`1e${e}`)) : formatSI(Number(`1e${e}`), '').replace(/\s+/g, ''));

	const read = () => {
		const p = parseOhms(typed);
		if (!p.ok) return ((note = p.error), (noteBad = true));
		const c = resistorCode(p.value);
		if (!c.ok) return ((note = c.error), (noteBad = true));
		d1 = c.d1;
		d2 = c.d2;
		exp = c.exp;
		noteBad = false;
		note = c.rounded ? `${si(p.value)} rounded to 2 significant figures: ${si(c.value)}` : `${si(c.value)} fits the code exactly`;
	};
	/** @param {Event} e */
	const num = (e) => Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value);
</script>

<div class="viz-body">
	<div class="viz-controls">
		<select class="viz-select" value={d1} onchange={(e) => ((d1 = num(e)), (note = ''))} aria-label="Band 1, first digit">
			{#each DIGIT_COLOURS.slice(1) as c, i (c.name)}<option value={i + 1}>{i + 1} {c.name}</option>{/each}
		</select>
		<select class="viz-select" value={d2} onchange={(e) => ((d2 = num(e)), (note = ''))} aria-label="Band 2, second digit">
			{#each DIGIT_COLOURS as c, i (c.name)}<option value={i}>{i} {c.name}</option>{/each}
		</select>
		<select class="viz-select" value={exp} onchange={(e) => ((exp = num(e)), (note = ''))} aria-label="Band 3, multiplier">
			{#each MULTIPLIERS as m (m.exp)}<option value={m.exp}>× {multLabel(m.exp)} {m.name}</option>{/each}
		</select>
		<select class="viz-select" bind:value={tol} aria-label="Band 4, tolerance">
			{#each TOLERANCES as t (t.name)}<option value={t.pct}>± {t.pct}% {t.name}</option>{/each}
		</select>
		<input class="viz-input ohms" bind:value={typed} placeholder="or type 4.7k, 220, 1M…" aria-label="Type a resistance" onkeydown={(e) => e.key === 'Enter' && read()} />
		<button class="viz-btn" onclick={read}>Show bands</button>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 240" role="img" aria-label="Resistor bands {bands.map((b) => b.c.name).join(', ')}: {si(ohms)} ± {tol}%">
		<text class="svg-label big" x="300" y="34" text-anchor="middle" font-size="24">{si(ohms)} ± {tol}%</text>
		<line class="lead" x1="30" y1="118" x2="570" y2="118" />
		<rect class="body" x="150" y="78" width="300" height="80" rx="34" />
		{#each bands as b (b.role)}
			<rect x={b.x - 12} y="78" width="24" height="80" fill={b.c.hex} class="band" class:pale={b.c.name === 'white' || b.c.name === 'yellow' || b.c.name === 'silver'} />
			<line class="tick" x1={b.x} y1="160" x2={b.x} y2="170" />
			<text class="svg-label" x={b.x} y="186" text-anchor="middle" font-size="14" font-weight="700">{b.means}</text>
			<text class="svg-muted" x={b.x} y="203" text-anchor="middle">{b.c.name}</text>
			<text class="svg-muted" x={b.x} y="219" text-anchor="middle" font-size="10">{b.role}</text>
		{/each}
		<text class="svg-muted" x="300" y="236" text-anchor="middle">read from the end the bands crowd toward; the gap comes before tolerance</text>
	</svg>

	{#if note}<p class="note" class:bad={noteBad}>{note}</p>{/if}

	<div class="viz-readout">
		<span class="chip"><b>Reads</b> {d1}{d2} × {multLabel(exp)} = {si(ohms)}</span>
		<span class="chip"><b>Range</b> {si(ohms * (1 - tol / 100))} to {si(ohms * (1 + tol / 100))}</span>
		<span class="chip"><b>Exact</b> {formatNumber(ohms, 3)} Ω</span>
	</div>
</div>

<style>
	.ohms {
		min-width: 9rem;
		width: 11rem;
	}
	.big {
		font-weight: 800;
	}
	.lead {
		stroke: var(--axis);
		stroke-width: 5;
		stroke-linecap: round;
	}
	.body {
		fill: color-mix(in srgb, var(--warn) 38%, var(--panel));
		stroke: var(--axis);
		stroke-width: 2;
	}
	.band.pale {
		stroke: var(--axis);
		stroke-width: 1;
	}
	.tick {
		stroke: var(--axis);
	}
	.note {
		margin: 0;
		font-size: 0.9rem;
		color: var(--text);
	}
	.note.bad {
		color: var(--bad);
	}
</style>
