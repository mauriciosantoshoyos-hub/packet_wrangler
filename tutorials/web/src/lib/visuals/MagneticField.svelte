<!-- The magnetic field of a straight wire (end on, with B = μ₀I/(2πr) at a probe), a current loop or a solenoid (cross-section field lines), with the right-hand rule. -->
<script>
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { MU0, wireField, loopCentreField, solenoidField, loopsField, traceFieldLine, marksAlong } from './waveviz.js';

	/** @typedef {'wire' | 'loop' | 'solenoid'} Kind */
	/** @type {{ kind?: Kind, current?: number }} */
	let { kind = 'wire', current = 5 } = $props();

	const W = 600;
	const H = 360;
	const PX = 10; // px per cm
	const OX = W / 2;
	const OY = H / 2;
	const LOOP_A = 6; // cm
	const SOL = { turns: 10, half: 12, a: 4.5 }; // cm
	const BOX = /** @type {[number, number, number, number]} */ ([-31, -19, 31, 19]);

	let out = $state(true); // current out of the screen (top conductor) when true
	let probe = $state(8);

	/** @param {number} x cm */
	const sx = (x) => OX + x * PX;
	/** @param {number} y cm, up */
	const sy = (y) => OY - y * PX;
	let dir = $derived(out ? 1 : -1);
	let strength = $derived(Math.min(1, Math.abs(current) / 20));
	let lineWidth = $derived(0.8 + 1.8 * strength);

	// ── wire ──
	let rings = $derived(Array.from({ length: 9 }, (_, n) => 1.6 * Math.pow(1.5, n)).filter((r) => r < 36));
	let bProbe = $derived(wireField(current, probe / 100));
	let probeLen = $derived(10 + 60 * Math.sqrt(Math.min(1, bProbe / wireField(20, 0.02))));

	/**
	 * A small arrowhead at (x, y) px pointing along (ux, uy) in screen directions.
	 * @param {number} x @param {number} y @param {number} ux @param {number} uy
	 */
	function head(x, y, ux, uy, s = 6) {
		const px = -uy;
		const py = ux;
		return `M ${x + ux * s} ${y + uy * s} L ${x - ux * s + px * s * 0.7} ${y - uy * s + py * s * 0.7} L ${x - ux * s - px * s * 0.7} ${y - uy * s - py * s * 0.7} Z`;
	}

	// ── loop and solenoid: field lines traced once per shape (current only scales B and flips the arrows) ──
	let geometry = $derived.by(() => {
		if (kind === 'wire') return { loops: [], conductors: [], seeds: [] };
		const loops =
			kind === 'loop'
				? [{ x0: 0, a: LOOP_A }]
				: Array.from({ length: SOL.turns }, (_, i) => ({ x0: -SOL.half + (2 * SOL.half * i) / (SOL.turns - 1), a: SOL.a }));
		const a = loops[0].a;
		const fracs = kind === 'loop' ? [0, 0.22, 0.45, 0.66, 0.84] : [0, 0.22, 0.44, 0.65];
		const seeds = fracs.flatMap((f) => (f === 0 ? [[0, 0]] : [[0, f * a], [0, -f * a]]));
		const conductors = loops.flatMap((l) => [[l.x0, l.a], [l.x0, -l.a]]);
		return { loops, conductors, seeds };
	});

	let fieldLines = $derived.by(() => {
		const { loops, conductors, seeds } = geometry;
		if (!loops.length) return [];
		const m = loops.map((l) => ({ x0: l.x0 / 100, a: l.a / 100 }));
		const field = (/** @type {number} */ x, /** @type {number} */ y) => loopsField(m, 1, x / 100, y / 100, 32);
		const opts = { step: 0.3, maxSteps: 1400, box: BOX, stops: /** @type {[number, number][]} */ (conductors), stopRadius: 0.55 };
		return seeds.map((seed) => {
			const fwd = traceFieldLine(field, /** @type {[number, number]} */ (seed), opts);
			if (fwd.closed) return fwd.points;
			const back = traceFieldLine(field, /** @type {[number, number]} */ (seed), { ...opts, backward: true });
			return [...back.points.slice(1).reverse(), ...fwd.points];
		});
	});

	let paths = $derived(fieldLines.map((pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`).join(' ')));
	let arrows = $derived(fieldLines.flatMap((pts, i) => marksAlong(pts, 9, 2 + (i % 3) * 2)));

	let bLoop = $derived(loopCentreField(current, LOOP_A / 100));
	let nTurns = $derived(SOL.turns / ((2 * SOL.half) / 100));
	let bLong = $derived(solenoidField(nTurns, current));
	let bCentre = $derived.by(() => {
		if (kind !== 'solenoid') return 0;
		return loopsField(geometry.loops.map((l) => ({ x0: l.x0 / 100, a: l.a / 100 })), current, 0, 0, 64).bx;
	});

	/** @param {number} tesla */
	const micro = (tesla) => `${formatNumber(tesla * 1e6)} μT`;
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Magnetic field of a {kind} carrying {formatNumber(current)} amperes">
		{#snippet conductor(/** @type {number} */ x, /** @type {number} */ y, /** @type {boolean} */ outward)}
			<circle cx={x} cy={y} r="8" fill="var(--panel)" stroke="var(--c2)" stroke-width="2" />
			{#if outward}
				<circle cx={x} cy={y} r="2.5" fill="var(--c2)" />
			{:else}
				<path d="M {x - 4.5} {y - 4.5} L {x + 4.5} {y + 4.5} M {x + 4.5} {y - 4.5} L {x - 4.5} {y + 4.5}" stroke="var(--c2)" stroke-width="2" />
			{/if}
		{/snippet}

		{#if kind === 'wire'}
			{#each rings as r, n (r)}
				{@const op = Math.min(1, 2.2 / Math.sqrt(r)) * (0.35 + 0.65 * strength)}
				<circle cx={OX} cy={OY} r={r * PX} fill="none" stroke="var(--c1)" stroke-width={lineWidth} stroke-opacity={op} />
				{#each [45, 135, 225, 315] as a (a)}
					{@const phi = ((a + n * 22) * Math.PI) / 180}
					<path d={head(OX + r * PX * Math.cos(phi), OY - r * PX * Math.sin(phi), -Math.sin(phi) * dir, -Math.cos(phi) * dir)} fill="var(--c1)" fill-opacity={op} />
				{/each}
			{/each}
			{@render conductor(OX, OY, out)}
			<text class="svg-muted" x={OX} y="18" text-anchor="middle">wire seen end on: current {out ? 'out of' : 'into'} the screen</text>

			<!-- the probe -->
			<circle cx={sx(probe)} cy={OY} r="4" fill="var(--warn)" />
			<line x1={sx(probe)} y1={OY} x2={sx(probe)} y2={OY - dir * probeLen} stroke="var(--warn)" stroke-width="3" />
			<path d={head(sx(probe), OY - dir * probeLen, 0, -dir, 7)} fill="var(--warn)" />
			<text class="svg-label" x={sx(probe) + 10} y={OY - dir * probeLen / 2 + 4} style="fill: var(--warn)">B = {micro(bProbe)}</text>
			<line x1={OX} y1={OY + 40} x2={sx(probe)} y2={OY + 40} stroke="var(--muted)" />
			<text class="svg-muted" x={(OX + sx(probe)) / 2} y={OY + 54} text-anchor="middle">r = {formatNumber(probe)} cm</text>

			<!-- side view of the same wire -->
			<rect x="10" y="10" width="128" height="132" rx="8" fill="var(--panel)" stroke="var(--grid)" />
			<text class="svg-muted" x="74" y="26" text-anchor="middle">side view</text>
			<line x1="74" y1="128" x2="74" y2="40" stroke="var(--c2)" stroke-width="3" />
			<path d={head(74, dir > 0 ? 42 : 126, 0, -dir, 7)} fill="var(--c2)" />
			<text class="svg-muted" x="80" y="136">I</text>
			{@render conductor(36, 84, out)}
			{@render conductor(112, 84, !out)}
			<text class="svg-muted" x="36" y="108" text-anchor="middle">B</text>
			<text class="svg-muted" x="112" y="108" text-anchor="middle">B</text>
		{:else}
			{#if kind === 'solenoid'}
				<rect x={sx(-SOL.half)} y={sy(SOL.a)} width={2 * SOL.half * PX} height={2 * SOL.a * PX} fill="var(--c1)" fill-opacity="0.06" stroke="var(--grid)" stroke-dasharray="4 4" />
			{/if}
			{#each paths as d, i (i)}
				<path {d} fill="none" stroke="var(--c1)" stroke-width={lineWidth} stroke-opacity={0.35 + 0.6 * strength} />
			{/each}
			{#each arrows as m, i (i)}
				<path d={head(sx(m.x), sy(m.y), m.ux * dir, -m.uy * dir, 5)} fill="var(--c1)" />
			{/each}
			{#each geometry.conductors as [x, y], i (i)}
				{@render conductor(sx(x), sy(y), y > 0 ? out : !out)}
			{/each}
			<text class="svg-muted" x="10" y="18">cross-section: ⊙ current out of the screen, ⊗ into it</text>
			{#if kind === 'solenoid'}
				<text class="svg-muted" x={OX} y={sy(SOL.a) - 16} text-anchor="middle">inside: lines parallel and evenly spaced, so B is uniform</text>
			{/if}
		{/if}
		<text class="svg-muted" x="10" y={H - 8}>Right-hand rule: thumb along the current, fingers curl the way B circles.</text>
	</svg>

	<div class="viz-controls">
		<select class="viz-select" bind:value={kind} aria-label="Conductor">
			<option value="wire">Straight wire</option>
			<option value="loop">Current loop</option>
			<option value="solenoid">Solenoid</option>
		</select>
		<Slider label="current I" min={0.5} max={20} step={0.5} bind:value={current} unit="A" />
		{#if kind === 'wire'}
			<Slider label="probe distance r" min={1} max={28} step={0.5} bind:value={probe} unit="cm" />
		{/if}
		<button class="viz-btn" onclick={() => (out = !out)}>Reverse current</button>
	</div>

	<div class="viz-readout">
		{#if kind === 'wire'}
			<span class="chip" style="color: var(--warn)"><b>B = μ₀I/(2πr)</b> {micro(bProbe)}</span>
			<span class="chip"><b>double r</b> → half B</span>
		{:else if kind === 'loop'}
			<span class="chip"><b>loop radius a</b> {LOOP_A} cm</span>
			<span class="chip"><b>B at centre = μ₀I/(2a)</b> {micro(bLoop)}</span>
		{:else}
			<span class="chip"><b>n</b> {formatNumber(nTurns)} turns/m ({SOL.turns} turns in {2 * SOL.half} cm)</span>
			<span class="chip"><b>long solenoid B = μ₀nI</b> {micro(bLong)}</span>
			<span class="chip"><b>this short coil, at centre</b> {micro(Math.abs(bCentre))}</span>
		{/if}
		<span class="chip"><b>μ₀</b> 4π×10⁻⁷ = {formatNumber(MU0, 4)} T·m/A</span>
		<span class="chip"><b>Earth's field</b> ≈ 50 μT</span>
	</div>
</div>
