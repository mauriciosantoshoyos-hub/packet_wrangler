<!-- A perceptron splitting two classes of 2-D points: weight and bias sliders move the decision line; Train applies the learning rule. -->
<script>
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { linear } from './scale.js';
	import { makePoints, predict, accuracy, trainStep, lineInBox, halfPlane } from './csviz.js';

	/** @type {{ separable?: boolean }} */
	let { separable = true } = $props();

	const START = { w1: 1, w2: 0.2, b: 0 };
	let sep = $derived(separable !== false);
	let seed = $state(3);
	let points = $derived(makePoints(sep, seed, 40));
	let w1 = $state(START.w1);
	let w2 = $state(START.w2);
	let b = $state(START.b);
	let eta = $state(0.2);
	let cursor = $state(0);
	let last = $state(-1);
	let updates = $state(0);
	let message = $state('Press Train step to fix one misclassified point.');
	let auto = $state(false);

	let w = $derived({ w1, w2, b });
	let acc = $derived(accuracy(w, points));
	let wrong = $derived(points.filter((p) => predict(w, p) !== p.label).length);

	const box = { xmin: -1, xmax: 1, ymin: -1, ymax: 1 };
	const L = 130;
	const R = 470;
	const sx = linear([-1, 1], [L, R]);
	const sy = linear([-1, 1], [350, 10]);
	/** @param {[number, number][]} poly */
	const svgPoly = (poly) => poly.map(([x, y]) => `${sx(x)},${sy(y)}`).join(' ');
	let side1 = $derived(svgPoly(halfPlane(w, box)));
	let side0 = $derived(svgPoly(halfPlane({ w1: -w1, w2: -w2, b: -b }, box)));
	let line = $derived(lineInBox(w, box));

	let raf = 0;
	/** Where a running animation is heading, so a quick second Train starts from there. */
	/** @type {{ w1: number, w2: number, b: number } | null} */
	let goal = null;
	const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	/** @param {{ w1: number, w2: number, b: number }} to */
	function moveTo(to) {
		cancelAnimationFrame(raf);
		goal = to;
		if (reduced() || typeof requestAnimationFrame !== 'function') {
			[w1, w2, b] = [to.w1, to.w2, to.b];
			goal = null;
			return;
		}
		const from = { w1, w2, b };
		const t0 = performance.now();
		/** @param {number} t */
		const tick = (t) => {
			const u = Math.min(1, (t - t0) / 350);
			const e = 1 - (1 - u) ** 3;
			w1 = from.w1 + (to.w1 - from.w1) * e;
			w2 = from.w2 + (to.w2 - from.w2) * e;
			b = from.b + (to.b - from.b) * e;
			if (u < 1) raf = requestAnimationFrame(tick);
			else goal = null;
		};
		raf = requestAnimationFrame(tick);
	}
	$effect(() => () => cancelAnimationFrame(raf));

	const fmt = (/** @type {number} */ v) => formatNumber(v, 3);
	/** @param {number} v */
	const signed = (v) => `${v < 0 ? '−' : '+'} ${fmt(Math.abs(v))}`;
	let lineText = $derived(`${fmt(w1)}x ${signed(w2)}y ${signed(b)} = 0`);

	function train() {
		const r = trainStep(goal ?? w, points, eta, cursor);
		if (r.index < 0) {
			message = 'Every point is on the right side: training has converged.';
			last = -1;
			auto = false;
			return;
		}
		const p = points[r.index];
		const sign = p.label === 1 ? '+' : '−';
		message = `Point ${r.index + 1} is class ${p.label} but was predicted ${1 - p.label}: w ← w ${sign} η·(x, y), b ← b ${sign} η`;
		last = r.index;
		cursor = r.index + 1;
		updates += 1;
		moveTo(r.w);
	}

	$effect(() => {
		if (!auto) return;
		const id = setInterval(train, 600);
		return () => clearInterval(id);
	});

	function resetWeights() {
		cancelAnimationFrame(raf);
		goal = null;
		[w1, w2, b] = [START.w1, START.w2, START.b];
		cursor = 0;
		last = -1;
		updates = 0;
		auto = false;
		message = 'Weights reset.';
	}
</script>

