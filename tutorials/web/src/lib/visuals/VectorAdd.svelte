<!-- Two vectors A and B drawn tip to tail with their resultant (add / subtract), or from one origin with their dot product. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { polarToVec, vecToPolar } from './physviz.js';

	/** @type {{ a?: [number, number], b?: [number, number], mode?: 'add' | 'subtract' | 'dot' }} */
	let { a = [4, 30], b = [3, 110], mode = 'add' } = $props();

	const uid = $props.id();
	let aLen = $state(untrack(() => a[0]));
	let aAng = $state(untrack(() => a[1]));
	let bLen = $state(untrack(() => b[0]));
	let bAng = $state(untrack(() => b[1]));
	let view = $state(untrack(() => mode));

	const W = 600;
	const H = 360;
	const O = { x: 300, y: 190 };
	const S = 14; // pixels per unit

	/** @param {{ x: number, y: number }} v */
	const px = (v) => ({ x: O.x + v.x * S, y: O.y - v.y * S });

	let A = $derived(polarToVec(aLen, aAng));
	let B = $derived(polarToVec(bLen, bAng));
	let Bdrawn = $derived(view === 'subtract' ? { x: -B.x, y: -B.y } : B);
	let R = $derived({ x: A.x + Bdrawn.x, y: A.y + Bdrawn.y });
	let Rp = $derived(vecToPolar(R));
	let dot = $derived(A.x * B.x + A.y * B.y);
	let between = $derived.by(() => {
		const d = Math.abs(((bAng - aAng) % 360 + 540) % 360 - 180);
		return d;
	});
	let proj = $derived(aLen > 0 ? { x: (dot / (aLen * aLen)) * A.x, y: (dot / (aLen * aLen)) * A.y } : { x: 0, y: 0 });

	const gridX = Array.from({ length: 43 }, (_, i) => i - 21);
	const gridY = Array.from({ length: 27 }, (_, i) => i - 13);

	/**
	 * A label position a little to the left of the middle of segment p→q.
	 * @param {{ x: number, y: number }} p
	 * @param {{ x: number, y: number }} q
	 */
	function labelAt(p, q) {
		const dx = q.x - p.x;
		const dy = q.y - p.y;
		const len = Math.hypot(dx, dy) || 1;
		return { x: (p.x + q.x) / 2 - (dy / len) * 14, y: (p.y + q.y) / 2 + (dx / len) * 14 + 4 };
	}

	/** Arc path for the angle between A and B at the origin. */
	let arc = $derived.by(() => {
		const r = 26;
		const a0 = (aAng * Math.PI) / 180;
		let diff = ((bAng - aAng) % 360 + 540) % 360 - 180;
		const a1 = a0 + (diff * Math.PI) / 180;
		const p0 = { x: O.x + r * Math.cos(a0), y: O.y - r * Math.sin(a0) };
		const p1 = { x: O.x + r * Math.cos(a1), y: O.y - r * Math.sin(a1) };
		return `M ${p0.x} ${p0.y} A ${r} ${r} 0 0 ${diff > 0 ? 0 : 1} ${p1.x} ${p1.y}`;
	});

	let pA = $derived(px(A));
	let pB0 = $derived(view === 'dot' ? O : pA);
	let pBend = $derived(view === 'dot' ? px(B) : px(R));
	let pR = $derived(px(R));
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Vectors A and B and their {view === 'dot' ? 'dot product' : view === 'add' ? 'sum' : 'difference'}">
		<defs>
			{#each [['a', 'var(--c1)'], ['b', 'var(--c2)'], ['r', 'var(--accent)']] as [k, c] (k)}
				<marker id="{uid}-{k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
					<path d="M0 0 L10 5 L0 10 z" fill={c} />
				</marker>
			{/each}
		</defs>
		{#each gridX as gx (gx)}
			<line x1={O.x + gx * S} y1="0" x2={O.x + gx * S} y2={H} stroke="var(--grid)" stroke-width="1" />
		{/each}
		{#each gridY as gy (gy)}
			<line x1="0" y1={O.y - gy * S} x2={W} y2={O.y - gy * S} stroke="var(--grid)" stroke-width="1" />
		{/each}
		<line x1="0" y1={O.y} x2={W} y2={O.y} stroke="var(--axis)" stroke-width="1.5" />
		<line x1={O.x} y1="0" x2={O.x} y2={H} stroke="var(--axis)" stroke-width="1.5" />
		<text class="svg-muted" x={W - 8} y={O.y - 6} text-anchor="end">x</text>
		<text class="svg-muted" x={O.x + 6} y="14">y</text>
		<text class="svg-muted" x="8" y={H - 8}>grid square = 1 unit</text>

		{#if view === 'dot'}
			<path d={arc} fill="none" stroke="var(--muted)" stroke-width="1.5" />
			<line x1={px(B).x} y1={px(B).y} x2={px(proj).x} y2={px(proj).y} stroke="var(--muted)" stroke-dasharray="4 4" />
			<line x1={O.x} y1={O.y} x2={px(proj).x} y2={px(proj).y} stroke="var(--c2)" stroke-width="6" stroke-opacity="0.35" />
			<text class="svg-muted" x={px(proj).x + 6} y={px(proj).y + 16}>B projected on A</text>
		{:else}
			{#if view === 'subtract' && bLen > 0}
				<line x1={O.x} y1={O.y} x2={px(B).x} y2={px(B).y} stroke="var(--c2)" stroke-width="2" stroke-dasharray="5 5" opacity="0.6" marker-end="url(#{uid}-b)" />
				<text class="svg-muted" x={labelAt(O, px(B)).x} y={labelAt(O, px(B)).y}>B</text>
			{/if}
			<line x1={O.x} y1={O.y} x2={pR.x} y2={O.y} stroke="var(--accent)" stroke-dasharray="3 4" opacity="0.7" />
			<line x1={pR.x} y1={O.y} x2={pR.x} y2={pR.y} stroke="var(--accent)" stroke-dasharray="3 4" opacity="0.7" />
			<text class="svg-muted" x={(O.x + pR.x) / 2} y={O.y + (R.y >= 0 ? 16 : -8)} text-anchor="middle">Rx</text>
			<text class="svg-muted" x={pR.x + (R.x >= 0 ? 6 : -6)} y={(O.y + pR.y) / 2} text-anchor={R.x >= 0 ? 'start' : 'end'}>Ry</text>
			{#if Rp.length > 0.05}
				<line x1={O.x} y1={O.y} x2={pR.x} y2={pR.y} stroke="var(--accent)" stroke-width="3.5" marker-end="url(#{uid}-r)" />
				<text class="svg-label" x={labelAt(pR, O).x} y={labelAt(pR, O).y} fill="var(--accent)">{view === 'add' ? 'A + B' : 'A − B'}</text>
			{/if}
		{/if}

		{#if aLen > 0}
			<line x1={O.x} y1={O.y} x2={pA.x} y2={pA.y} stroke="var(--c1)" stroke-width="3" marker-end="url(#{uid}-a)" />
			<text class="svg-label" x={labelAt(O, pA).x} y={labelAt(O, pA).y} fill="var(--c1)">A</text>
		{/if}
		{#if bLen > 0}
			<line x1={pB0.x} y1={pB0.y} x2={pBend.x} y2={pBend.y} stroke="var(--c2)" stroke-width="3" marker-end="url(#{uid}-b)" />
			<text class="svg-label" x={labelAt(pB0, pBend).x} y={labelAt(pB0, pBend).y} fill="var(--c2)">{view === 'subtract' ? '−B' : 'B'}</text>
		{/if}
		<circle cx={O.x} cy={O.y} r="3" fill="var(--text)" />
	</svg>

	<div class="viz-controls">
		<Slider label="|A|" min={0} max={6} step={0.1} bind:value={aLen} />
		<Slider label="A angle" min={0} max={360} step={1} bind:value={aAng} unit="°" />
		<Slider label="|B|" min={0} max={6} step={0.1} bind:value={bLen} />
		<Slider label="B angle" min={0} max={360} step={1} bind:value={bAng} unit="°" />
		<select class="viz-select" bind:value={view} aria-label="Operation">
			<option value="add">A + B</option>
			<option value="subtract">A − B</option>
			<option value="dot">A · B (dot)</option>
		</select>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>A</b> ({formatNumber(A.x)}, {formatNumber(A.y)})</span>
		<span class="chip"><b>B</b> ({formatNumber(B.x)}, {formatNumber(B.y)})</span>
		{#if view === 'dot'}
			<span class="chip"><b>angle between</b> {formatNumber(between)}°</span>
			<span class="chip"><b>A · B = |A||B|cos θ</b> {formatNumber(dot)}</span>
		{:else}
			<span class="chip"><b>{view === 'add' ? 'A + B' : 'A − B'}</b> ({formatNumber(R.x)}, {formatNumber(R.y)})</span>
			<span class="chip"><b>length</b> {formatNumber(Rp.length)}</span>
			<span class="chip"><b>angle</b> {formatNumber(((Rp.angleDeg % 360) + 360) % 360)}°</span>
		{/if}
	</div>
</div>
