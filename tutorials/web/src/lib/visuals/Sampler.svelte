<!-- Random samples building a histogram live (coin flips, one die, or the mean of n dice), against the exact expected shape. -->
<script>
	import { formatNumber } from '#lib/expr.js';
	import Slider from './Slider.svelte';
	import { linear, ticks } from './scale.js';
	import { sampleBins, drawSample, tally, histStats, expectedStats, expectedProbs, uniformsPerSample } from './mathviz.js';

	/** @typedef {import('./mathviz.js').SampleMode} SampleMode */
	/** @type {{ mode?: SampleMode, n?: number }} */
	let { mode = 'die', n = 5 } = $props();

	const W = 600;
	const H = 300;
	const left = 52;
	const right = W - 14;
	const top = 14;
	const bottom = H - 30;
	const MAX_SAMPLES = 100000;

	// Lesson props are fixed, so the controls start from them once.
	// svelte-ignore state_referenced_locally
	let md = $state(/** @type {SampleMode} */ (mode));
	// svelte-ignore state_referenced_locally
	let dice = $state(Math.max(1, Math.min(30, Math.round(n))));

	/** Counts kept per mode and dice number, so switching back keeps a histogram. */
	let store = $state(/** @type {Record<string, number[]>} */ ({}));
	let last = $state(/** @type {{ key: string, faces: number[], value: number } | null} */ (null));
	let running = $state(false);

	let key = $derived(`${md}:${md === 'means' ? dice : 1}`);
	let bins = $derived(sampleBins(md, dice));
	let counts = $derived(store[key] ?? bins.map(() => 0));
	let stats = $derived(histStats(counts, bins.map((b) => b.value)));
	let expect = $derived(expectedStats(md, dice));
	let probs = $derived(expectedProbs(md, dice));

	/** Draw K samples with fresh randomness and add them to the histogram. */
	function draw(/** @type {number} */ k) {
		const per = uniformsPerSample(md, dice);
		const take = Math.min(k, MAX_SAMPLES - stats.n);
		if (take <= 0) return false;
		const samples = Array.from({ length: take }, () =>
			drawSample(md, dice, Array.from({ length: per }, () => Math.random()))
		);
		store = { ...store, [key]: tally(counts, samples.map((s) => s.bin)) };
		const s = samples[samples.length - 1];
		last = { key, faces: s.faces, value: s.value };
		return true;
	}
	function reset() {
		running = false;
		store = { ...store, [key]: bins.map(() => 0) };
		last = null;
	}

	$effect(() => {
		if (!running) return;
		let id = requestAnimationFrame(function frame() {
			if (!draw(3)) {
				running = false;
				return;
			}
			id = requestAnimationFrame(frame);
		});
		return () => cancelAnimationFrame(id);
	});

	let fractions = $derived(counts.map((c) => (stats.n ? c / stats.n : 0)));
	let yMax = $derived(Math.max(...fractions, ...probs) * 1.15 || 1);
	let bw = $derived((right - left) / bins.length);
	let sy = $derived(linear([0, yMax], [bottom, top]));
	let yTicks = $derived(ticks(0, yMax, 5));
	/** @param {number} i */
	const bx = (i) => left + i * bw;

	/** Expected fraction per bin: dashes over a few bars, a line over many. */
	let expectedPath = $derived(
		bins.length > 12
			? probs.map((p, i) => `${i ? 'L' : 'M'}${(bx(i) + bw / 2).toFixed(1)} ${sy(p).toFixed(1)}`).join('')
			: probs.map((p, i) => `M${(bx(i) + bw * 0.1).toFixed(1)} ${sy(p).toFixed(1)}h${(bw * 0.8).toFixed(1)}`).join('')
	);

	let lastText = $derived.by(() => {
		if (!last || last.key !== key) return '—';
		if (md === 'coin') return last.value ? 'heads' : 'tails';
		if (md === 'die') return String(last.value);
		return `${last.faces.join(', ')} → mean ${formatNumber(last.value, 3)}`;
	});
	/** @param {number} v */
	const fmt = (v) => formatNumber(v, 3);
	let unitLabel = $derived(md === 'coin' ? 'heads = 1, tails = 0' : md === 'die' ? 'face' : `mean of ${dice} dice`);
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Histogram of {stats.n} samples ({unitLabel})">
		{#each yTicks as v (v)}
			<line x1={left} x2={right} y1={sy(v)} y2={sy(v)} stroke="var(--grid)" />
			<text class="svg-muted" font-size="12" x={left - 6} y={sy(v) + 4} text-anchor="end" fill="var(--muted)">{Math.round(v * 1000) / 10}%</text>
		{/each}
		<line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--axis)" />

		{#each bins as b, i (b.value)}
			<rect
				x={bx(i) + (bins.length > 40 ? 0.5 : bw * 0.08)}
				y={sy(fractions[i])}
				width={Math.max(0.5, bins.length > 40 ? bw - 1 : bw * 0.84)}
				height={bottom - sy(fractions[i])}
				fill="var(--c1)"
				fill-opacity="0.8"
			/>
			{#if b.label}
				<text class="svg-muted" font-size="12" x={bx(i) + bw / 2} y={bottom + 18} text-anchor="middle" fill="var(--muted)">{b.label}</text>
			{/if}
		{/each}
		<path d={expectedPath} fill="none" stroke="var(--warn)" stroke-width="2.5" stroke-dasharray={bins.length > 12 ? '6 4' : ''} />
		<text class="svg-muted" font-size="12" x={right} y={top + 4} text-anchor="end" fill="var(--warn)">expected</text>
		{#if !stats.n}
			<text class="svg-label" font-size="15" x={(left + right) / 2} y={(top + bottom) / 2} text-anchor="middle" fill="var(--muted)">Press Draw to start sampling</text>
		{/if}
	</svg>

	<div class="viz-controls">
		<select class="viz-select" bind:value={md} onchange={() => (running = false)} aria-label="What to sample">
			<option value="coin">coin flips</option>
			<option value="die">one die</option>
			<option value="means">mean of n dice</option>
		</select>
		{#if md === 'means'}
			<Slider label="dice per sample" min={1} max={30} step={1} bind:value={dice} />
		{/if}
		<button class="viz-btn" type="button" onclick={() => draw(1)}>Draw 1</button>
		<button class="viz-btn" type="button" onclick={() => draw(10)}>Draw 10</button>
		<button class="viz-btn" type="button" onclick={() => draw(100)}>Draw 100</button>
		<button class="viz-btn" type="button" onclick={() => (running = !running)}>{running ? '❚❚ Pause' : '▶ Auto'}</button>
		<button class="viz-btn" type="button" onclick={reset} disabled={!stats.n}>↺ Reset</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>samples</b> {stats.n}</span>
		<span class="chip"><b>last</b> {lastText}</span>
		<span class="chip"><b>mean</b> {fmt(stats.mean)} <span style:color="var(--muted)">(expected {fmt(expect.mean)})</span></span>
		<span class="chip"><b>spread (sd)</b> {fmt(stats.sd)} <span style:color="var(--muted)">(expected {fmt(expect.sd)})</span></span>
	</div>
</div>