<div class="viz-body">
	<div class="viz-controls">
		<Slider label="w₁" min={-3} max={3} step={0.01} bind:value={w1} digits={2} />
		<Slider label="w₂" min={-3} max={3} step={0.01} bind:value={w2} digits={2} />
		<Slider label="b" min={-3} max={3} step={0.01} bind:value={b} digits={2} />
	</div>
	<div class="viz-controls">
		<button class="viz-btn" onclick={train}>Train step</button>
		<button class="viz-btn" onclick={() => (auto = !auto)}>{auto ? 'Stop' : 'Auto-train'}</button>
		<button class="viz-btn" onclick={resetWeights}>Reset weights</button>
		<button class="viz-btn" onclick={() => ((seed += 1), (cursor = 0), (last = -1))}>New points</button>
		<select class="viz-select" bind:value={sep} aria-label="Data">
			<option value={true}>Separable data</option>
			<option value={false}>Overlapping data</option>
		</select>
		<Slider label="η (learning rate)" min={0.02} max={1} step={0.02} bind:value={eta} digits={2} />
	</div>

	<svg class="viz-svg" viewBox="0 0 600 360" role="img" aria-label="Perceptron: accuracy {Math.round(acc * 100)} percent">
		{#if side0}<polygon points={side0} fill="color-mix(in srgb, var(--c2) 14%, transparent)" />{/if}
		{#if side1}<polygon points={side1} fill="color-mix(in srgb, var(--c1) 14%, transparent)" />{/if}
		<rect x={L} y="10" width={R - L} height="340" fill="none" stroke="var(--axis)" />
		<line x1={sx(0)} x2={sx(0)} y1="10" y2="350" stroke="var(--grid)" />
		<line x1={L} x2={R} y1={sy(0)} y2={sy(0)} stroke="var(--grid)" />
		{#if line}
			<line x1={sx(line[0][0])} y1={sy(line[0][1])} x2={sx(line[1][0])} y2={sy(line[1][1])} stroke="var(--text)" stroke-width="3" />
		{/if}
		{#each points as p, i (i)}
			{@const bad = predict(w, p) !== p.label}
			{#if p.label === 1}
				<circle cx={sx(p.x)} cy={sy(p.y)} r="6" fill="var(--c1)" />
			{:else}
				<rect x={sx(p.x) - 5.5} y={sy(p.y) - 5.5} width="11" height="11" fill="var(--c2)" />
			{/if}
			{#if bad}<circle cx={sx(p.x)} cy={sy(p.y)} r="10" fill="none" stroke="var(--bad)" stroke-width="2" />{/if}
			{#if i === last}<circle cx={sx(p.x)} cy={sy(p.y)} r="15" fill="none" stroke="var(--warn)" stroke-width="3" />{/if}
		{/each}

		<circle cx="22" cy="30" r="6" fill="var(--c1)" />
		<text class="svg-label" x="34" y="34" font-size="13">class 1</text>
		<rect x="16.5" y="49.5" width="11" height="11" fill="var(--c2)" />
		<text class="svg-label" x="34" y="59" font-size="13">class 0</text>
		<circle cx="22" cy="80" r="8" fill="none" stroke="var(--bad)" stroke-width="2" />
		<text class="svg-label" x="34" y="84" font-size="13">wrong side</text>
		<circle cx="22" cy="105" r="9" fill="none" stroke="var(--warn)" stroke-width="3" />
		<text class="svg-label" x="34" y="109" font-size="13">last update</text>

		<text class="svg-muted" x="484" y="30" font-size="12">predict 1 when</text>
		<text class="svg-label" x="484" y="50" font-size="13">w₁x + w₂y + b ≥ 0</text>
		<text class="svg-muted" x="484" y="80" font-size="12">line: w₁x + w₂y + b = 0</text>
		<text class="svg-muted" x="484" y="320" font-size="12">x, y from −1 to 1</text>
	</svg>

	<div class="viz-readout">
		<span class="chip"><b>Accuracy</b> {Math.round(acc * 100)}%</span>
		<span class="chip"><b>Wrong</b> {wrong} of {points.length}</span>
		<span class="chip"><b>Updates</b> {updates}</span>
		<span class="chip"><b>Line</b> {lineText}</span>
	</div>
	<div class="viz-readout"><span class="chip">{message}</span></div>
</div>
