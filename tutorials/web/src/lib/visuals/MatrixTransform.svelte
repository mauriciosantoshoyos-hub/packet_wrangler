<!-- A 2×2 matrix acting on the plane: the bent grid, the image of the unit square (its area is the determinant), the basis vectors, and real eigenvector directions. -->
<script>
	import { formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { linear } from './scale.js';
	import { apply2, det2, eigen2 } from './mathviz.js';

	/** @type {{ matrix?: [[number, number], [number, number]], showEigen?: boolean }} */
	let { matrix = [[1, 0], [0, 1]], showEigen = false } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 360;
	const SPAN = 4;
	const sx = linear([-SPAN, SPAN], [250, 590]);
	const sy = linear([-SPAN, SPAN], [350, 10]);

	// Lesson props are fixed, so the sliders start from them once.
	// svelte-ignore state_referenced_locally
	let a = $state(matrix[0][0]);
	// svelte-ignore state_referenced_locally
	let b = $state(matrix[0][1]);
	// svelte-ignore state_referenced_locally
	let c = $state(matrix[1][0]);
	// svelte-ignore state_referenced_locally
	let d = $state(matrix[1][1]);

	/** @type {Record<string, [number, number, number, number]>} */
	const PRESETS = {
		'identity': [1, 0, 0, 1],
		'rotate 90°': [0, -1, 1, 0],
		'rotate 30°': [0.9, -0.5, 0.5, 0.9],
		'shear': [1, 1, 0, 1],
		'stretch x by 2': [2, 0, 0, 1],
		'reflect in y-axis': [-1, 0, 0, 1],
		'squash to a line': [1, 2, 0.5, 1],
		'symmetric': [2, 1, 1, 2]
	};
	/** Apply the preset chosen in the menu, then show the menu's prompt again. @param {Event} e */
	function applyPreset(e) {
		const menu = /** @type {HTMLSelectElement} */ (e.currentTarget);
		const p = PRESETS[menu.value];
		if (p) [a, b, c, d] = p;
		menu.value = '';
	}
	function reset() {
		[[a, b], [c, d]] = matrix;
	}

	let m = $derived(/** @type {[[number, number], [number, number]]} */ ([[a, b], [c, d]]));
	let det = $derived(det2(m));
	let eig = $derived(eigen2(m));

	/** @param {number} x @param {number} y */
	const P = (x, y) => {
		const [u, v] = apply2(m, [x, y]);
		return `${sx(u).toFixed(1)} ${sy(v).toFixed(1)}`;
	};
	const R = 12;
	let gridLines = $derived(
		Array.from({ length: 2 * R + 1 }, (_, i) => i - R).flatMap((k) => [`M${P(k, -R)}L${P(k, R)}`, `M${P(-R, k)}L${P(R, k)}`]).join('')
	);
	let square = $derived(`M${P(0, 0)}L${P(1, 0)}L${P(1, 1)}L${P(0, 1)}Z`);

	/**
	 * An arrow from the origin to (x, y) in world units.
	 * @param {number} x @param {number} y
	 */
	function arrow(x, y) {
		const x0 = sx(0);
		const y0 = sy(0);
		const x1 = sx(x);
		const y1 = sy(y);
		const len = Math.hypot(x1 - x0, y1 - y0);
		if (len < 1) return { line: '', head: '' };
		const ux = (x1 - x0) / len;
		const uy = (y1 - y0) / len;
		const bx = x1 - 11 * ux;
		const by = y1 - 11 * uy;
		return {
			line: `M${x0} ${y0}L${bx.toFixed(1)} ${by.toFixed(1)}`,
			head: `M${x1.toFixed(1)} ${y1.toFixed(1)}L${(bx - 5 * uy).toFixed(1)} ${(by + 5 * ux).toFixed(1)}L${(bx + 5 * uy).toFixed(1)} ${(by - 5 * ux).toFixed(1)}Z`
		};
	}
	let iHat = $derived(arrow(a, c));
	let jHat = $derived(arrow(b, d));

	let eigLines = $derived(
		eig.map(({ value, vector: [vx, vy] }) => {
			// Put the label where the line meets the edge of the view.
			const t = (SPAN * 0.7) / Math.max(Math.abs(vx), Math.abs(vy));
			return { d: `M${sx(-20 * vx)} ${sy(-20 * vy)}L${sx(20 * vx)} ${sy(20 * vy)}`, lx: sx(t * vx), ly: sy(t * vy), value };
		})
	);

	/** @param {number} v */
	const fmt = (v) => formatNumber(Math.abs(v) < 1e-12 ? 0 : v, 3);
	let flat = $derived(Math.abs(det) < 1e-9);
	let squareColor = $derived(det < 0 ? 'var(--bad)' : 'var(--c4)');
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="The matrix [[{fmt(a)}, {fmt(b)}], [{fmt(c)}, {fmt(d)}]] acting on the plane; determinant {fmt(det)}">
		<defs>
			<clipPath id="{uid}-clip"><rect x={sx(-SPAN)} y={sy(SPAN)} width={sx(SPAN) - sx(-SPAN)} height={sy(-SPAN) - sy(SPAN)} /></clipPath>
		</defs>

		<!-- the matrix itself, columns coloured like the vectors they send î and ĵ to -->
		<g font-size="22" font-weight="600">
			<path d="M40 70h-10v100h10M200 70h10v100h-10" fill="none" stroke="var(--text)" stroke-width="2" />
			<text class="svg-label" x="80" y="110" text-anchor="middle" fill="var(--c1)">{fmt(a)}</text>
			<text class="svg-label" x="80" y="152" text-anchor="middle" fill="var(--c1)">{fmt(c)}</text>
			<text class="svg-label" x="160" y="110" text-anchor="middle" fill="var(--c2)">{fmt(b)}</text>
			<text class="svg-label" x="160" y="152" text-anchor="middle" fill="var(--c2)">{fmt(d)}</text>
		</g>
		<text class="svg-muted" font-size="12" x="80" y="192" text-anchor="middle" fill="var(--c1)">î goes here</text>
		<text class="svg-muted" font-size="12" x="160" y="192" text-anchor="middle" fill="var(--c2)">ĵ goes here</text>
		<text class="svg-label" font-size="15" x="120" y="236" text-anchor="middle" fill="var(--text)">det = {fmt(det)}</text>
		<text class="svg-muted" font-size="12" x="120" y="256" text-anchor="middle" fill="var(--muted)">
			{flat ? 'the plane is squashed flat' : det < 0 ? `area × ${fmt(Math.abs(det))}, flipped over` : `area × ${fmt(det)}`}
		</text>

		<rect x={sx(-SPAN)} y={sy(SPAN)} width={sx(SPAN) - sx(-SPAN)} height={sy(-SPAN) - sy(SPAN)} fill="none" stroke="var(--grid)" />
		<g clip-path="url(#{uid}-clip)">
			{#each Array.from({ length: 2 * SPAN + 1 }, (_, i) => i - SPAN) as k (k)}
				<line x1={sx(k)} x2={sx(k)} y1={sy(-SPAN)} y2={sy(SPAN)} stroke="var(--grid)" />
				<line x1={sx(-SPAN)} x2={sx(SPAN)} y1={sy(k)} y2={sy(k)} stroke="var(--grid)" />
			{/each}
			<line x1={sx(0)} x2={sx(0)} y1={sy(-SPAN)} y2={sy(SPAN)} stroke="var(--axis)" />
			<line x1={sx(-SPAN)} x2={sx(SPAN)} y1={sy(0)} y2={sy(0)} stroke="var(--axis)" />

			<path d={gridLines} fill="none" stroke="var(--accent)" stroke-width="1" opacity="0.4" />
			<path d={square} fill={squareColor} fill-opacity="0.3" stroke={squareColor} stroke-width="1.5" />

			{#if showEigen}
				{#each eigLines as e, i (i)}
					<path d={e.d} stroke="var(--c5)" stroke-width="2" stroke-dasharray="8 5" />
					<text class="svg-label" font-size="12" x={e.lx} y={e.ly - 6} text-anchor="middle" fill="var(--c5)">λ = {fmt(e.value)}</text>
				{/each}
			{/if}

			<!-- the original unit vectors, faint -->
			<line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(0)} stroke="var(--c1)" stroke-width="2" stroke-dasharray="3 3" opacity="0.5" />
			<line x1={sx(0)} y1={sy(0)} x2={sx(0)} y2={sy(1)} stroke="var(--c2)" stroke-width="2" stroke-dasharray="3 3" opacity="0.5" />
			<path d={iHat.line} stroke="var(--c1)" stroke-width="3" />
			<path d={iHat.head} fill="var(--c1)" />
			<path d={jHat.line} stroke="var(--c2)" stroke-width="3" />
			<path d={jHat.head} fill="var(--c2)" />
		</g>
	</svg>

	<div class="viz-controls">
		<Slider label="a" min={-3} max={3} step={0.1} bind:value={a} digits={2} />
		<Slider label="b" min={-3} max={3} step={0.1} bind:value={b} digits={2} />
		<Slider label="c" min={-3} max={3} step={0.1} bind:value={c} digits={2} />
		<Slider label="d" min={-3} max={3} step={0.1} bind:value={d} digits={2} />
		<select class="viz-select" value="" onchange={applyPreset} aria-label="Try a preset matrix">
			<option value="">Try a preset…</option>
			{#each Object.keys(PRESETS) as name (name)}
				<option value={name}>{name}</option>
			{/each}
		</select>
		<button class="viz-btn" type="button" onclick={reset}>↺ Reset</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>det</b> {fmt(det)}</span>
		<span class="chip"><b style:color="var(--c1)">î →</b> ({fmt(a)}, {fmt(c)})</span>
		<span class="chip"><b style:color="var(--c2)">ĵ →</b> ({fmt(b)}, {fmt(d)})</span>
		{#if showEigen}
			<span class="chip">
				<b>eigenvalues</b>
				{eig.length ? [...new Set(eig.map((e) => fmt(e.value)))].join(', ') : 'none real (it rotates every direction)'}
			</span>
		{/if}
	</div>
</div>
