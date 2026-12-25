<!-- Two fractions as shaded bars, rewritten over a common denominator, then combined into the answer. -->
<script>
	import { formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { linear, clamp } from './scale.js';
	import { fractionOp } from './mathviz.js';

	/** @typedef {'+' | '-' | '×' | '÷'} Op */
	/** @type {{ a?: number, b?: number, c?: number, d?: number, op?: Op }} */
	let { a = 1, b = 2, c = 1, d = 3, op = '+' } = $props();

	// Lesson props are fixed, so the controls start from them once.
	// svelte-ignore state_referenced_locally
	let n1 = $state(a);
	// svelte-ignore state_referenced_locally
	let d1 = $state(b);
	// svelte-ignore state_referenced_locally
	let n2 = $state(c);
	// svelte-ignore state_referenced_locally
	let d2 = $state(d);
	// svelte-ignore state_referenced_locally
	let o = $state(/** @type {Op} */ (op === '-' || op === '−' ? '-' : op));

	let res = $derived(fractionOp(n1, d1, n2, d2, o));

	const uid = $props.id();
	const W = 600;
	const ROW = 54;
	const X0 = 110;
	const X1 = W - 22;

	/** @param {number} n @param {number} dd */
	const frac = (n, dd) => (dd === 1 ? String(n) : `${n}/${dd}`).replace('-', '−');

	/**
	 * The rows to draw: each a fraction num/den shown in den-sized cells.
	 * @type {{ label: string, num: number, den: number, color: string, note?: string }[]}
	 */
	let rows = $derived.by(() => {
		if (!res.ok) return [];
		const first = [
			{ label: frac(n1, d1), num: n1, den: d1, color: 'var(--c1)' },
			{ label: frac(n2, d2), num: n2, den: d2, color: 'var(--c2)' }
		];
		const answer = { label: frac(res.result.n, res.result.d), num: res.result.n, den: res.result.d, color: 'var(--c4)', note: 'answer' };
		if (o === '×') {
			return [...first, { ...answer, label: frac(res.raw.n, res.raw.d), num: res.raw.n, den: res.raw.d, note: res.raw.d !== res.result.d ? `answer = ${frac(res.result.n, res.result.d)}` : 'answer' }];
		}
		const L = res.common;
		const rewritten = [
			{ label: frac(res.a2, L), num: res.a2, den: L, color: 'var(--c1)', note: L === d1 ? '' : `= ${frac(n1, d1)}` },
			{ label: frac(res.c2, L), num: res.c2, den: L, color: 'var(--c2)', note: L === d2 ? '' : `= ${frac(n2, d2)}` }
		];
		if (o === '÷') return [...first, ...rewritten, answer];
		const simpler = res.result.d === L ? 'answer' : `answer = ${frac(res.result.n, res.result.d)}`;
		return [...first, ...rewritten, { label: frac(res.raw.n, L), num: res.raw.n, den: L, color: 'var(--c4)', note: simpler }];
	});

	/** Value range shown: at least 0 to 1, at most −2 to 4. */
	let span = $derived.by(() => {
		const vals = rows.map((r) => r.num / r.den);
		const hi = clamp(Math.ceil(Math.max(1, ...vals)), 1, 4);
		const lo = clamp(Math.floor(Math.min(0, ...vals)), -2, 0);
		return /** @type {[number, number]} */ ([lo, hi]);
	});
	let sx = $derived(linear(span, [X0, X1]));
	let H = $derived(Math.max(1, rows.length) * ROW + 26);

	/**
	 * Cells for one bar: whole units outlined, cells of 1/den, |num| shaded from 0.
	 * @param {{ num: number, den: number }} r
	 */
	function cells(r) {
		const sign = r.num < 0 ? -1 : 1;
		const wholes = Math.max(1, Math.ceil(Math.abs(r.num) / r.den));
		const count = Math.min(wholes * r.den, 600);
		const cw = Math.abs(sx(1 / r.den) - sx(0));
		return {
			wholes: Array.from({ length: wholes }, (_, k) => {
				const p = sx(sign * k);
				const q = sx(sign * (k + 1));
				return { x: Math.min(p, q), w: Math.abs(q - p) };
			}),
			cells: Array.from({ length: count }, (_, k) => {
				const p = sx((sign * k) / r.den);
				return { x: sign > 0 ? p : p - cw, w: cw, on: k < Math.abs(r.num) };
			}),
			thin: cw < 4
		};
	}

	let ticksAt = $derived(Array.from({ length: span[1] - span[0] + 1 }, (_, i) => span[0] + i));

	let equation = $derived.by(() => {
		if (!res.ok) return '';
		const sym = o === '-' ? '−' : o;
		const left = `${frac(n1, d1)} ${sym} ${frac(n2, d2)}`;
		const answer = frac(res.result.n, res.result.d);
		if (o === '×') return `${left} = ${frac(n1 * n2, d1 * d2)}${res.raw.d !== res.result.d ? ` = ${answer}` : ''}`;
		const L = res.common;
		const mid = `${frac(res.a2, L)} ${sym} ${frac(res.c2, L)}`;
		if (o === '÷') return `${left} = ${mid} = ${res.a2} ÷ ${res.c2} = ${answer}`;
		const raw = frac(res.raw.n, L);
		return `${left} = ${mid} = ${raw}${raw !== answer ? ` = ${answer}` : ''}`;
	});

	let mixed = $derived.by(() => {
		if (!res.ok || res.result.d === 1 || Math.abs(res.result.n) < res.result.d) return '';
		const whole = Math.trunc(res.result.n / res.result.d);
		const rest = Math.abs(res.result.n % res.result.d);
		return `${String(whole).replace('-', '−')} ${rest}/${res.result.d}`;
	});
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Fraction bars: {equation}">
		<defs>
			<clipPath id="{uid}-clip"><rect x={X0 - 2} y="0" width={X1 - X0 + 4} height={H} /></clipPath>
		</defs>
		{#each ticksAt as v (v)}
			<line x1={sx(v)} x2={sx(v)} y1="6" y2={H - 20} stroke={v === 0 ? 'var(--axis)' : 'var(--grid)'} stroke-dasharray={v === 0 ? '' : '3 4'} />
			<text class="svg-muted" font-size="12" x={sx(v)} y={H - 6} text-anchor="middle" fill="var(--muted)">{String(v).replace('-', '−')}</text>
		{/each}

		{#each rows as r, i (i)}
			{@const g = cells(r)}
			{@const y = 10 + i * ROW}
			{#if (o !== '×' && i === 2) || i === rows.length - 1}
				<line x1="10" x2={X1} y1={y - 5} y2={y - 5} stroke="var(--grid)" />
			{/if}
			<text class="svg-label" font-size="18" font-weight="600" x="12" y={y + 22} fill={r.color}>{r.label}</text>
			{#if r.note}
				<text class="svg-muted" font-size="11" x="12" y={y + 38} fill="var(--muted)">{r.note}</text>
			{/if}
			<g clip-path="url(#{uid}-clip)">
			{#each g.cells as cell, k (k)}
				<rect
					x={cell.x}
					y={y}
					width={cell.w}
					height="30"
					fill={cell.on ? r.color : 'var(--panel)'}
					fill-opacity={cell.on ? 0.75 : 1}
					stroke={g.thin ? 'none' : 'var(--bg)'}
					stroke-width="1"
				/>
			{/each}
			{#each g.wholes as wh, k (k)}
				<rect x={wh.x} y={y} width={wh.w} height="30" fill="none" stroke="var(--axis)" stroke-width="1.5" />
			{/each}
			</g>
			{#if r.num / r.den > span[1]}
				<path d="M{X1 + 4} {y + 6}l12 9l-12 9z" fill={r.color}><title>continues past {span[1]}</title></path>
			{/if}
		{/each}

		{#if !res.ok}
			<text class="svg-label" font-size="16" x={W / 2} y={H / 2} text-anchor="middle" fill="var(--bad)">Can't do that: {res.error}</text>
		{/if}
	</svg>

	<div class="viz-controls">
		<Slider label="top 1" min={0} max={12} step={1} bind:value={n1} />
		<Slider label="bottom 1" min={1} max={12} step={1} bind:value={d1} />
		<select class="viz-select" bind:value={o} aria-label="Operation">
			<option value="+">+ add</option>
			<option value="-">− subtract</option>
			<option value="×">× multiply</option>
			<option value="÷">÷ divide</option>
		</select>
		<Slider label="top 2" min={0} max={12} step={1} bind:value={n2} />
		<Slider label="bottom 2" min={1} max={12} step={1} bind:value={d2} />
	</div>

	{#if res.ok}
		<div class="viz-readout">
			<span class="chip"><b>{equation}</b></span>
			{#if mixed}<span class="chip"><b>mixed</b> {mixed}</span>{/if}
			<span class="chip"><b>decimal</b> {formatNumber(res.result.n / res.result.d, 4)}</span>
			{#if o !== '×'}<span class="chip"><b>common bottom</b> {res.common}</span>{/if}
		</div>
	{/if}
</div>
