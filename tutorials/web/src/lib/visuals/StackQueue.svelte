<!-- Push and pop on a stack (last in, first out) beside enqueue and dequeue on a queue (first in, first out). -->
<script>
	import { pushItem, popItem, dequeueItem } from './csviz.js';

	/** @type {{ mode?: 'stack' | 'queue' | 'both' }} */
	let { mode = 'both' } = $props();

	const MAX = 8;
	let showStack = $derived(mode !== 'queue');
	let showQueue = $derived(mode !== 'stack');
	let both = $derived(showStack && showQueue);

	/** @type {number[]} */
	let stack = $state([1, 2, 3]);
	/** @type {number[]} */
	let queue = $state([1, 2, 3]);
	let next = $state(4);
	/** @type {{ stack?: number, queue?: number }} */
	let out = $state({});
	let message = $state('Add items, then remove one and see which comes out.');

	let full = $derived((showStack && stack.length >= MAX) || (showQueue && queue.length >= MAX));
	let empty = $derived((showStack && !stack.length) || (showQueue && !queue.length));

	function add() {
		if (showStack) stack = pushItem(stack, next);
		if (showQueue) queue = pushItem(queue, next);
		out = {};
		message = both ? `Added ${next} to the top of the stack and the back of the queue.` : showStack ? `Pushed ${next} onto the top.` : `Enqueued ${next} at the back.`;
		next += 1;
	}
	function remove() {
		/** @type {{ stack?: number, queue?: number }} */
		const got = {};
		if (showStack) {
			const r = popItem(stack);
			stack = r.list;
			got.stack = r.item;
		}
		if (showQueue) {
			const r = dequeueItem(queue);
			queue = r.list;
			got.queue = r.item;
		}
		out = got;
		const s = `the stack gives ${got.stack} (last in, first out)`;
		const q = `the queue gives ${got.queue} (first in, first out)`;
		message = both ? `Remove: ${s}; ${q}.` : showStack ? `Pop: ${s}.` : `Dequeue: ${q}.`;
	}
	function reset() {
		stack = [];
		queue = [];
		next = 1;
		out = {};
		message = 'Empty. Add some items.';
	}

	// Layout: the stack is a column, the queue a row.
	let sx = $derived(both ? 90 : 250);
	let qx = $derived(both ? 300 : 156);
	const BH = 26;
	const BW = 100;
	const QW = 32;
	const BOTTOM = 270;
</script>

<div class="viz-body">
	<div class="viz-controls">
		<button class="viz-btn" onclick={add} disabled={full}>{both ? `Add ${next}` : showStack ? `Push ${next}` : `Enqueue ${next}`}</button>
		<button class="viz-btn" onclick={remove} disabled={empty}>{both ? 'Remove' : showStack ? 'Pop' : 'Dequeue'}</button>
		<button class="viz-btn" onclick={reset}>Clear</button>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 300" role="img" aria-label="Stack {stack.join(', ')}; queue {queue.join(', ')}">
		{#if showStack}
			<text class="svg-label" x={sx + BW / 2} y="24" text-anchor="middle" font-size="15" font-weight="700">Stack</text>
			<path class="tray" d="M{sx - 6},{BOTTOM - MAX * BH - 6} V{BOTTOM + 4} H{sx + BW + 6} V{BOTTOM - MAX * BH - 6}" />
			{#each stack as item, i (i)}
				{@const top = i === stack.length - 1}
				<rect class="box" class:hot={top} x={sx} y={BOTTOM - (i + 1) * BH + 1} width={BW} height={BH - 2} rx="4" />
				<text class="box-t" class:hot={top} x={sx + BW / 2} y={BOTTOM - (i + 0.5) * BH} text-anchor="middle" dominant-baseline="central" font-size="14">{item}</text>
			{/each}
			{#if stack.length}
				<text class="svg-muted" x={sx + BW + 12} y={BOTTOM - (stack.length - 0.5) * BH} dominant-baseline="central" font-size="12">◂ top (in and out)</text>
			{/if}
			{#if out.stack !== undefined}
				<rect class="box gone" x={sx + BW + 14} y={BOTTOM - MAX * BH - 2} width="40" height={BH - 2} rx="4" />
				<text class="svg-label" x={sx + BW + 34} y={BOTTOM - MAX * BH + BH / 2 - 3} text-anchor="middle" dominant-baseline="central" font-size="14">{out.stack}</text>
				<text class="svg-muted" x={sx + BW + 60} y={BOTTOM - MAX * BH + BH / 2 - 3} dominant-baseline="central" font-size="12">out</text>
			{/if}
		{/if}

		{#if showQueue}
			{@const qy = 150}
			<text class="svg-label" x={qx + (MAX * (QW + 4)) / 2} y="24" text-anchor="middle" font-size="15" font-weight="700">Queue</text>
			<path class="tray" d="M{qx - 6},{qy - 4} H{qx + MAX * (QW + 4) + 2} M{qx - 6},{qy + BH + 2} H{qx + MAX * (QW + 4) + 2}" />
			{#each queue as item, i (i)}
				<rect class="box" class:hot={i === 0} x={qx + i * (QW + 4)} y={qy} width={QW} height={BH} rx="4" />
				<text class="box-t" class:hot={i === 0} x={qx + i * (QW + 4) + QW / 2} y={qy + BH / 2} text-anchor="middle" dominant-baseline="central" font-size="14">{item}</text>
			{/each}
			<text class="svg-muted" x={qx} y={qy + BH + 22} font-size="12">▴ front (out)</text>
			<text class="svg-muted" x={qx + MAX * (QW + 4)} y={qy - 12} font-size="12" text-anchor="end">in at the back ▾</text>
			{#if out.queue !== undefined}
				<rect class="box gone" x={qx} y={qy + BH + 40} width="40" height={BH - 2} rx="4" />
				<text class="svg-label" x={qx + 20} y={qy + BH + 51} text-anchor="middle" dominant-baseline="central" font-size="14">{out.queue}</text>
				<text class="svg-muted" x={qx + 48} y={qy + BH + 51} dominant-baseline="central" font-size="12">out</text>
			{/if}
		{/if}
	</svg>

	<div class="viz-readout">
		<span class="chip">{message}</span>
	</div>
</div>

<style>
	.tray {
		fill: none;
		stroke: var(--axis);
		stroke-width: 2;
	}
	.box {
		fill: var(--panel);
		stroke: var(--c1);
		stroke-width: 2;
	}
	.box.hot {
		fill: var(--c1);
	}
	.box.gone {
		fill: none;
		stroke: var(--warn);
		stroke-dasharray: 4 3;
	}
	.box-t {
		fill: var(--text);
		font-weight: 600;
	}
	.box-t.hot {
		fill: var(--bg);
	}
</style>
