<!-- Clickable cladogram: shared derived traits on the branches; pick two groups to see their most recent common ancestor. -->
<script>
	import { TREES, layoutTree, mrca, tipsUnder, sharedTraits, ancestry } from './chemviz.js';

	/** @type {{ tree?: 'vertebrates' | 'primates' | 'domains' }} */
	let { tree = 'vertebrates' } = $props();

	// svelte-ignore state_referenced_locally
	let id = $state(tree in TREES ? tree : 'vertebrates');
	/** @type {number[]} */
	let picks = $state([]);

	let lay = $derived(layoutTree(TREES[id].root));
	let nodes = $derived(lay.nodes);
	const X0 = 100;
	const X1 = 420;
	const STEM = 8;
	let spacing = $derived(Math.min(40, 290 / Math.max(1, lay.tips - 1)));
	let top = $derived(176 - ((lay.tips - 1) * spacing) / 2);
	/** @param {number} x */
	const px = (x) => X0 + (x / lay.depth) * (X1 - X0);
	/** @param {number} y */
	const py = (y) => top + y * spacing;

	let common = $derived(picks.length === 2 ? mrca(nodes, picks[0], picks[1]) : -1);
	let lit = $derived.by(() => {
		if (common < 0) return new Set(picks);
		const stop = ancestry(nodes, common);
		return new Set(picks.flatMap((p) => ancestry(nodes, p).filter((k) => !stop.includes(k))));
	});
	let members = $derived(common >= 0 ? tipsUnder(nodes, common) : []);
	let traits = $derived(common >= 0 ? sharedTraits(nodes, common) : []);

	/** @param {number} k */
	function pick(k) {
		if (picks.includes(k)) picks = picks.filter((p) => p !== k);
		else picks = picks.length >= 2 ? [k] : [...picks, k];
	}
	/** @param {KeyboardEvent} e @param {number} k */
	function key(e, k) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			pick(k);
		}
	}
	/** @param {string} next */
	function choose(next) {
		id = next;
		picks = [];
	}
	const NOTES = /** @type {Record<string, string>} */ ({
		vertebrates: "Birds are reptiles: their closest living relatives are crocodiles, not lizards. A trait on a branch is shared by everything to its right.",
		primates: 'Humans and chimpanzees are each other’s closest relatives; neither descends from the other. They share an ancestor that lived about 6–7 million years ago.',
		domains: 'Archaea look like bacteria but are closer relatives of eukaryotes (us), sharing features such as histone proteins.'
	});
</script>

<div class="viz-body">
	<div class="viz-controls">
		<select class="viz-select" aria-label="Tree" value={id} onchange={(e) => choose(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
			{#each Object.entries(TREES) as [key, t] (key)}<option value={key}>{t.title}</option>{/each}
		</select>
		<button class="viz-btn" disabled={!picks.length} onclick={() => (picks = [])}>Clear</button>
		<span class="hint">Click two groups to find their most recent common ancestor</span>
	</div>
	<svg class="viz-svg" viewBox="0 0 600 360" role="img" aria-label="Cladogram of {TREES[id].title}">
		<line x1={STEM} y1={py(nodes[0].y)} x2={X0} y2={py(nodes[0].y)} stroke={common === 0 ? 'var(--accent)' : 'var(--axis)'} stroke-width="2" />
		{#if nodes[0].trait}
			<line x1={(STEM + X0) / 2} y1={py(nodes[0].y) - 6} x2={(STEM + X0) / 2} y2={py(nodes[0].y) + 6} stroke="var(--warn)" stroke-width="3" />
			<text x={(STEM + X0) / 2} y={py(nodes[0].y) + 19} text-anchor="middle" class="svg-muted" font-size="11" style="fill: var(--warn)">{nodes[0].trait}</text>
		{/if}
		{#each nodes as n (n.id)}
			{#if n.parent >= 0}
				{@const p = nodes[n.parent]}
				<path
					d="M{px(p.x)} {py(p.y)} V{py(n.y)} H{px(n.x)}"
					fill="none"
					stroke={lit.has(n.id) && common >= 0 ? 'var(--accent)' : 'var(--axis)'}
					stroke-width={lit.has(n.id) && common >= 0 ? 3.5 : 2}
				/>
				{#if n.trait}
					{@const mx = (px(p.x) + px(n.x)) / 2}
					{@const fits = px(n.x) - px(p.x) - 8 >= n.trait.length * 5.8}
					<line x1={mx} y1={py(n.y) - 6} x2={mx} y2={py(n.y) + 6} stroke="var(--warn)" stroke-width="3" />
					<text x={fits ? mx : px(n.x) - 4} y={py(n.y) + 19} text-anchor={fits ? 'middle' : 'end'} class="svg-muted" font-size="11" style="fill: var(--warn)">{n.trait}</text>
				{/if}
			{/if}
		{/each}
		{#if common >= 0}
			{@const c = nodes[common]}
			<circle cx={px(c.x)} cy={py(c.y)} r="12" fill="var(--accent)" fill-opacity="0.2" />
			<circle cx={px(c.x)} cy={py(c.y)} r="7" fill="var(--accent)" stroke="var(--bg)" stroke-width="2" />
			<text x={px(c.x) - 8} y={py(c.y) - 10} text-anchor="end" class="svg-label" font-weight="700" style="fill: var(--accent)">MRCA</text>
		{/if}
		{#each nodes.filter((n) => n.tip) as n (n.id)}
			{@const on = picks.includes(n.id)}
			{@const member = members.includes(n.name)}
			<g
				role="button"
				tabindex="0"
				aria-pressed={on}
				aria-label="Pick {n.name}"
				style="cursor: pointer"
				onclick={() => pick(n.id)}
				onkeydown={(e) => key(e, n.id)}
			>
				<rect x={X1 - 8} y={py(n.y) - 15} width="176" height="30" fill="transparent" />
				<circle cx={X1} cy={py(n.y)} r={on ? 7 : 5} fill={on ? 'var(--accent)' : 'var(--panel-2)'} stroke={on ? 'var(--accent)' : 'var(--axis)'} stroke-width="2" />
				<text x={X1 + 14} y={py(n.y) + 5} class="svg-label" font-weight={on || member ? 700 : 400} style={member ? 'fill: var(--accent)' : ''}>{n.name}</text>
			</g>
		{/each}
	</svg>
	<div class="viz-readout">
		{#if common >= 0}
			<span class="chip"><b>Most recent common ancestor (MRCA) of</b> {nodes[picks[0]].name} + {nodes[picks[1]].name}</span>
			<span class="chip"><b>Clade</b> {nodes[common].clade || 'unnamed'}: {members.join(', ')}</span>
			<span class="chip"><b>Shared traits</b> {traits.length ? traits.join(', ') : 'none marked'}</span>
		{:else if picks.length === 1}
			<span class="chip"><b>Picked</b> {nodes[picks[0]].name} — now pick a second group</span>
		{:else}
			<span class="chip"><b>Tip</b> pick any two groups</span>
		{/if}
	</div>
	<p class="note">{NOTES[id]}</p>
</div>

<style>
	.hint {
		font-size: 0.85em;
		color: var(--muted);
	}
	.note {
		margin: 0;
		font-size: 0.9em;
		color: var(--muted);
	}
</style>
