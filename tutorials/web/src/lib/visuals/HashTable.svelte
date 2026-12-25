<!-- A hash table with chaining: each key's FNV-1a hash picks a bucket, collisions share a list, and resizing doubles the buckets and rehashes. -->
<script>
	import { htFromKeys, htInsert, htRemove, htResize, htKeys, htLoad, hashBucket } from './structviz.js';
	import { hex32 } from './csviz.js';
	import { formatNumber } from '../expr.js';

	/** @type {{ size?: number, keys?: string[] }} */
	let { size = 8, keys = ['cat', 'dog', 'emu', 'fox', 'gnu'] } = $props();

	const MAX = 32;
	const H = 400;
	let startSize = $derived(Math.max(1, Math.min(MAX, Math.round(Number(size) || 8))));
	let startKeys = $derived((Array.isArray(keys) ? keys : []).map((k) => String(k).trim().slice(0, 12)).filter(Boolean));
	let table = $derived(htFromKeys(startKeys, startSize));
	let text = $state('');
	/** @type {{ key: string, bucket: number, line: string, kind: 'in' | 'out' | 'warn' } | null} */
	let last = $state(null);

	let count = $derived(htKeys(table).length);
	let load = $derived(htLoad(table));
	let longest = $derived(Math.max(0, ...table.buckets.map((c) => c.length)));

	/** @param {string} k @param {number} n */
	const explain = (k, n) => {
		const { hash, bucket } = hashBucket(k, n);
		return `FNV-1a("${k}") = 0x${hex32(hash)} = ${hash}; ${hash} mod ${n} = ${bucket}`;
	};
	const clean = () => text.trim().slice(0, 12);
	const insert = () => {
		const k = clean();
		if (!k) return (last = { key: '', bucket: -1, line: 'Type a key first.', kind: 'warn' });
		const r = htInsert(table, k);
		table = r.table;
		last = {
			key: k,
			bucket: r.bucket,
			kind: r.duplicate ? 'warn' : 'in',
			line: `${explain(k, table.size)} → ${r.duplicate ? 'already there, not added again' : r.collisions ? `collision: chained after ${r.collisions} key${r.collisions > 1 ? 's' : ''}` : 'empty bucket, no collision'}`
		};
	};
	const remove = () => {
		const k = clean();
		if (!k) return (last = { key: '', bucket: -1, line: 'Type the key to remove.', kind: 'warn' });
		const r = htRemove(table, k);
		table = r.table;
		last = { key: k, bucket: r.bucket, kind: r.found ? 'out' : 'warn', line: `${explain(k, table.size)} → ${r.found ? 'found in that bucket and removed' : 'not in that bucket, so not in the table'}` };
	};
	const resize = () => {
		table = htResize(table);
		last = { key: '', bucket: -1, kind: 'in', line: `Resized to ${table.size} buckets: every key rehashed with mod ${table.size}, so many moved.` };
	};
	const reset = () => {
		table = htFromKeys(startKeys, startSize);
		last = null;
	};

	// ----- layout: one column of buckets, or two once there are more than 16
	let cols = $derived(table.size > 16 ? 2 : 1);
	let rows = $derived(Math.ceil(table.size / cols));
	let rowH = $derived(Math.min(40, H / rows));
	let colW = $derived(600 / cols);
	let nodeW = $derived(cols === 1 ? 74 : 56);
	let fits = $derived(Math.max(1, Math.floor((colW - 56) / (nodeW + 14))));
	let chars = $derived(cols === 1 ? 9 : 6);
	/** @param {number} b */
	const origin = (b) => [Math.floor(b / rows) * colW + 6, Math.max(0, (H - rows * rowH) / 2) + (b % rows) * rowH + 4];
	/** @param {string} k */
	const short = (k) => (k.length > chars ? k.slice(0, chars - 1) + '…' : k);
</script>

