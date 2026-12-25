<!-- Hands-on geometry: a draggable triangle with live angles, sides and area; a right triangle with the squares on its sides; or a circle showing C = 2πr, A = πr² and C/d = π. -->
<script>
	import { formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { clamp } from './scale.js';
	import { triangleInfo, pythagorasFigure, bounds, circleInfo, angleArc } from './statviz.js';
	import { toViewBox } from './mathviz.js';

	/** @typedef {'triangle' | 'pythagoras' | 'circle'} Mode */
	/** @typedef {readonly [number, number]} Pt */
	/** @type {{ mode?: Mode }} */
	let { mode = 'triangle' } = $props();

	const W = 600;
	const H = 360;
	const UNIT = 40; // drawing units per length unit in the triangle view
	const PAD = 18;

	// Lesson props are fixed, so the picker starts from them once.
	// svelte-ignore state_referenced_locally
	let md = $state(/** @type {Mode} */ (['triangle', 'pythagoras', 'circle'].includes(mode) ? mode : 'triangle'));

	/** @param {number} v */
	const fmt = (v) => formatNumber(v, 3);
	/** @param {Pt[]} pts */
	const poly = (pts) => pts.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ');

	// ------------------------------------------------------------ triangle

	const START = /** @type {Pt[]} */ ([
		[120, 300],
		[480, 300],
		[320, 80]
	]);
	let verts = $state(/** @type {Pt[]} */ ([...START]));
	let dragging = $state(-1);
	const NAMES = ['A', 'B', 'C'];
	const ANGLE_COLORS = ['var(--c2)', 'var(--c3)', 'var(--c4)'];

	let tri = $derived(triangleInfo(verts[0], verts[1], verts[2]));
	let angles = $derived([tri.angleA, tri.angleB, tri.angleC]);
	let arcs = $derived(verts.map((v, i) => angleArc(v, verts[(i + 1) % 3], verts[(i + 2) % 3], 26)));
	let centroid = $derived(/** @type {Pt} */ ([(verts[0][0] + verts[1][0] + verts[2][0]) / 3, (verts[0][1] + verts[1][1] + verts[2][1]) / 3]));
	/** Side labels: side a is opposite A, so it joins B and C. */
	let sideLabels = $derived(
		[
			{ name: 'a', len: tri.a, p: verts[1], q: verts[2] },
			{ name: 'b', len: tri.b, p: verts[2], q: verts[0] },
			{ name: 'c', len: tri.c, p: verts[0], q: verts[1] }
		].map((s) => {
			const mx = (s.p[0] + s.q[0]) / 2;
			const my = (s.p[1] + s.q[1]) / 2;
			const ox = mx - centroid[0];
			const oy = my - centroid[1];
			const ol = Math.hypot(ox, oy) || 1;
			return { text: `${s.name} = ${fmt(s.len / UNIT)}`, x: mx + (16 * ox) / ol, y: my + (16 * oy) / ol + 4 };
		})
	);

	/** The three angles laid side by side on a half disc: together they make a straight line. */
	const FAN = { cx: 70, cy: 64, r: 44 };
	let fan = $derived.by(() => {
		const total = angles.reduce((s, a) => s + (Number.isFinite(a) ? a : 0), 0) || 180;
		/** @param {number} deg */
		const at = (deg) => {
			const t = (Math.PI * deg) / total;
			return [FAN.cx - FAN.r * Math.cos(t), FAN.cy - FAN.r * Math.sin(t)];
		};
		let from = 0;
		return angles.map((a, i) => {
			const to = from + (Number.isFinite(a) ? a : 0);
			const p0 = at(from);
			const p1 = at(to);
			from = to;
			return `M${FAN.cx} ${FAN.cy}L${p0[0].toFixed(1)} ${p0[1].toFixed(1)}A${FAN.r} ${FAN.r} 0 0 1 ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}Z`;
		});
	});

	/** @type {SVGSVGElement | undefined} */
	let svg = $state();
	/** @param {number} i @param {Pt} p */
	const moveTo = (i, p) => {
		verts = verts.map((v, j) => (j === i ? /** @type {Pt} */ ([clamp(p[0], PAD, W - PAD), clamp(p[1], PAD, H - PAD)]) : v));
	};
	/** @param {number} i @param {PointerEvent} e */
	function down(i, e) {
		dragging = i;
		/** @type {Element} */ (e.currentTarget).setPointerCapture(e.pointerId);
	}
	/** @param {number} i @param {PointerEvent} e */
	function move(i, e) {
		if (dragging !== i || !svg) return;
		moveTo(i, toViewBox(e.clientX, e.clientY, svg.getBoundingClientRect(), W, H));
	}
	/** @param {number} i @param {KeyboardEvent} e */
	function key(i, e) {
		const s = e.shiftKey ? UNIT / 2 : UNIT / 10;
		const [x, y] = verts[i];
		if (e.key === 'ArrowLeft') moveTo(i, [x - s, y]);
		else if (e.key === 'ArrowRight') moveTo(i, [x + s, y]);
		else if (e.key === 'ArrowUp') moveTo(i, [x, y - s]);
		else if (e.key === 'ArrowDown') moveTo(i, [x, y + s]);
		else return;
		e.preventDefault();
	}

	// ------------------------------------------------------------ Pythagoras

	let legA = $state(3);
	let legB = $state(4);
	let pyth = $derived(pythagorasFigure(legA, legB));
	/** Fit the whole figure (y up in its own units) into the drawing. */
	let fit = $derived.by(() => {
		const all = [...pyth.squareA, ...pyth.squareB, ...pyth.squareC];
		const b = bounds(all);
		const k = Math.min((W - 2 * PAD) / (b.x1 - b.x0), (H - 2 * PAD) / (b.y1 - b.y0));
		const ox = (W - (b.x1 - b.x0) * k) / 2;
		const oy = (H - (b.y1 - b.y0) * k) / 2;
		return { k, map: (/** @type {Pt} */ p) => /** @type {Pt} */ ([ox + (p[0] - b.x0) * k, oy + (b.y1 - p[1]) * k]) };
	});
	let squares = $derived(
		[
			{ pts: pyth.squareA, side: legA, color: 'var(--c1)', label: `a² = ${fmt(legA * legA)}` },
			{ pts: pyth.squareB, side: legB, color: 'var(--c2)', label: `b² = ${fmt(legB * legB)}` },
			{ pts: pyth.squareC, side: pyth.c, color: 'var(--c3)', label: `c² = ${fmt(pyth.c * pyth.c)}` }
		].map((s) => {
			const px = s.pts.map(fit.map);
			// Unit grid lines inside the square, so its area can be counted.
			const lines = Array.from({ length: Math.max(0, Math.ceil(s.side) - 1) }, (_, t) => (t + 1) / s.side).flatMap((f) => {
				/** @param {Pt} p @param {Pt} q */
				const lerp = (p, q) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
				const a = lerp(px[0], px[3]);
				const b = lerp(px[1], px[2]);
				const c = lerp(px[0], px[1]);
				const d = lerp(px[3], px[2]);
				return [`M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`, `M${c[0].toFixed(1)} ${c[1].toFixed(1)}L${d[0].toFixed(1)} ${d[1].toFixed(1)}`];
			});
			const cx = px.reduce((t, p) => t + p[0], 0) / 4;
			const cy = px.reduce((t, p) => t + p[1], 0) / 4;
			return { ...s, poly: poly(px), grid: lines.join(''), cx, cy };
		})
	);
	let corner = $derived.by(() => {
		const s = 0.4 * Math.min(1, legA, legB);
		const p = [[s, 0], [s, s], [0, s]].map((q) => fit.map(/** @type {Pt} */ (q)));
		return `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}L${p[1][0].toFixed(1)} ${p[1][1].toFixed(1)}L${p[2][0].toFixed(1)} ${p[2][1].toFixed(1)}`;
	});

	// ------------------------------------------------------------ circle

	const CU = 17; // drawing units per length unit in the circle view
	let radius = $state(2);
	let circ = $derived(circleInfo(radius));
	const CX = W / 2;
	const CY = 118;
	let rolled = $derived.by(() => {
		const len = circ.C * CU;
		const x0 = (W - len) / 2;
		const marks = Array.from({ length: 4 }, (_, i) => ({ x: x0 + i * circ.d * CU, label: i ? `${i}d` : '0' }));
		return { x0, x1: x0 + len, marks };
	});
</script>

<div class="viz-body">
	{#if md === 'triangle'}
		<svg bind:this={svg} class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Triangle with angles {fmt(tri.angleA)}°, {fmt(tri.angleB)}° and {fmt(tri.angleC)}°">
			{#each Array.from({ length: Math.floor(W / UNIT) + 1 }, (_, i) => i * UNIT) as gx (gx)}
				<line x1={gx} x2={gx} y1="0" y2={H} stroke="var(--grid)" stroke-opacity="0.6" />
			{/each}
			{#each Array.from({ length: Math.floor(H / UNIT) + 1 }, (_, i) => i * UNIT) as gy (gy)}
				<line x1="0" x2={W} y1={gy} y2={gy} stroke="var(--grid)" stroke-opacity="0.6" />
			{/each}

			<polygon points={poly(verts)} fill="var(--c1)" fill-opacity="0.12" stroke="var(--c1)" stroke-width="2.5" stroke-linejoin="round" />
			{#each arcs as a, i (i)}
				<path d={a.d} fill="none" stroke={ANGLE_COLORS[i]} stroke-width="3" />
				<text class="svg-label" font-size="12" x={a.label[0]} y={a.label[1] + 4} text-anchor="middle" fill={ANGLE_COLORS[i]}>{fmt(angles[i])}°</text>
			{/each}
			{#each sideLabels as s (s.text)}
				<text class="svg-muted" font-size="12" x={s.x} y={s.y} text-anchor="middle" fill="var(--muted)">{s.text}</text>
			{/each}

			<!-- angle sum: the three angles side by side fill a half turn -->
			<rect x={FAN.cx - FAN.r - 10} y={FAN.cy - FAN.r - 10} width={2 * FAN.r + 20} height={FAN.r + 34} rx="6" fill="var(--panel)" stroke="var(--grid)" />
			{#each fan as d, i (i)}
				<path {d} fill={ANGLE_COLORS[i]} fill-opacity="0.75" stroke="var(--bg)" />
			{/each}
			<line x1={FAN.cx - FAN.r} x2={FAN.cx + FAN.r} y1={FAN.cy} y2={FAN.cy} stroke="var(--text)" stroke-width="1.5" />
			<text class="svg-muted" font-size="11" x={FAN.cx} y={FAN.cy + 16} text-anchor="middle" fill="var(--muted)">A + B + C = 180°</text>

			{#each verts as v, i (i)}
				<circle
					cx={v[0]}
					cy={v[1]}
					r="10"
					fill="var(--accent)"
					stroke="var(--bg)"
					stroke-width="2"
					style="cursor: grab; touch-action: none"
					role="slider"
					tabindex="0"
					aria-label="Vertex {NAMES[i]} at ({fmt(v[0] / UNIT)}, {fmt((H - v[1]) / UNIT)}); arrow keys move it"
					aria-valuenow={Math.round(angles[i])}
					onpointerdown={(e) => down(i, e)}
					onpointermove={(e) => move(i, e)}
					onpointerup={() => (dragging = -1)}
					onpointercancel={() => (dragging = -1)}
					onkeydown={(e) => key(i, e)}
				/>
				<text class="svg-label" font-size="13" x={v[0] + (v[0] - centroid[0] > 0 ? 14 : -14)} y={v[1] + (v[1] - centroid[1] > 0 ? 22 : -14)} text-anchor="middle" fill="var(--text)" pointer-events="none">{NAMES[i]}</text>
			{/each}
		</svg>
	{:else if md === 'pythagoras'}
		<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Right triangle with legs {fmt(legA)} and {fmt(legB)}; squares of area {fmt(legA * legA)}, {fmt(legB * legB)} and {fmt(pyth.c * pyth.c)}">
			{#each squares as s (s.color)}
				<polygon points={s.poly} fill={s.color} fill-opacity="0.22" stroke={s.color} stroke-width="2" stroke-linejoin="round" />
				<path d={s.grid} stroke={s.color} stroke-opacity="0.45" stroke-width="1" />
				<text class="svg-label" font-size="14" x={s.cx} y={s.cy + 5} text-anchor="middle" fill="var(--text)">{s.label}</text>
			{/each}
			<polygon points={poly([pyth.A, pyth.B, pyth.C].map(fit.map))} fill="var(--panel-2)" stroke="var(--text)" stroke-width="2.5" stroke-linejoin="round" />
			<path d={corner} fill="none" stroke="var(--text)" stroke-width="1.5" />
		</svg>
	{:else}
		<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Circle of radius {fmt(radius)}: circumference {fmt(circ.C)}, area {fmt(circ.A)}">
			<circle cx={CX} cy={CY} r={radius * CU} fill="var(--c1)" fill-opacity="0.15" stroke="var(--c3)" stroke-width="3" />
			<line x1={CX - radius * CU} x2={CX + radius * CU} y1={CY} y2={CY} stroke="var(--c2)" stroke-width="2.5" />
			<line x1={CX} x2={CX + radius * CU * Math.cos(-0.9)} y1={CY} y2={CY + radius * CU * Math.sin(-0.9)} stroke="var(--c1)" stroke-width="2.5" />
			<circle cx={CX} cy={CY} r="3" fill="var(--text)" />
			<text class="svg-label" font-size="12" x={CX + radius * CU * 0.5 * Math.cos(-0.9) - 6} y={CY + radius * CU * 0.5 * Math.sin(-0.9) - 4} text-anchor="end" fill="var(--c1)">r</text>
			<text class="svg-label" font-size="12" x={CX} y={CY + radius * CU + 18} text-anchor="middle" fill="var(--c2)">diameter d = 2r</text>

			<!-- the circumference unrolled into a straight line, measured in diameters -->
			<text class="svg-muted" font-size="12" x={rolled.x0} y="236" fill="var(--muted)">circumference unrolled</text>
			<line x1={rolled.x0} x2={rolled.x1} y1="256" y2="256" stroke="var(--c3)" stroke-width="5" stroke-linecap="round" />
			<!-- the extra 0.14… of a diameter beyond 3 -->
			<line x1={rolled.marks[3].x} x2={rolled.x1} y1="256" y2="256" stroke="var(--warn)" stroke-width="5" />
			{#each rolled.marks as m (m.label)}
				<line x1={m.x} x2={m.x} y1="246" y2="266" stroke="var(--c2)" stroke-width="2" />
				{#if circ.d * CU >= 24}
					<text class="svg-muted" font-size="12" x={m.x} y="284" text-anchor="middle" fill="var(--c2)">{m.label}</text>
				{/if}
			{/each}
			<text class="svg-label" font-size="12" x={rolled.x1 + 8} y="260" text-anchor="start" fill="var(--c3)">C</text>
			<text class="svg-label" font-size="13" x={W / 2} y="320" text-anchor="middle" fill="var(--text)">C is always π ≈ 3.14 diameters long, whatever the size</text>
		</svg>
	{/if}

	<div class="viz-controls">
		<select class="viz-select" bind:value={md} aria-label="Shape">
			<option value="triangle">any triangle</option>
			<option value="pythagoras">right triangle (Pythagoras)</option>
			<option value="circle">circle</option>
		</select>
		{#if md === 'triangle'}
			<button class="viz-btn" type="button" onclick={() => (verts = [...START])}>↺ Reset</button>
		{:else if md === 'pythagoras'}
			<Slider label="leg a" min={1} max={6} step={0.5} bind:value={legA} />
			<Slider label="leg b" min={1} max={6} step={0.5} bind:value={legB} />
		{:else}
			<Slider label="radius r" min={0.5} max={5} step={0.1} bind:value={radius} />
		{/if}
	</div>

	<div class="viz-readout">
		{#if md === 'triangle'}
			{#each angles as a, i (i)}
				<span class="chip"><b style:color={ANGLE_COLORS[i]}>angle {NAMES[i]}</b> {fmt(a)}°</span>
			{/each}
			<span class="chip"><b>sum</b> {formatNumber(tri.sum, 4)}°</span>
			<span class="chip"><b>perimeter</b> {fmt(tri.perimeter / UNIT)}</span>
			<span class="chip"><b>area</b> {fmt(tri.area / (UNIT * UNIT))}</span>
		{:else if md === 'pythagoras'}
			<span class="chip"><b>a² + b²</b> {fmt(legA * legA)} + {fmt(legB * legB)} = {fmt(legA * legA + legB * legB)}</span>
			<span class="chip"><b>c²</b> {fmt(pyth.c * pyth.c)}</span>
			<span class="chip"><b>c = √(a² + b²)</b> {formatNumber(pyth.c, 4)}</span>
		{:else}
			<span class="chip"><b>r</b> {fmt(radius)}</span>
			<span class="chip"><b>d</b> {fmt(circ.d)}</span>
			<span class="chip"><b style:color="var(--c3)">C = 2πr</b> {formatNumber(circ.C, 4)}</span>
			<span class="chip"><b>A = πr²</b> {formatNumber(circ.A, 4)}</span>
			<span class="chip"><b>C / d</b> {formatNumber(circ.ratio, 6)} = π</span>
		{/if}
	</div>
	{#if md === 'triangle'}
		<p class="se-note">Drag a corner (or focus it and use the arrow keys). One grid square is 1 unit. Area by the shoelace formula ½|x_A(y_B − y_C) + x_B(y_C − y_A) + x_C(y_A − y_B)|.</p>
	{/if}
</div>

<style>
	.se-note {
		color: var(--muted);
		font-size: 0.85rem;
		margin: 0;
	}
</style>
