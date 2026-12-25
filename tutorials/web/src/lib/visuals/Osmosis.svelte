<!-- An animal or plant cell in hypotonic, isotonic or hypertonic solution: net water flow and what happens to the cell. -->
<script>
	import { clamp } from './scale.js';
	import { seededRandom } from './lifeviz.js';
	import { osmosisState } from './chemviz.js';

	/** @type {{ solution?: 'hypotonic' | 'isotonic' | 'hypertonic', cell?: 'animal' | 'plant' }} */
	let { solution = 'hypotonic', cell = 'animal' } = $props();

	// svelte-ignore state_referenced_locally
	let kind = $state(cell === 'plant' ? 'plant' : 'animal');
	// svelte-ignore state_referenced_locally
	let tonicity = $state(['hypotonic', 'isotonic', 'hypertonic'].includes(solution) ? solution : 'hypotonic');
	let os = $derived(osmosisState(/** @type {'animal' | 'plant'} */ (kind), /** @type {'hypotonic' | 'isotonic' | 'hypertonic'} */ (tonicity)));

	const CX = 300;
	const CY = 182;
	const R0 = 82;
	const WALL = { x: 180, y: 92, w: 240, h: 180 };

	// svelte-ignore state_referenced_locally
	let shown = $state(osmosisState(/** @type {'animal' | 'plant'} */ (kind), /** @type {'hypotonic' | 'isotonic' | 'hypertonic'} */ (tonicity)).size);
	let phase = $state(0.5);
	let reduced = $state(true);

	$effect(() => {
		reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
	});
	// Jump straight to the end state when motion is reduced.
	$effect(() => {
		if (reduced) shown = os.size;
	});
	$effect(() => {
		if (reduced) return;
		const target = os.size;
		let raf = 0;
		let last = performance.now();
		/** @param {number} now */
		const tick = (now) => {
			const dt = Math.min(0.1, (now - last) / 1000);
			last = now;
			shown += (target - shown) * Math.min(1, dt * 1.6);
			phase = (phase + dt * 0.55) % 1;
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});

	let burst = $derived(kind === 'animal' && tonicity === 'hypotonic' && shown > 1.27);
	let r = $derived(R0 * shown);
	let crenation = $derived(kind === 'animal' ? clamp((1 - shown) / 0.22, 0, 1) : 0);
	let outline = $derived(
		Array.from({ length: 145 }, (_, i) => {
			const a = (i / 144) * 2 * Math.PI;
			const rr = r + 5.5 * crenation * Math.cos(16 * a);
			return `${i ? 'L' : 'M'}${(CX + rr * Math.cos(a)).toFixed(1)} ${(CY + rr * Math.sin(a)).toFixed(1)}`;
		}).join('') + 'Z'
	);
	let broken = $derived(
		Array.from({ length: 6 }, (_, k) => {
			const a0 = (k * 60 + 8) * (Math.PI / 180);
			const a1 = (k * 60 + 50) * (Math.PI / 180);
			const rr = r + 6;
			return `M${CX + rr * Math.cos(a0)} ${CY + rr * Math.sin(a0)} A${rr} ${rr} 0 0 1 ${CX + rr * Math.cos(a1)} ${CY + rr * Math.sin(a1)}`;
		})
	);

	// Plant: the wall stays put; the protoplast (membrane + contents) shrinks inside it.
	let proto = $derived.by(() => {
		const w = (WALL.w - 10) * shown;
		const h = (WALL.h - 10) * shown;
		return { x: CX - w / 2, y: CY - h / 2, w, h, rx: 10 + (1 - shown) * 140 };
	});
	let vacuole = $derived.by(() => {
		const k = clamp((shown - 0.55) / 0.45, 0.25, 1);
		const w = (WALL.w - 46) * k;
		const h = (WALL.h - 46) * k;
		return { x: CX - w / 2, y: CY - h / 2, w, h, rx: Math.min(w, h) / 3 };
	});

	// Solute particles: the same few inside; outside density shows the tonicity.
	const rand = seededRandom(7);
	// Keep clear of the cell (at its largest) and of the labels.
	const outsideAll = Array.from({ length: 400 }, () => [24 + rand() * 552, 24 + rand() * 300]).filter(
		([x, y]) => !(Math.abs(x - CX) < 136 && Math.abs(y - CY) < 114) && !(x < 270 && y < 66) && !(x < 300 && y > 296)
	);
	const insideAll = Array.from({ length: 9 }, (_, i) => {
		const a = i * 2.4;
		const d = 0.25 + 0.45 * ((i * 0.618) % 1);
		return [Math.cos(a) * d, Math.sin(a) * d];
	});
	const COUNTS = /** @type {Record<string, number>} */ ({ hypotonic: 14, isotonic: 46, hypertonic: 120 });
	let outside = $derived(outsideAll.slice(0, COUNTS[tonicity]));
	let inside = $derived(insideAll.map(([u, v]) => (kind === 'plant' ? [CX + u * proto.w * 0.5, CY + v * proto.h * 0.5] : [CX + u * r, CY + v * r])));

	// Water arrows cross the membrane; isotonic shows equal traffic both ways.
	let anchors = $derived.by(() => {
		if (kind === 'animal') {
			return Array.from({ length: 8 }, (_, k) => {
				const a = ((k * 45 + 22.5) * Math.PI) / 180;
				return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) };
			});
		}
		const p = proto;
		return [
			{ x: p.x + p.w * 0.3, y: p.y, nx: 0, ny: -1 }, { x: p.x + p.w * 0.7, y: p.y, nx: 0, ny: -1 },
			{ x: p.x + p.w * 0.3, y: p.y + p.h, nx: 0, ny: 1 }, { x: p.x + p.w * 0.7, y: p.y + p.h, nx: 0, ny: 1 },
			{ x: p.x, y: CY, nx: -1, ny: 0 }, { x: p.x + p.w, y: CY, nx: 1, ny: 0 }
		];
	});
	let arrows = $derived(
		anchors.map((an, k) => {
			const dir = os.water === 'none' ? (k % 2 ? 'out' : 'in') : os.water;
			const f = (phase + k * 0.37) % 1;
			const d = dir === 'in' ? 26 - 50 * f : -24 + 50 * f;
			const sign = dir === 'in' ? -1 : 1;
			const cx = an.x + an.nx * d;
			const cy = an.y + an.ny * d;
			return {
				x1: cx - an.nx * 9 * sign, y1: cy - an.ny * 9 * sign, x2: cx + an.nx * 9 * sign, y2: cy + an.ny * 9 * sign,
				hx: an.nx * sign, hy: an.ny * sign, o: reduced ? 1 : Math.sin(Math.PI * f)
			};
		})
	);
	const OUTSIDE = /** @type {Record<string, string>} */ ({
		hypotonic: 'fewer solutes than the cell',
		isotonic: 'same solute concentration as the cell',
		hypertonic: 'more solutes than the cell'
	});
	const NET = /** @type {Record<string, string>} */ ({ in: 'into the cell', out: 'out of the cell', none: 'none (equal both ways)' });
