<!-- A binary search tree (insert with the comparison path) or a min-heap stored as an array (insert sift-up, remove-min sift-down), animated step by step. -->
<script>
	import {
		bstInsert, bstFromValues, bstLayout, bstHeight, bstSize, bstInOrder,
		heapInsert, heapRemoveMin, heapFromValues, heapPosition
	} from './structviz.js';

	/**
	 * @typedef {import('./structviz.js').Bst} Bst
	 * @typedef {{ tree: Bst, hot: number[], fresh: number | null, array: number[], active: number[], note: string }} Frame
	 */

	/** @type {{ mode?: 'bst' | 'heap', values?: number[] }} */
	let { mode = 'bst', values = [50, 30, 70, 20, 40, 60, 80] } = $props();

	const MAX_LEVELS = 6;
	const MAX_HEAP = 31;
	const MAX_BST = 24;
	const LEVEL = 46;
	const TOP = 34;

	let m = $derived(mode === 'heap' ? 'heap' : 'bst');
	/** Start values: whole numbers −99…999, trimmed so the picture fits. */
	let startVals = $derived(
		(Array.isArray(values) ? values : [])
			.map(Number)
			.filter((v) => Number.isInteger(v) && v >= -99 && v <= 999)
			.reduce((acc, v) => (m === 'heap' ? acc.length < MAX_HEAP : bstHeight(bstFromValues([...acc, v])) < MAX_LEVELS && acc.length < MAX_BST) ? [...acc, v] : acc, /** @type {number[]} */ ([]))
	);
	let tree = $derived(bstFromValues(startVals));
	let heap = $derived(heapFromValues(startVals));
	let frames = $derived.by(() => (startVals, m, /** @type {Frame[]} */ ([])));
	let fk = $derived.by(() => (frames, 0));
	let playing = $derived.by(() => (frames, false));
	let text = $state('');
	let message = $state('');

	/** @returns {Frame} */
	const idle = () => ({ tree, hot: [], fresh: null, array: heap, active: [], note: m === 'bst' ? 'Type a number and press Insert.' : 'Insert a number or remove the minimum.' });
	let f = $derived(frames.length ? frames[Math.min(fk, frames.length - 1)] : idle());
	let busy = $derived(frames.length > 0 && fk < frames.length - 1);

	$effect(() => {
		if (!playing) return;
		const id = setInterval(() => {
			if (fk >= frames.length - 1) playing = false;
			else fk += 1;
		}, 800);
		return () => clearInterval(id);
	});

	/** Start showing FS from the first frame, or jump to the last if motion is reduced. @param {Frame[]} fs */
	const show = (fs) => {
		frames = fs;
		const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
		fk = still ? fs.length - 1 : 0;
		playing = !still && fs.length > 1;
	};

	/** @param {number} v */
	const insertValue = (v) => {
		message = '';
		if (m === 'bst') {
			const r = bstInsert(tree, v);
			if (!r.duplicate && (bstHeight(r.tree) >= MAX_LEVELS || bstSize(r.tree) > MAX_BST)) {
				message = `No room: ${v} would go below level ${MAX_LEVELS} (or past ${MAX_BST} nodes). Reset or pick another value.`;
				return;
			}
			const last = r.path[r.path.length - 1];
			const steps = r.path.map((_, j) => ({ tree, hot: r.path.slice(0, j + 1), fresh: null, array: [], active: [], note: r.notes[j] }));
			const place = r.path.length === 0 ? `The tree is empty: ${v} becomes the root` : `Empty spot found: ${v} becomes the ${v < last ? 'left' : 'right'} child of ${last}`;
			show(r.duplicate ? steps : [...steps, { tree: r.tree, hot: r.path, fresh: v, array: [], active: [], note: place }]);
			tree = r.tree;
		} else {
			if (heap.length >= MAX_HEAP) {
				message = `The picture holds ${MAX_HEAP} values. Remove some or reset.`;
				return;
			}
			const r = heapInsert(heap, v);
			show(r.steps.map((s) => ({ tree: null, hot: [], fresh: null, array: s.array, active: s.active, note: s.note })));
			heap = r.heap;
		}
	};

	const insertTyped = () => {
		const v = Number(text.trim());
		if (text.trim() === '' || !Number.isInteger(v) || v < -99 || v > 999) {
			message = 'Type a whole number from −99 to 999.';
			return;
		}
		insertValue(v);
	};
	const insertRandom = () => insertValue(1 + Math.floor(Math.random() * 99));
	const removeMin = () => {
		message = '';
		const r = heapRemoveMin(heap);
		show(r.steps.map((s) => ({ tree: null, hot: [], fresh: null, array: s.array, active: s.active, note: s.note })));
		heap = r.heap;
	};
	const reset = () => {
		tree = bstFromValues(startVals);
		heap = heapFromValues(startVals);
		frames = [];
		message = '';
	};
	/** @param {Event} e */
	const pickMode = (e) => {
		m = /** @type {'bst' | 'heap'} */ (/** @type {HTMLSelectElement} */ (e.currentTarget).value);
		frames = [];
		message = '';
	};

	// ----- layout
	let bstNodes = $derived(m === 'bst' ? bstLayout(f.tree) : []);
	let bstCount = $derived(bstNodes.length);
	/** @param {number} order */
	const bstX = (order) => 20 + ((order + 0.5) / Math.max(1, bstCount)) * 560;
	let bstPos = $derived(Object.fromEntries(bstNodes.map((n) => [n.value, [bstX(n.order), TOP + n.depth * LEVEL]])));
	let r = $derived(m === 'bst' ? Math.max(11, Math.min(19, 560 / Math.max(1, bstCount) / 2 - 2)) : Math.max(13, Math.min(19, 560 / 2 ** Math.floor(Math.log2(Math.max(1, f.array.length))) / 2 - 2)));
	/** @param {number} i @returns {[number, number]} */
	const heapXY = (i) => {
		const p = heapPosition(i);
		return [20 + p.x * 560, TOP + p.depth * LEVEL];
	};

	let strip = $derived(m === 'bst' ? bstInOrder(f.tree) : f.array);
	let box = $derived(Math.min(38, 560 / Math.max(1, strip.length)));
	let stripX = $derived(300 - (box * strip.length) / 2);
	let size = $derived(m === 'bst' ? bstSize(f.tree) : f.array.length);
	let height = $derived(m === 'bst' ? bstHeight(f.tree) : f.array.length ? Math.floor(Math.log2(f.array.length)) : -1);
