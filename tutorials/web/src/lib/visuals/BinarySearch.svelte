<!-- Binary search on a sorted list, step by step (low, mid, high), beside the count a linear search would need. -->
<script>
	import { sortedList, binarySearchFrames, linearSearch } from './csviz.js';
	import { clamp } from './scale.js';

	/** @type {{ n?: number }} */
	let { n = 31 } = $props();

	let count = $derived(clamp(Math.round(n), 3, 40));
	let seed = $state(1);
	let list = $derived(sortedList(count, seed));
	let target = $derived(list[Math.floor(list.length * 0.7)]);
	let frames = $derived(binarySearchFrames(list, target));
	let k = $derived.by(() => (frames, 0));
	let f = $derived(frames[Math.min(k, frames.length - 1)]);
	let atEnd = $derived(k >= frames.length - 1);
	let linear = $derived(linearSearch(list, target));
	let worst = $derived(Math.ceil(Math.log2(count + 1)));

	const X0 = 20;
	let cw = $derived(560 / count);
	const CY = 80;
	let ch = $derived(Math.min(44, cw * 1.4));
	let font = $derived(Math.min(15, cw * 0.5));

	/** @param {number} i */
	const cellState = (i) => {
		if (f.found === true && f.mid === i) return 'found';
		if (f.mid === i) return 'mid';
		if (k > 0 && (i < f.low || i > f.high)) return 'out';
		return 'in';
	};

	/** Pointer labels under the cells, stacked when they share a cell. */
	let pointers = $derived.by(() => {
		if (f.found === false || f.low > f.high) return [];
		const list = [{ name: 'low', i: f.low }, { name: 'high', i: f.high }];
		return list.map((p, j) => ({ ...p, row: j === 1 && list[0].i === p.i ? 1 : 0 }));
	});

	/** @param {number} i */
	const pick = (i) => (target = list[i]);
	/** @param {Event} e */
	const typed = (e) => {
		const v = Number(/** @type {HTMLInputElement} */ (e.currentTarget).value);
		if (Number.isFinite(v)) target = Math.round(v);
	};
	/** @param {() => void} fn @returns {(e: KeyboardEvent) => void} */
	const keys = (fn) => (e) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			fn();
		}
	};
</script>

<div class="viz-body">
	<div class="viz-controls">
		<label class="svg-muted">Look for <input class="viz-input" type="number" value={target} onchange={typed} style="width: 5em" /></label>
		<button class="viz-btn" onclick={() => (k = Math.min(k + 1, frames.length - 1))} disabled={atEnd}>Step</button>
		<button class="viz-btn" onclick={() => (k = frames.length - 1)} disabled={atEnd}>Run to end</button>
		<button class="viz-btn" onclick={() => (k = 0)}>Reset</button>
		<button class="viz-btn" onclick={() => (seed += 1)}>New list</button>
		<span class="svg-muted">or click a number</span>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 190" role="img" aria-label="Binary search for {target}: {f.note}">
		<text class="svg-label" x="20" y="24" font-size="15">{f.note}</text>
		{#if f.mid !== null}
			<text class="svg-label" x={X0 + (f.mid + 0.5) * cw} y={CY - 10} font-size="12" text-anchor="middle" font-weight="700">mid ▾</text>
		{/if}
		{#each list as v, i (i)}
			{@const x = X0 + i * cw}
			<g class="cell {cellState(i)}" role="button" tabindex="0" aria-label="{v}" onclick={() => pick(i)} onkeydown={keys(() => pick(i))}>
				<rect x={x + 1} y={CY} width={cw - 2} height={ch} rx="3" />
				<text x={x + cw / 2} y={CY + ch / 2} font-size={font} text-anchor="middle" dominant-baseline="central">{v}</text>
			</g>
			{#if cw >= 16 || i % 5 === 0}
				<text class="svg-muted" x={x + cw / 2} y={CY + ch + 14} font-size={Math.min(10, cw * 0.45)} text-anchor="middle">{i}</text>
			{/if}
		{/each}
		{#each pointers as p (p.name)}
			<text class="svg-label" x={X0 + (p.i + 0.5) * cw} y={CY + ch + 32 + p.row * 16} font-size="12" text-anchor="middle">▴ {p.name}</text>
		{/each}
	</svg>

	<div class="viz-readout">
		<span class="chip"><b>Target</b> {target}</span>
		<span class="chip"><b>Binary search</b> {f.cmp} comparison{f.cmp === 1 ? '' : 's'} (never more than {worst})</span>
		<span class="chip"><b>Linear search</b> {linear.cmp} comparison{linear.cmp === 1 ? '' : 's'}</span>
		{#if f.found === true}<span class="chip" style="color: var(--ok)"><b>Found</b> at position {f.mid}</span>{/if}
		{#if f.found === false}<span class="chip" style="color: var(--bad)"><b>Not in list</b></span>{/if}
	</div>
</div>

<style>
	.cell {
		cursor: pointer;
	}
	.cell rect {
		fill: var(--panel);
		stroke: var(--axis);
	}
	.cell text {
		fill: var(--text);
		font-family: ui-monospace, monospace;
	}
	.cell.out rect {
		fill: var(--bg);
		stroke: var(--grid);
	}
	.cell.out text {
		fill: var(--muted);
		opacity: 0.5;
	}
	.cell.mid rect {
		fill: var(--warn);
		stroke: var(--warn);
	}
	.cell.found rect {
		fill: var(--ok);
		stroke: var(--ok);
	}
	.cell.mid text,
	.cell.found text {
		fill: var(--bg);
		font-weight: 700;
	}
	.cell:focus {
		outline: none;
	}
	.cell:focus-visible rect {
		stroke: var(--accent);
		stroke-width: 3;
	}
</style>