<div class="viz-body">
	<div class="viz-controls">
		<input class="viz-input" bind:value={text} maxlength="12" placeholder="key, e.g. owl" aria-label="Key" spellcheck="false" onkeydown={(e) => e.key === 'Enter' && insert()} />
		<button class="viz-btn" onclick={insert}>Insert</button>
		<button class="viz-btn" onclick={remove}>Remove</button>
		<button class="viz-btn" onclick={resize} disabled={table.size * 2 > MAX} title={table.size * 2 > MAX ? `This picture holds at most ${MAX} buckets` : ''}>Resize ×2</button>
		<button class="viz-btn" onclick={reset}>Reset</button>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 {H + 8}" role="img" aria-label="Hash table with {table.size} buckets and {count} keys, load factor {formatNumber(load, 2)}">
		{#each table.buckets as chain, b (b)}
			{@const [x, y] = origin(b)}
			{@const h = rowH - 6}
			{@const hit = last !== null && last.bucket === b}
			<rect class="bucket" class:hit x={x} y={y} width="40" height={h} rx="4" />
			<text class="svg-label" x={x + 20} y={y + h / 2} text-anchor="middle" dominant-baseline="central" font-size={Math.min(13, h * 0.6)}>{b}</text>
			{#if !chain.length}
				<text class="svg-muted" x={x + 52} y={y + h / 2} dominant-baseline="central" font-size={Math.min(11.5, h * 0.55)}>∅</text>
			{/if}
			{#each chain.slice(0, fits) as k, j (k)}
				{@const nx = x + 54 + j * (nodeW + 14)}
				<line class="link" x1={nx - 14} y1={y + h / 2} x2={nx - 3} y2={y + h / 2} />
				<path class="tip" d="M{nx - 3} {y + h / 2 - 3.5} L{nx + 1} {y + h / 2} L{nx - 3} {y + h / 2 + 3.5} Z" />
				<rect class="node" class:fresh={hit && last?.key === k && last?.kind === 'in'} x={nx + 1} y={y} width={nodeW} height={h} rx="4" />
				<text class="svg-label" x={nx + 1 + nodeW / 2} y={y + h / 2} text-anchor="middle" dominant-baseline="central" font-size={Math.min(13, h * 0.6)}>{short(k)}</text>
			{/each}
			{#if chain.length > fits}
				<text class="svg-muted" x={x + 54 + fits * (nodeW + 14)} y={y + h / 2} dominant-baseline="central" font-size={Math.min(11.5, h * 0.55)}>+{chain.length - fits}</text>
			{/if}
		{/each}
	</svg>

	{#if last}<p class="line {last.kind}">{last.line}</p>{/if}

	<div class="viz-readout">
		<span class="chip"><b>Keys</b> {count}</span>
		<span class="chip"><b>Buckets</b> {table.size}</span>
		<span class="chip" class:high={load > 1}><b>Load factor</b> {count} / {table.size} = {formatNumber(load, 3)}{load > 1 ? ' (high: resize?)' : ''}</span>
		<span class="chip"><b>Longest chain</b> {longest}</span>
	</div>
</div>

<style>
	.bucket {
		fill: var(--panel-2);
		stroke: var(--axis);
		stroke-width: 1.5;
	}
	.bucket.hit {
		fill: color-mix(in srgb, var(--warn) 30%, var(--panel));
		stroke: var(--warn);
		stroke-width: 2.5;
	}
	.node {
		fill: var(--panel);
		stroke: var(--c1);
		stroke-width: 2;
	}
	.node.fresh {
		fill: color-mix(in srgb, var(--ok) 25%, var(--panel));
		stroke: var(--ok);
	}
	.link {
		stroke: var(--axis);
		stroke-width: 1.5;
	}
	.tip {
		fill: var(--axis);
	}
	.line {
		margin: 0;
		font-family: var(--mono);
		font-size: 0.85rem;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.line.warn {
		color: var(--warn);
	}
	.line.out {
		color: var(--muted);
	}
	.chip.high {
		background: color-mix(in srgb, var(--warn) 20%, var(--panel-2));
	}
</style>
