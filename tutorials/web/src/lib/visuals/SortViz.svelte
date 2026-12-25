<!-- Bars sorted step by step (bubble, insertion, selection, merge or quick sort) with comparisons and swaps counted. -->
<script>
	import Slider from './Slider.svelte';
	import { SORT_ALGORITHMS, sortFrames, randomArray } from './csviz.js';
	import { clamp } from './scale.js';

	/** @type {{ algorithm?: string, n?: number }} */
	let { algorithm = 'bubble', n = 12 } = $props();

	let alg = $derived(algorithm in SORT_ALGORITHMS ? algorithm : 'bubble');
	let count = $derived(clamp(Math.round(n), 4, 40));
	let seed = $state(1);
	let input = $derived(randomArray(count, seed));
	let frames = $derived(sortFrames(alg, input));
	let k = $derived.by(() => (frames, 0));
	let playing = $derived.by(() => (frames, false));
	let speed = $state(4);

	let f = $derived(frames[Math.min(k, frames.length - 1)]);
	let atEnd = $derived(k >= frames.length - 1);
	let movesLabel = $derived(alg === 'merge' ? 'Writes' : 'Swaps');

	$effect(() => {
		if (!playing) return;
		const id = setInterval(() => {
			if (k >= frames.length - 1) playing = false;
			else k += 1;
		}, 1000 / speed);
		return () => clearInterval(id);
	});

	const W = 600;
	const TOP = 40;
	const BASE = 270;
	let bw = $derived(560 / count);
	/** @param {number} v */
	const h = (v) => (v / 100) * (BASE - TOP - 16);

	/** @param {number} i */
	const colour = (i) => {
		if (f.pivot === i) return 'var(--c4)';
		if (f.active.includes(i)) return 'var(--warn)';
		if (f.done.includes(i)) return 'var(--ok)';
		return 'var(--c1)';
	};
	/** @param {number} i */
	const faded = (i) => f.range !== null && (i < f.range[0] || i > f.range[1]) && !f.done.includes(i);

	const legend = [
		{ c: 'var(--warn)', t: 'compared / moved' },
		{ c: 'var(--c4)', t: 'pivot' },
		{ c: 'var(--ok)', t: 'sorted part' }
	];
</script>

<div class="viz-body">
	<div class="viz-controls">
		<select class="viz-select" bind:value={alg} aria-label="Algorithm">
			{#each Object.entries(SORT_ALGORITHMS) as [key, name] (key)}<option value={key}>{name}</option>{/each}
		</select>
		<button class="viz-btn" onclick={() => (k = Math.min(k + 1, frames.length - 1))} disabled={atEnd}>Step</button>
		<button class="viz-btn" onclick={() => (playing = !playing)} disabled={atEnd && !playing}>{playing ? 'Pause' : 'Play'}</button>
		<button class="viz-btn" onclick={() => ((k = 0), (playing = false))}>Reset</button>
		<button class="viz-btn" onclick={() => (seed += 1)}>New array</button>
		<Slider label="Speed" min={1} max={30} step={1} bind:value={speed} unit="steps/s" format={(v) => String(v)} />
	</div>

	<svg class="viz-svg" viewBox="0 0 {W} 300" role="img" aria-label="{SORT_ALGORITHMS[/** @type {keyof typeof SORT_ALGORITHMS} */ (alg)]}: {f.arr.join(', ')}">
		<text class="svg-label" x="20" y="22" font-size="15">{f.note}</text>
		{#each f.arr as v, i (i)}
			{@const x = 20 + i * bw}
			<rect x={x + bw * 0.08} y={BASE - h(v)} width={bw * 0.84} height={h(v)} rx="2" fill={colour(i)} opacity={faded(i) ? 0.3 : 1} />
			{#if count <= 24}
				<text class="svg-muted" x={x + bw / 2} y={BASE - h(v) - 4} font-size={Math.min(12, bw * 0.45)} text-anchor="middle">{v}</text>
			{/if}
		{/each}
		<line x1="20" x2="580" y1={BASE} y2={BASE} stroke="var(--axis)" />
		{#each legend as item, i (item.t)}
			<rect x={20 + i * 170} y="282" width="12" height="12" rx="2" fill={item.c} />
			<text class="svg-muted" x={38 + i * 170} y="292" font-size="12">{item.t}</text>
		{/each}
	</svg>

	<div class="viz-readout">
		<span class="chip"><b>Step</b> {k} / {frames.length - 1}</span>
		<span class="chip"><b>Comparisons</b> {f.cmp}</span>
		<span class="chip"><b>{movesLabel}</b> {f.moves}</span>
		<span class="chip"><b>n</b> {count}</span>
	</div>
</div>
