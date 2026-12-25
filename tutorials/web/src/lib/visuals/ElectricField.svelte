<!-- The electric field (arrows) and potential (shaded bands, whose edges are equipotentials) of two point charges, with the force between them. -->
<script>
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { clamp } from './scale.js';
	import { fieldAt, coulombForce } from './physviz.js';

	/** @type {{ q1?: number, q2?: number, separation?: number }} */
	let { q1 = 2, q2 = -2, separation = 10 } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 360;
	const PX_PER_M = 1500; // 15 px per cm, so the view is 40 cm × 24 cm
	const CELL = 15;
	const STEP = 30;
	const BANDS = 8;

	/** @param {number} px */
	const toM = (px) => px / PX_PER_M;

	let x1 = $derived(W / 2 - (separation * 15) / 2);
	let x2 = $derived(W / 2 + (separation * 15) / 2);
	let charges = $derived([
		{ q: q1 * 1e-6, x: toM(x1), y: toM(H / 2) },
		{ q: q2 * 1e-6, x: toM(x2), y: toM(H / 2) }
	]);

	/** @param {number} v */
	const band = (v) => Math.round(clamp((Math.log10(Math.abs(v) + 1e-30) - 3) / 4, 0, 1) * BANDS);

	let cells = $derived.by(() => {
		const out = [];
		for (let y = 0; y < H; y += CELL) {
			for (let x = 0; x < W; x += CELL) {
				const v = fieldAt(charges, toM(x + CELL / 2), toM(y + CELL / 2)).v;
				const b = band(v);
				if (b > 0) out.push({ x, y, pos: v > 0, op: (b / BANDS) * 0.55 });
			}
		}
		return out;
	});

	let arrows = $derived.by(() => {
		const out = [];
		for (let y = STEP / 2; y < H; y += STEP) {
			for (let x = STEP / 2; x < W; x += STEP) {
				if (Math.hypot(x - x1, y - H / 2) < 20 || Math.hypot(x - x2, y - H / 2) < 20) continue;
				const e = fieldAt(charges, toM(x), toM(y));
				const mag = Math.hypot(e.ex, e.ey);
				if (!(mag > 0)) continue;
				const ux = e.ex / mag;
				const uy = e.ey / mag; // SVG y grows downward, as our y does
				const op = clamp((Math.log10(mag) - 3) / 4, 0.15, 1);
				out.push({ x1: x - ux * 8, y1: y - uy * 8, x2: x + ux * 8, y2: y + uy * 8, op });
			}
		}
		return out;
	});

	let r = $derived(separation / 100);
	let force = $derived(coulombForce(q1 * 1e-6, q2 * 1e-6, r));
	let kind = $derived(force > 0 ? 'repel' : force < 0 ? 'attract' : 'no force');
	// Arrow on each charge: away from the other when repelling, toward it when attracting.
	let push = $derived(force === 0 ? 0 : force > 0 ? 1 : -1);

	/** @param {number} q */
	const chargeColor = (q) => (q > 0 ? 'var(--bad)' : q < 0 ? 'var(--c1)' : 'var(--muted)');
	/** @param {number} q */
	const sign = (q) => (q > 0 ? '+' : q < 0 ? '−' : '0');
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Electric field of a {formatNumber(q1)} and a {formatNumber(q2)} microcoulomb charge {separation} cm apart">
		<defs>
			<marker id="{uid}-e" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto">
				<path d="M0 0 L10 5 L0 10 z" fill="var(--text)" />
			</marker>
			<marker id="{uid}-f" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
				<path d="M0 0 L10 5 L0 10 z" fill="var(--warn)" />
			</marker>
		</defs>
		{#each cells as c (c.x * 1000 + c.y)}
			<rect x={c.x} y={c.y} width={CELL} height={CELL} fill={c.pos ? 'var(--bad)' : 'var(--c1)'} fill-opacity={c.op} />
		{/each}
		{#each arrows as a, i (i)}
			<line x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke="var(--text)" stroke-opacity={a.op} stroke-width="1.5" marker-end="url(#{uid}-e)" />
		{/each}

		{#if push !== 0}
			<line x1={x1} y1={H / 2} x2={x1 - push * 46} y2={H / 2} stroke="var(--warn)" stroke-width="3" marker-end="url(#{uid}-f)" />
			<line x1={x2} y1={H / 2} x2={x2 + push * 46} y2={H / 2} stroke="var(--warn)" stroke-width="3" marker-end="url(#{uid}-f)" />
		{/if}
		{#each [[x1, q1], [x2, q2]] as [cx, q], i (i)}
			<circle {cx} cy={H / 2} r="13" fill={chargeColor(q)} stroke="var(--text)" stroke-width="1.5" />
			<text class="svg-label" x={cx} y={H / 2 + 5} text-anchor="middle" fill="var(--bg)">{sign(q)}</text>
			<text class="svg-label" x={cx} y={H / 2 - 22} text-anchor="middle">q{i + 1} = {formatNumber(q)} μC</text>
		{/each}
		<line x1="20" y1={H - 16} x2="170" y2={H - 16} stroke="var(--text)" stroke-width="2" />
		<text class="svg-muted" x="95" y={H - 22} text-anchor="middle">10 cm</text>
		<text class="svg-muted" x={W - 10} y={H - 12} text-anchor="end">shading = potential; band edges are equipotentials</text>
	</svg>

	<div class="viz-controls">
		<Slider label="q1" min={-10} max={10} step={0.5} bind:value={q1} unit="μC" />
		<Slider label="q2" min={-10} max={10} step={0.5} bind:value={q2} unit="μC" />
		<Slider label="separation" min={2} max={30} step={0.5} bind:value={separation} unit="cm" />
	</div>

	<div class="viz-readout">
		<span class="chip"><b>F = k q₁q₂ / r²</b> {formatNumber(Math.abs(force))} N</span>
		<span class="chip" style="color: var(--warn)"><b>they</b> {kind}</span>
		<span class="chip"><b>r</b> {formatNumber(separation)} cm</span>
		<span class="chip"><b>k</b> 8.988×10⁹ N·m²/C²</span>
	</div>
</div>
