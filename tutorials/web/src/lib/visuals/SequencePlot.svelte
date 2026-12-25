<!-- A sequence aₙ as dots for n = 1, 2, 3 … with its partial sums Sₙ, and a dashed line at each one's estimated limit when it seems to converge. -->
<script>
	import { compile, formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { linear, ticks } from './scale.js';
	import { sequenceTerms, limitEstimate } from './statviz.js';

	/** @typedef {{ name: string, label?: string, min?: number, max?: number, step?: number, value?: number, unit?: string }} Param */
	/** @type {{ expr: string, n?: number, partialSums?: boolean, params?: Param[] }} */
	let { expr, n = 20, partialSums = true, params = [] } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 340;
	const left = 58;
	const right = W - 70;
	const top = 14;
	const bottom = H - 30;

	let sliders = $derived(
		params.map((p) => {
			const min = p.min ?? 0;
			const max = p.max ?? 10;
			return { name: p.name, label: p.label ?? p.name, min, max, step: p.step ?? (max - min) / 100, unit: p.unit ?? '' };
		})
	);
	// Lesson props are fixed, so the controls start from them once.
	// svelte-ignore state_referenced_locally
	let vals = $state(Object.fromEntries(params.map((p) => [p.name, p.value ?? p.min ?? 0])));
	// svelte-ignore state_referenced_locally
	let count = $state(Math.max(5, Math.min(500, Math.round(n))));
	// svelte-ignore state_referenced_locally
	const maxCount = Math.max(100, Math.min(500, Math.round(n)));
	// svelte-ignore state_referenced_locally
	let showSums = $state(partialSums);

	let compiled = $derived(compile(expr));
	let terms = $derived.by(() => {
		const c = compiled;
		const v = vals;
		return sequenceTerms(c.ok ? (k) => c.fn({ ...v, n: k }) : () => NaN, count);
	});
	let aLimit = $derived(limitEstimate(terms.map((t) => t.a)));
	let sLimit = $derived(limitEstimate(terms.map((t) => t.s)));

	let yr = $derived.by(() => {
		const ys = [...terms.map((t) => t.a), ...(showSums ? terms.map((t) => t.s) : [])].filter(Number.isFinite);
		const lo = Math.min(0, ...ys);
		const hi = Math.max(0, ...ys);
		const pad = (hi - lo || 1) * 0.08;
		return /** @type {[number, number]} */ ([lo - pad, hi + pad]);
	});
	let sx = $derived(linear([0.5, count + 0.5], [left, right]));
	let sy = $derived(linear(yr, [bottom, top]));
	let nTicks = $derived(ticks(1, count, 10).filter((v) => Number.isInteger(v) && v >= 1));
	let yTicks = $derived(ticks(yr[0], yr[1], 6));
	let r = $derived(count > 120 ? 1.8 : count > 50 ? 2.6 : 3.8);
	let sumPath = $derived(
		terms
			.filter((t) => Number.isFinite(t.s))
			.map((t, i) => `${i ? 'L' : 'M'}${sx(t.n).toFixed(1)} ${sy(t.s).toFixed(1)}`)
			.join('')
	);

	let last = $derived(terms[terms.length - 1]);
	/** @param {number} v */
	const fmt = (v) => formatNumber(v, 4);
	/** @param {number} v */
	const inY = (v) => v >= yr[0] && v <= yr[1];
	/** @param {number} k */
	const sub = (k) => String(k).split('').map((ch) => '₀₁₂₃₄₅₆₇₈₉'[Number(ch)]).join('');
</script>

<div class="viz-body">
	<div class="sp-legend">
		<span class="sp-key"><svg viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="4" fill="var(--c1)" /></svg>aₙ = {expr}</span>
		{#if showSums}
			<span class="sp-key"><svg viewBox="0 0 10 10" aria-hidden="true"><rect x="1" y="1" width="8" height="8" fill="var(--c2)" /></svg>Sₙ = a₁ + … + aₙ</span>
		{/if}
	</div>

	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Sequence aₙ = {expr} for n = 1 to {count}{showSums ? ', with partial sums' : ''}">
		<defs>
			<clipPath id="{uid}-clip"><rect x={left} y={top} width={right - left} height={bottom - top} /></clipPath>
		</defs>
		{#each nTicks as v (v)}
			<line x1={sx(v)} x2={sx(v)} y1={top} y2={bottom} stroke="var(--grid)" />
			<text class="svg-muted" font-size="12" x={sx(v)} y={bottom + 16} text-anchor="middle" fill="var(--muted)">{v}</text>
		{/each}
		{#each yTicks as v (v)}
			<line x1={left} x2={right} y1={sy(v)} y2={sy(v)} stroke="var(--grid)" />
			<text class="svg-muted" font-size="12" x={left - 6} y={sy(v) + 4} text-anchor="end" fill="var(--muted)">{formatNumber(v, 3)}</text>
		{/each}
		<rect x={left} y={top} width={right - left} height={bottom - top} fill="none" stroke="var(--grid)" />
		{#if inY(0)}
			<line x1={left} x2={right} y1={sy(0)} y2={sy(0)} stroke="var(--axis)" stroke-width="1.5" />
		{/if}
		<text class="svg-muted" font-size="12" x={right} y={bottom + 16} text-anchor="start" dx="8" fill="var(--muted)">n</text>

		<g clip-path="url(#{uid}-clip)">
			{#if showSums}
				<path d={sumPath} fill="none" stroke="var(--c2)" stroke-width="1.5" stroke-opacity="0.5" />
				{#each terms as t (t.n)}
					{#if Number.isFinite(t.s)}
						<rect x={sx(t.n) - r} y={sy(t.s) - r} width={2 * r} height={2 * r} fill="var(--c2)" />
					{/if}
				{/each}
			{/if}
			{#each terms as t (t.n)}
				{#if Number.isFinite(t.a)}
					<circle cx={sx(t.n)} cy={sy(t.a)} {r} fill="var(--c1)" />
				{/if}
			{/each}
		</g>

		<!-- estimated limits: dashed lines, labelled at the right edge -->
		{#if aLimit.converges && inY(aLimit.limit)}
			<line x1={left} x2={right} y1={sy(aLimit.limit)} y2={sy(aLimit.limit)} stroke="var(--c1)" stroke-width="1.5" stroke-dasharray="6 5" />
			<text class="svg-label" font-size="12" x={right + 6} y={sy(aLimit.limit) + 4} fill="var(--c1)">≈ {formatNumber(aLimit.limit, 3)}</text>
		{/if}
		{#if showSums && sLimit.converges && inY(sLimit.limit)}
			<line x1={left} x2={right} y1={sy(sLimit.limit)} y2={sy(sLimit.limit)} stroke="var(--c2)" stroke-width="1.5" stroke-dasharray="6 5" />
			<text class="svg-label" font-size="12" x={right + 6} y={sy(sLimit.limit) + 4} fill="var(--c2)">≈ {formatNumber(sLimit.limit, 3)}</text>
		{/if}
	</svg>

	{#if !compiled.ok}
		<p class="sp-error">Can't draw aₙ = {expr}: {compiled.error}</p>
	{/if}

	<div class="viz-controls">
		<Slider label="terms" min={5} max={maxCount} step={1} bind:value={count} />
		{#each sliders as s (s.name)}
			<Slider label={s.label} min={s.min} max={s.max} step={s.step} unit={s.unit} bind:value={vals[s.name]} />
		{/each}
		<button class="viz-btn" type="button" onclick={() => (showSums = !showSums)}>{showSums ? 'Hide partial sums' : 'Show partial sums'}</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b style:color="var(--c1)">a{sub(last.n)}</b> {fmt(last.a)}</span>
		<span class="chip"><b style:color="var(--c1)">aₙ</b> {aLimit.converges ? `seems to approach ≈ ${formatNumber(aLimit.limit, 4)}` : `no clear limit in ${count} terms`}</span>
		{#if showSums}
			<span class="chip"><b style:color="var(--c2)">S{sub(last.n)}</b> {fmt(last.s)}</span>
			<span class="chip"><b style:color="var(--c2)">Sₙ</b> {sLimit.converges ? `seems to approach ≈ ${formatNumber(sLimit.limit, 4)}` : `no clear limit in ${count} terms`}</span>
		{/if}
	</div>
	<p class="sp-note">Limits are estimates from the terms shown, not proofs: a slowly growing sum can look settled, and more terms can change the verdict.</p>
</div>

<style>
	.sp-legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem 1rem;
		font-size: 0.9rem;
		color: var(--text);
	}
	.sp-key {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}
	.sp-key svg {
		width: 0.7rem;
		height: 0.7rem;
	}
	.sp-error {
		color: var(--bad);
		font-size: 0.9rem;
		margin: 0.25rem 0;
	}
	.sp-note {
		color: var(--muted);
		font-size: 0.85rem;
		margin: 0;
	}
</style>
