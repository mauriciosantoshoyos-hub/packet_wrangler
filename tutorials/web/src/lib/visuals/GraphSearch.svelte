<!-- A small graph searched step by step with breadth-first (queue) or depth-first (stack) search, showing the frontier and visit order. -->
<script>
	import { DEMO_GRAPH, graphSearchFrames } from './csviz.js';

	/** @type {{ mode?: 'bfs' | 'dfs' }} */
	let { mode = 'bfs' } = $props();

	const graph = DEMO_GRAPH;
	let m = $derived(mode === 'dfs' ? 'dfs' : 'bfs');
	let start = $state('A');
	let frames = $derived(graphSearchFrames(graph, start, /** @type {'bfs' | 'dfs'} */ (m)));
	let k = $derived.by(() => (frames, 0));
	let playing = $derived.by(() => (frames, false));
	let f = $derived(frames[Math.min(k, frames.length - 1)]);
	let atEnd = $derived(k >= frames.length - 1);
	let isQueue = $derived(m === 'bfs');

	$effect(() => {
		if (!playing) return;
		const id = setInterval(() => {
			if (k >= frames.length - 1) playing = false;
			else k += 1;
		}, 900);
		return () => clearInterval(id);
	});

	const pos = Object.fromEntries(graph.nodes.map((n) => [n.id, n]));

	/** @param {string} id */
	const nodeState = (id) => {
		if (f.current === id) return 'current';
		if (f.visited.includes(id)) return 'visited';
		if (f.frontier.includes(id)) return 'frontier';
		return 'new';
	};
	/** @param {string} u @param {string} v */
	const isTree = (u, v) => f.parent[v] === u || f.parent[u] === v;

	const BOX = 34;
	/** @param {string} id */
	const choose = (id) => (start = id);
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
		<select class="viz-select" bind:value={m} aria-label="Search">
			<option value="bfs">Breadth-first (queue)</option>
			<option value="dfs">Depth-first (stack)</option>
		</select>
		<label class="svg-muted">Start
			<select class="viz-select" bind:value={start} aria-label="Start node">
				{#each graph.nodes as n (n.id)}<option value={n.id}>{n.id}</option>{/each}
			</select>
		</label>
		<button class="viz-btn" onclick={() => (k = Math.min(k + 1, frames.length - 1))} disabled={atEnd}>Step</button>
		<button class="viz-btn" onclick={() => (playing = !playing)} disabled={atEnd && !playing}>{playing ? 'Pause' : 'Play'}</button>
		<button class="viz-btn" onclick={() => ((k = 0), (playing = false))}>Reset</button>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 470" role="img" aria-label="{isQueue ? 'Breadth' : 'Depth'}-first search from {start}. Visited: {f.visited.join(', ') || 'none'}">
		{#each graph.edges as [u, v] (u + v)}
			<line class="edge" class:tree={isTree(u, v)} x1={pos[u].x} y1={pos[u].y} x2={pos[v].x} y2={pos[v].y} />
		{/each}
		{#each graph.nodes as n (n.id)}
			{@const order = f.visited.indexOf(n.id)}
			<g class="node {nodeState(n.id)}" role="button" tabindex="0" aria-label="node {n.id}; click to start here" onclick={() => choose(n.id)} onkeydown={keys(() => choose(n.id))}>
				<circle cx={n.x} cy={n.y} r="22" />
				<text x={n.x} y={n.y} text-anchor="middle" dominant-baseline="central" font-size="17">{n.id}</text>
			</g>
			{#if order >= 0}
				<circle class="badge" cx={n.x + 20} cy={n.y - 20} r="10" />
				<text class="badge-t" x={n.x + 20} y={n.y - 20} text-anchor="middle" dominant-baseline="central" font-size="11">{order + 1}</text>
			{/if}
		{/each}

		<text class="svg-label" x="20" y="365" font-size="14">{f.note}</text>

		<text class="svg-muted" x="20" y="400" font-size="12">{isQueue ? 'Queue (front → back)' : 'Stack (bottom → top)'}</text>
		{#each f.frontier as id, i (i)}
			<rect class="slot frontier" x={170 + i * (BOX + 4)} y="384" width={BOX} height="26" rx="4" />
			<text class="svg-label" x={170 + i * (BOX + 4) + BOX / 2} y="397" text-anchor="middle" dominant-baseline="central" font-size="14">{id}</text>
		{/each}
		{#if !f.frontier.length}<text class="svg-muted" x="170" y="401" font-size="12">empty</text>{/if}
		{#if f.frontier.length}
			<text class="svg-muted" x={isQueue ? 170 + BOX / 2 : 170 + (f.frontier.length - 1) * (BOX + 4) + BOX / 2} y="424" text-anchor="middle" font-size="11">{isQueue ? 'next out' : 'top: next out'}</text>
		{/if}

		<text class="svg-muted" x="20" y="452" font-size="12">Visit order</text>
		{#each f.visited as id, i (id)}
			<rect class="slot visited" x={170 + i * (BOX + 4)} y="436" width={BOX} height="26" rx="4" />
			<text class="slot-t" x={170 + i * (BOX + 4) + BOX / 2} y="449" text-anchor="middle" dominant-baseline="central" font-size="14">{id}</text>
		{/each}
	</svg>

	<div class="viz-readout">
		<span class="chip"><b>Step</b> {k} / {frames.length - 1}</span>
		<span class="chip"><b>Visited</b> {f.visited.length} of {graph.nodes.length}</span>
		<span class="chip"><b>{isQueue ? 'Queue' : 'Stack'} size</b> {f.frontier.length}</span>
		<span class="chip"><span class="key current"></span> current <span class="key frontier"></span> waiting <span class="key visited"></span> visited</span>
	</div>
</div>

<style>
	.edge {
		stroke: var(--grid);
		stroke-width: 3;
	}
	.edge.tree {
		stroke: var(--ok);
		stroke-width: 5;
	}
	.node {
		cursor: pointer;
	}
	.node circle {
		fill: var(--panel);
		stroke: var(--axis);
		stroke-width: 2;
	}
	.node text {
		fill: var(--text);
		font-weight: 700;
	}
	.node.frontier circle {
		stroke: var(--accent);
		stroke-width: 4;
		fill: color-mix(in srgb, var(--accent) 18%, var(--panel));
	}
	.node.visited circle {
		fill: var(--ok);
		stroke: var(--ok);
	}
	.node.current circle {
		fill: var(--warn);
		stroke: var(--warn);
	}
	.node.visited text,
	.node.current text {
		fill: var(--bg);
	}
	.node:focus {
		outline: none;
	}
	.node:focus-visible circle {
		stroke: var(--text);
		stroke-width: 4;
	}
	.badge {
		fill: var(--text);
	}
	.badge-t {
		fill: var(--bg);
		font-weight: 700;
	}
	.slot.frontier {
		fill: color-mix(in srgb, var(--accent) 18%, var(--panel));
		stroke: var(--accent);
		stroke-width: 2;
	}
	.slot.visited {
		fill: var(--ok);
	}
	.slot-t {
		fill: var(--bg);
		font-weight: 700;
	}
	.key {
		display: inline-block;
		width: 0.8em;
		height: 0.8em;
		border-radius: 50%;
		margin-left: 0.4em;
		vertical-align: -0.05em;
	}
	.key.current {
		background: var(--warn);
	}
	.key.frontier {
		background: color-mix(in srgb, var(--accent) 18%, var(--panel));
		border: 2px solid var(--accent);
	}
	.key.visited {
		background: var(--ok);
	}
</style>