</script>

<div class="viz-body">
	<div class="viz-controls">
		<button class="viz-btn" aria-pressed={kind === 'animal'} onclick={() => (kind = 'animal')}>Animal cell</button>
		<button class="viz-btn" aria-pressed={kind === 'plant'} onclick={() => (kind = 'plant')}>Plant cell</button>
		<span class="gap"></span>
		{#each ['hypotonic', 'isotonic', 'hypertonic'] as t (t)}
			<button class="viz-btn" aria-pressed={tonicity === t} onclick={() => (tonicity = t)}>{t[0].toUpperCase() + t.slice(1)}</button>
		{/each}
		<button class="viz-btn" onclick={() => (shown = 1)} disabled={reduced}>Replay</button>
	</div>
	<svg class="viz-svg" viewBox="0 0 600 360" role="img" aria-label="{kind} cell in {tonicity} solution: water moves {NET[os.water]}; {os.result}">
		<rect x="16" y="16" width="568" height="316" rx="12" fill="var(--c1)" fill-opacity="0.07" stroke="var(--axis)" />
		{#each outside as [x, y], i (i)}
			<circle cx={x} cy={y} r="3" fill="var(--c2)" fill-opacity="0.8" />
		{/each}

		{#if kind === 'animal'}
			{#if burst}
				{#each broken as d, i (i)}
					<path {d} fill="none" stroke="var(--c6)" stroke-width="3" />
				{/each}
				<circle cx={CX} cy={CY} r={r} fill="var(--c6)" fill-opacity="0.05" />
				<text x={CX} y={CY + 5} text-anchor="middle" class="svg-label" font-weight="700">burst (lysed)</text>
			{:else}
				<path d={outline} fill="var(--c6)" fill-opacity="0.18" stroke="var(--c6)" stroke-width="3" />
			{/if}
		{:else}
			<rect x={WALL.x} y={WALL.y} width={WALL.w} height={WALL.h} rx="12" fill="none" stroke="var(--c3)" stroke-width="8" />
			<rect x={proto.x} y={proto.y} width={proto.w} height={proto.h} rx={proto.rx} fill="var(--ok)" fill-opacity="0.16" stroke="var(--ok)" stroke-width="2.5" />
			<rect x={vacuole.x} y={vacuole.y} width={vacuole.w} height={vacuole.h} rx={vacuole.rx} fill="var(--c1)" fill-opacity="0.22" stroke="var(--c1)" stroke-dasharray="4 3" />
			<text x={CX} y={CY + 4} text-anchor="middle" class="svg-muted">vacuole</text>
			<text x={WALL.x + WALL.w + 10} y={WALL.y + 14} class="svg-muted">cell wall</text>
			{#if shown < 0.8}
				<text x={WALL.x + WALL.w + 10} y={WALL.y + 30} class="svg-muted">membrane pulled</text>
				<text x={WALL.x + WALL.w + 10} y={WALL.y + 44} class="svg-muted">away from wall</text>
			{/if}
		{/if}
		{#if !burst}
			{#each inside as [x, y], i (i)}
				<circle cx={x} cy={y} r="3" fill="var(--c2)" fill-opacity="0.8" />
			{/each}
		{/if}

		{#each arrows as a, i (i)}
			<g opacity={a.o}>
				<line x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} stroke="var(--c1)" stroke-width="3" stroke-linecap="round" />
				<path d="M{a.x2 + a.hx * 6} {a.y2 + a.hy * 6} L{a.x2 - a.hy * 5} {a.y2 + a.hx * 5} L{a.x2 + a.hy * 5} {a.y2 - a.hx * 5} Z" fill="var(--c1)" />
			</g>
		{/each}

		<text x="30" y="40" class="svg-label" font-weight="700">{tonicity[0].toUpperCase() + tonicity.slice(1)} solution</text>
		<text x="30" y="56" class="svg-muted">{OUTSIDE[tonicity]}</text>
		<circle cx="36" cy="310" r="3.5" fill="var(--c2)" />
		<text x="46" y="314" class="svg-muted">solute particle</text>
		<line x1="150" y1="310" x2="170" y2="310" stroke="var(--c1)" stroke-width="3" />
		<path d="M176 310 L169 305 L169 315 Z" fill="var(--c1)" />
		<text x="182" y="314" class="svg-muted">water movement</text>
	</svg>
	<div class="viz-readout">
		<span class="chip"><b>Net water</b> {NET[os.water]}</span>
		<span class="chip"><b>Result</b> {os.result}</span>
	</div>
	<p class="note">{os.explain} Water moves toward the side with more dissolved solute.</p>
</div>

<style>
	.gap {
		width: 0.5rem;
	}
	.note {
		margin: 0;
		font-size: 0.9em;
		color: var(--muted);
	}
</style>
