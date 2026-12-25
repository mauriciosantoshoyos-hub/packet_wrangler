<!-- A horizontal timeline of dated events (negative years are BC); click an event to read its detail. -->
<script>
	import { linear, ticks } from './scale.js';
	import { formatYear, layoutTimeline } from './lifeviz.js';

	/** @type {{ events: import('./lifeviz.js').TimelineEvent[], title?: string }} */
	let { events, title = '' } = $props();

	const X0 = 30;
	const X1 = 570;
	const BASE = 30;
	const LANE = 32;

	let lay = $derived(layoutTimeline(Array.isArray(events) ? events.slice(0, 20) : [], X0, X1, 6, 3));
	let lanes = $derived(Math.max(1, lay.lanes));
	let half = $derived(BASE + lanes * LANE);
	let top = $derived(title ? 34 : 8);
	let axisY = $derived(top + half);
	let height = $derived(axisY + half + 8);
	let x = $derived(linear(lay.domain, [X0, X1]));
	let tickYears = $derived(ticks(lay.domain[0], lay.domain[1], 6).filter((t) => Math.abs(x(t) - X0) > 14 && Math.abs(X1 - x(t)) > 14));

	/** @type {number | null} position in the sorted list */
	let picked = $state(null);
	let current = $derived(picked === null ? null : lay.items[picked] ?? null);

	/** @param {string} s */
	const short = (s) => (s.length > 26 ? s.slice(0, 25) + '…' : s);
	/** @param {number} i */
	const pick = (i) => (picked = picked === i ? null : i);
	/** @param {number} d */
	const step = (d) => {
		const n = lay.items.length;
		if (n) picked = picked === null ? (d > 0 ? 0 : n - 1) : (picked + d + n) % n;
	};
	/** @param {KeyboardEvent} e @param {number} i */
	const key = (e, i) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			pick(i);
		} else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
			e.preventDefault();
			step(e.key === 'ArrowRight' ? 1 : -1);
		}
	};
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 600 {height}" role="img" aria-label="{title || 'Timeline'}: {lay.items.length} events">
		{#if title}<text x="300" y="22" text-anchor="middle" class="svg-label" font-weight="700">{title}</text>{/if}
		<line x1={X0 - 10} y1={axisY} x2={X1 + 10} y2={axisY} stroke="var(--axis)" stroke-width="2" />
		{#each tickYears as t (t)}
			<line x1={x(t)} y1={axisY - 4} x2={x(t)} y2={axisY + 4} stroke="var(--axis)" />
			<text x={x(t)} y={axisY + 16} text-anchor="middle" class="svg-muted" font-size="10">{formatYear(t)}</text>
		{/each}
		<!-- Stems first, so no stem is drawn over another event's label. -->
		{#each lay.items as e (e.index)}
			{@const ly = axisY - e.side * (BASE + e.lane * LANE)}
			<line x1={e.x} y1={axisY} x2={e.labelX} y2={ly + (e.side > 0 ? 4 : -12)} stroke="var(--grid)" />
		{/each}
		{#each lay.items as e, i (e.index)}
			{@const stem = BASE + e.lane * LANE}
			{@const ly = axisY - e.side * stem}
			<g
				class="event"
				class:on={picked === i}
				role="button"
				tabindex="0"
				aria-pressed={picked === i}
				aria-label="{formatYear(e.year)}: {e.label}"
				onclick={() => pick(i)}
				onkeydown={(ev) => key(ev, i)}
			>
				<circle cx={e.x} cy={axisY} r={picked === i ? 7 : 5} fill={picked === i ? 'var(--accent)' : 'var(--c1)'} />
				<text x={e.labelX} y={e.side > 0 ? ly : ly + 4} text-anchor="middle" class="svg-label" font-size="11">{short(e.label)}</text>
				<text x={e.labelX} y={e.side > 0 ? ly - 13 : ly + 17} text-anchor="middle" class="svg-muted" font-size="10">{formatYear(e.year)}</text>
			</g>
		{/each}
	</svg>
	<div class="viz-controls">
		<button class="viz-btn" onclick={() => step(-1)} aria-label="Previous event">◀ Prev</button>
		<button class="viz-btn" onclick={() => step(1)} aria-label="Next event">Next ▶</button>
	</div>
	<div class="viz-readout" aria-live="polite">
		{#if current}
			<span class="chip"><b>{formatYear(current.year)}</b> {current.label}{current.detail ? ` — ${current.detail}` : ''}</span>
		{:else}
			<span class="chip"><b>Tip</b> click an event, or use Prev and Next, to read about it</span>
		{/if}
	</div>
</div>

<style>
	.event {
		cursor: pointer;
	}
	.event:hover text.svg-label,
	.event.on text.svg-label {
		fill: var(--accent);
	}
	.event:focus {
		outline: none;
	}
	.event:focus-visible circle {
		stroke: var(--accent);
		stroke-width: 3;
	}
</style>
