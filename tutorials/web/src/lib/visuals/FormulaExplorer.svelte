<!-- Sliders for a formula's inputs, with each live result as a big number and a bar showing where it sits in its possible range. -->
<script>
	import { compile, formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { outputRange, barFraction } from './mathviz.js';

	/**
	 * @typedef {{ name: string, label?: string, unit?: string, min?: number, max?: number, step?: number, value?: number }} Input
	 * @typedef {{ label: string, expr: string, unit?: string, digits?: number, max?: number }} Output
	 */
	/** @type {{ inputs: Input[], outputs: Output[], note?: string }} */
	let { inputs, outputs, note = '' } = $props();

	/** Inputs with defaults filled in. */
	let ins = $derived(
		inputs.map((i) => {
			const min = i.min ?? 0;
			const max = i.max ?? 10;
			return {
				name: i.name,
				label: i.label ?? i.name,
				unit: i.unit ?? '',
				min,
				max,
				step: i.step ?? (max - min) / 100,
				value: i.value ?? min
			};
		})
	);

	// Lesson props are fixed, so the sliders start from them once.
	// svelte-ignore state_referenced_locally
	let vals = $state(Object.fromEntries(inputs.map((i) => [i.name, i.value ?? i.min ?? 0])));

	let compiled = $derived(outputs.map((o) => compile(o.expr)));
	// The bar's scale comes from the slider ranges, not the current values,
	// so it stays still while the learner drags.
	let ranges = $derived(compiled.map((c) => (c.ok ? outputRange(c.fn, ins) : { maxAbs: 0, minAbs: 0 })));

	let results = $derived(
		outputs.map((o, i) => {
			const c = compiled[i];
			const value = c.ok ? c.fn(vals) : NaN;
			return {
				label: o.label,
				unit: o.unit ?? '',
				text: c.ok ? formatNumber(value, o.digits ?? 3) : '—',
				error: c.ok ? '' : c.error,
				formula: o.expr.replace(/\*/g, '·'),
				fill: barFraction(value, o.max, ranges[i]),
				negative: value < 0
			};
		})
	);
</script>

<div class="viz-body">
	<div class="viz-controls">
		{#each ins as s (s.name)}
			<Slider label={s.label} min={s.min} max={s.max} step={s.step} unit={s.unit} bind:value={vals[s.name]} />
		{/each}
	</div>

	<div class="fe-results">
		{#each results as r, i (i)}
			<div class="fe-row">
				<div class="fe-head">
					<span class="fe-label">{r.label}</span>
					<span class="fe-formula">= {r.formula}</span>
				</div>
				<div class="fe-value" aria-live="polite">{r.text}{#if r.unit}<span class="fe-unit">{" " + r.unit}</span>{/if}</div>
				<div class="fe-track" role="presentation">
					<div class="fe-bar" class:neg={r.negative} style:width="{(r.fill * 100).toFixed(1)}%"></div>
				</div>
				{#if r.error}
					<p class="fe-error">Can't compute: {r.error}</p>
				{/if}
			</div>
		{/each}
	</div>

	{#if note}
		<p class="fe-note">{note}</p>
	{/if}
</div>

<style>
	.fe-results {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: 0.75rem 1.5rem;
		margin-top: 0.5rem;
	}
	.fe-row {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}
	.fe-head {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: baseline;
	}
	.fe-label {
		color: var(--text);
		font-weight: 600;
	}
	.fe-formula {
		color: var(--muted);
		font-size: 0.85rem;
		font-family: ui-monospace, monospace;
	}
	.fe-value {
		color: var(--text);
		font-size: 2rem;
		font-weight: 700;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}
	.fe-unit {
		font-size: 1rem;
		font-weight: 500;
		color: var(--muted);
	}
	.fe-track {
		height: 0.6rem;
		border-radius: 0.3rem;
		background: var(--grid);
		overflow: hidden;
	}
	.fe-bar {
		height: 100%;
		background: var(--accent);
		border-radius: 0.3rem;
		transition: width 0.12s ease-out;
	}
	.fe-bar.neg {
		background: var(--warn);
	}
	.fe-error {
		color: var(--bad);
		font-size: 0.85rem;
		margin: 0;
	}
	.fe-note {
		color: var(--muted);
		font-size: 0.9rem;
		margin: 0.6rem 0 0;
	}
</style>