</script>

<div class="viz-body">
	<div class="viz-controls">
		<select class="viz-select" value={m} onchange={pickMode} aria-label="Structure">
			<option value="bst">Binary search tree</option>
			<option value="heap">Min-heap</option>
		</select>
		<input class="viz-input num" bind:value={text} inputmode="numeric" placeholder="e.g. 45" aria-label="Number to insert" onkeydown={(e) => e.key === 'Enter' && insertTyped()} />
		<button class="viz-btn" onclick={insertTyped} disabled={busy}>Insert</button>
		<button class="viz-btn" onclick={insertRandom} disabled={busy}>Random</button>
		{#if m === 'heap'}<button class="viz-btn" onclick={removeMin} disabled={busy || !heap.length}>Remove min</button>{/if}
		{#if busy}<button class="viz-btn" onclick={() => ((fk = frames.length - 1), (playing = false))}>Skip</button>{/if}
		<button class="viz-btn" onclick={reset}>Reset</button>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 390" role="img" aria-label="{m === 'bst' ? 'Binary search tree' : 'Min-heap'} with {size} values. {f.note}">
		{#if m === 'bst'}
			{#each bstNodes as n (n.value)}
				{#if n.parent !== null}
					<line class="edge" class:hot={f.hot.includes(n.parent) && (f.hot.includes(n.value) || f.fresh === n.value)} x1={bstPos[n.parent][0]} y1={bstPos[n.parent][1]} x2={bstPos[n.value][0]} y2={bstPos[n.value][1]} />
				{/if}
			{/each}
			{#each bstNodes as n (n.value)}
				{@const [x, y] = bstPos[n.value]}
				<g class="node" class:hot={f.hot.includes(n.value)} class:cur={f.fresh === null && f.hot[f.hot.length - 1] === n.value} class:fresh={f.fresh === n.value}>
					<circle cx={x} cy={y} {r} />
					<text {x} {y} text-anchor="middle" dominant-baseline="central" font-size={r > 15 ? 13 : 11}>{n.value}</text>
				</g>
			{/each}
			{#if !bstNodes.length}<text class="svg-muted" x="300" y="120" text-anchor="middle">empty tree</text>{/if}
		{:else}
			{#each f.array as _, i (i)}
				{#if i > 0}
					{@const a = heapXY((i - 1) >> 1)}
					{@const b = heapXY(i)}
					<line class="edge" class:hot={f.active.includes(i) && f.active.includes((i - 1) >> 1)} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
				{/if}
			{/each}
			{#each f.array as v, i (i)}
				{@const [x, y] = heapXY(i)}
				<g class="node" class:cur={f.active.includes(i)} class:root={i === 0 && !f.active.includes(0)}>
					<circle cx={x} cy={y} {r} />
					<text {x} {y} text-anchor="middle" dominant-baseline="central" font-size={r > 15 ? 13 : 11}>{v}</text>
				</g>
			{/each}
			{#if !f.array.length}<text class="svg-muted" x="300" y="120" text-anchor="middle">empty heap</text>{/if}
		{/if}

		<text class="svg-label" x="300" y="300" text-anchor="middle" font-size="14">{f.note}</text>

		<text class="svg-muted" x="20" y="326">{m === 'bst' ? 'In-order (always sorted):' : 'Stored as an array: children of i at 2i+1 and 2i+2'}</text>
		{#each strip as v, i (i)}
			<rect class="cell" class:cur={m === 'heap' ? f.active.includes(i) : f.fresh === v} x={stripX + i * box} y="336" width={box - 2} height="26" rx="3" />
			<text class="svg-label" x={stripX + i * box + box / 2 - 1} y="349" text-anchor="middle" dominant-baseline="central" font-size={box > 28 ? 13 : 10}>{v}</text>
			{#if m === 'heap'}<text class="svg-muted" x={stripX + i * box + box / 2 - 1} y="376" text-anchor="middle" font-size="10">{i}</text>{/if}
		{/each}
	</svg>

	<div class="viz-readout">
		<span class="chip"><b>Size</b> {size}</span>
		<span class="chip"><b>Height</b> {height < 0 ? '— (empty)' : `${height} (edges on the longest root-to-leaf path)`}</span>
		{#if m === 'heap'}<span class="chip"><b>Minimum</b> {f.array.length ? f.array[0] : '—'} (always the root)</span>{/if}
		{#if frames.length > 1}<span class="chip"><b>Step</b> {Math.min(fk, frames.length - 1) + 1} / {frames.length}</span>{/if}
		{#if message}<span class="chip warn">{message}</span>{/if}
	</div>
</div>

<style>
	.num {
		min-width: 5rem;
		width: 6rem;
	}
	.edge {
		stroke: var(--axis);
		stroke-width: 2;
	}
	.edge.hot {
		stroke: var(--warn);
		stroke-width: 4;
	}
	.node circle {
		fill: var(--panel);
		stroke: var(--text);
		stroke-width: 2;
	}
	.node text {
		fill: var(--text);
		font-weight: 700;
	}
	.node.hot circle {
		stroke: var(--warn);
		stroke-width: 3;
		fill: color-mix(in srgb, var(--warn) 15%, var(--panel));
	}
	.node.cur circle {
		fill: var(--warn);
		stroke: var(--warn);
	}
	.node.fresh circle {
		fill: var(--ok);
		stroke: var(--ok);
	}
	.node.root circle {
		stroke: var(--accent);
		stroke-width: 3;
	}
	.node.cur text,
	.node.fresh text {
		fill: var(--bg);
	}
	.cell {
		fill: var(--panel-2);
		stroke: var(--axis);
	}
	.cell.cur {
		fill: color-mix(in srgb, var(--warn) 35%, var(--panel));
		stroke: var(--warn);
		stroke-width: 2;
	}
	.chip.warn {
		background: color-mix(in srgb, var(--warn) 20%, var(--panel-2));
	}
</style>
