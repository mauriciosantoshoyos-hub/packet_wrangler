<!-- A map of ideas or thinkers as boxes joined by labelled arrows, laid out left to right in order; click a box for its detail. -->
<script>
	import { layerLayout } from './structviz.js';
	import { wrapText } from './lifeviz.js';

	/** @typedef {import('./structviz.js').MapNode} MapNode @typedef {import('./structviz.js').MapEdge} MapEdge */

	/** @type {{ nodes: MapNode[], edges: MapEdge[], title?: string }} */
	let { nodes, edges, title = '' } = $props();

	const uid = $props.id();
	const BOX_W = 132;
	const GAP_X = 64;
	const GAP_Y = 22;
	const LINE = 15;
	const PAD = 12;
	const CHARS = 17;

	let ns = $derived((Array.isArray(nodes) ? nodes : []).filter((n) => n && typeof n.id === 'string'));
	let es = $derived((Array.isArray(edges) ? edges : []).filter((e) => e && typeof e.from === 'string' && typeof e.to === 'string'));
	let layout = $derived(layerLayout(ns, es));
	/** @type {string | null} */
	let selected = $state(null);

	let geo = $derived.by(() => {
		if (!layout.ok) return null;
		const lines = Object.fromEntries(ns.map((n) => [n.id, wrapText(n.label ?? n.id, CHARS)]));
		const hOf = (/** @type {string} */ id) => lines[id].length * LINE + PAD;
		const colH = layout.columns.map((col) => col.reduce((s, id) => s + hOf(id), 0) + GAP_Y * Math.max(0, col.length - 1));
		const top = title ? 44 : 16;
		const height = top + Math.max(0, ...colH) + 18;
		const width = Math.max(600, 24 * 2 + layout.columns.length * (BOX_W + GAP_X) - GAP_X);
		const left = (width - (layout.columns.length * (BOX_W + GAP_X) - GAP_X)) / 2;
		/** @typedef {{ x: number, y: number, h: number, lines: string[] }} Box */
		const placed = layout.columns.flatMap((col, c) =>
			col.reduce((acc, id) => {
				const prev = acc[acc.length - 1]?.[1];
				const y = prev ? prev.y + prev.h + GAP_Y : top + (Math.max(0, ...colH) - colH[c]) / 2;
				return [...acc, /** @type {[string, Box]} */ ([id, { x: left + c * (BOX_W + GAP_X), y, h: hOf(id), lines: lines[id] }])];
			}, /** @type {[string, Box][]} */ ([]))
		);
		return { width, height, box: /** @type {Record<string, Box>} */ (Object.fromEntries(placed)) };
	});

	let arrows = $derived.by(() => {
		if (!geo) return [];
		const g = geo;
		return es.map((e, i) => {
			const a = g.box[e.from];
			const b = g.box[e.to];
			const x1 = a.x + BOX_W;
			const y1 = a.y + a.h / 2;
			const x2 = b.x - 3;
			const y2 = b.y + b.h / 2;
			const dx = Math.max(30, (x2 - x1) * 0.5);
			return {
				key: `${e.from}>${e.to}>${i}`,
				e,
				d: `M${x1} ${y1} C${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
				mid: [(x1 + x2) / 2, (y1 + y2) / 2]
			};
		});
	});

	let sel = $derived(selected !== null && ns.some((n) => n.id === selected) ? selected : null);
	let linked = $derived(sel === null ? [] : es.flatMap((e) => (e.from === sel ? [e.to] : e.to === sel ? [e.from] : [])));
	let node = $derived(ns.find((n) => n.id === sel) ?? null);
	/** @param {string} id */
	const labelOf = (id) => ns.find((n) => n.id === id)?.label ?? id;

	/** @param {string} id */
	const choose = (id) => (selected = sel === id ? null : id);
	/** @param {string} id @returns {(e: KeyboardEvent) => void} */
	const keys = (id) => (e) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			choose(id);
		} else if (e.key === 'Escape') selected = null;
	};
</script>

<div class="viz-body">
	{#if !layout.ok}
		<p class="viz-error">Concept map: {layout.error}</p>
	{:else if geo}
		<svg class="viz-svg" viewBox="0 0 {geo.width} {geo.height}" role="img" aria-label="{title || 'Concept map'}: {es.map((e) => `${labelOf(e.from)} ${e.label ?? '→'} ${labelOf(e.to)}`).join('; ')}">
			<defs>
				<marker id="{uid}-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 Z" class="tip" /></marker>
				<marker id="{uid}-h" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 Z" class="tip hot" /></marker>
			</defs>
			{#if title}<text class="svg-label map-title" x={geo.width / 2} y="24" text-anchor="middle" font-size="16">{title}</text>{/if}

			{#each arrows as a (a.key)}
				{@const hot = sel !== null && (a.e.from === sel || a.e.to === sel)}
				<path class="arrow" class:hot class:dim={sel !== null && !hot} d={a.d} marker-end="url(#{uid}-{hot ? 'h' : 'a'})" />
			{/each}
			{#each arrows as a (a.key)}
				{@const hot = sel !== null && (a.e.from === sel || a.e.to === sel)}
				{#if a.e.label}
					{@const w = a.e.label.length * 6.4 + 10}
					<g class:dim={sel !== null && !hot}>
						<rect class="lbl" class:hot x={a.mid[0] - w / 2} y={a.mid[1] - 9} width={w} height="18" rx="9" />
						<text class="svg-muted" class:hot-t={hot} x={a.mid[0]} y={a.mid[1]} text-anchor="middle" dominant-baseline="central" font-size="11">{a.e.label}</text>
					</g>
				{/if}
			{/each}

			{#each ns as n (n.id)}
				{@const b = geo.box[n.id]}
				<g class="box" class:on={sel === n.id} class:near={linked.includes(n.id)} class:dim={sel !== null && sel !== n.id && !linked.includes(n.id)} class:has={!!n.detail}
					role="button" tabindex="0" aria-pressed={sel === n.id} aria-label="{n.label ?? n.id}{n.detail ? ': ' + n.detail : ''}"
					onclick={() => choose(n.id)} onkeydown={keys(n.id)}>
					<rect x={b.x} y={b.y} width={BOX_W} height={b.h} rx="8" />
					{#each b.lines as line, i (i)}
						<text x={b.x + BOX_W / 2} y={b.y + PAD / 2 + LINE * i + LINE / 2 + 1} text-anchor="middle" dominant-baseline="central" font-size="12.5">{line}</text>
					{/each}
				</g>
			{/each}
		</svg>

		{#if node}
			<div class="detail">
				<b>{node.label ?? node.id}</b>
				{#if node.detail}<span>{node.detail}</span>{/if}
				<ul>
					{#each es.filter((e) => e.from === node.id || e.to === node.id) as e, i (i)}
						<li>{e.from === node.id ? `→ ${e.label ?? 'leads to'} ${labelOf(e.to)}` : `← ${labelOf(e.from)} ${e.label ?? 'leads to'} this`}</li>
					{/each}
				</ul>
			</div>
		{:else}
			<p class="hint">Click a box for its detail and links. Arrows run left to right in order.</p>
		{/if}
	{/if}
</div>

<style>
	.map-title {
		font-weight: 700;
	}
	.arrow {
		fill: none;
		stroke: var(--axis);
		stroke-width: 2;
	}
	.arrow.hot {
		stroke: var(--accent);
		stroke-width: 3.5;
	}
	.tip {
		fill: var(--axis);
	}
	.tip.hot {
		fill: var(--accent);
	}
	.lbl {
		fill: var(--panel);
		stroke: var(--grid);
	}
	.lbl.hot {
		stroke: var(--accent);
	}
	.hot-t {
		fill: var(--accent);
		font-weight: 700;
	}
	.dim {
		opacity: 0.28;
	}
	.box {
		cursor: pointer;
	}
	.box rect {
		fill: var(--panel);
		stroke: var(--axis);
		stroke-width: 2;
	}
	.box.has rect {
		stroke: var(--c1);
	}
	.box text {
		fill: var(--text);
		font-weight: 600;
	}
	.box.near rect {
		stroke: var(--accent);
		fill: color-mix(in srgb, var(--accent) 10%, var(--panel));
	}
	.box.on rect {
		fill: var(--accent);
		stroke: var(--accent);
	}
	.box.on text {
		fill: var(--bg);
	}
	.box:focus {
		outline: none;
	}
	.box:focus-visible rect {
		stroke: var(--text);
		stroke-width: 3.5;
	}
	.detail {
		display: grid;
		gap: 0.25rem;
		padding: 0.6rem 0.8rem;
		border-radius: 8px;
		background: var(--panel-2);
		font-size: 0.95rem;
	}
	.detail ul {
		margin: 0;
		padding-left: 1.1rem;
		color: var(--muted);
		font-size: 0.88rem;
	}
	.hint {
		margin: 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
	.viz-error {
		color: var(--bad);
		margin: 0;
	}
	@media (prefers-reduced-motion: no-preference) {
		.box rect,
		.arrow,
		.dim {
			transition: opacity 0.2s, fill 0.2s, stroke 0.2s;
		}
	}
</style>
