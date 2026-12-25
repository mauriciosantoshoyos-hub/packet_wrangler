<!-- A two- or three-circle Venn diagram with clickable regions, for set operations and syllogisms. -->
<script>
	import { vennRegions, regionLetters, codeToRegion, regionToCode, opRegions, regionDescription } from './csviz.js';

	/** @type {{ sets?: number, labels?: string[], shade?: string[], op?: string }} */
	let { sets = 2, labels = [], shade = [], op = 'none' } = $props();

	const OPS = ['none', 'union', 'intersection', 'difference', 'complement'];
	let n = $derived(sets === 3 ? 3 : 2);
	let names = $derived(['A', 'B', 'C'].slice(0, n).map((d, i) => (labels?.[i] ?? '').trim() || d));
	let letters = $derived(regionLetters(names, n));
	let regions = $derived(vennRegions(n));
	let opSel = $derived(OPS.includes(op) ? op : 'none');
	/** The shaded region keys. Starts from the op, or from the shade codes when op is none. */
	let shaded = $derived(
		opSel !== 'none'
			? opRegions(opSel, n)
			: (shade ?? []).map((c) => codeToRegion(c, letters)).filter((k) => k !== null && regions.includes(k))
	);

	const uid = $props.id();
	const RECT = { x: 10, y: 10, w: 580, h: 320 };
	let circles = $derived(
		n === 2
			? [{ cx: 235, cy: 170, r: 115 }, { cx: 365, cy: 170, r: 115 }]
			: [{ cx: 250, cy: 135, r: 95 }, { cx: 350, cy: 135, r: 95 }, { cx: 300, cy: 222, r: 95 }]
	);
	let nameAt = $derived(
		n === 2
			? [{ x: 140, y: 52, a: 'end' }, { x: 460, y: 52, a: 'start' }]
			: [{ x: 160, y: 52, a: 'end' }, { x: 440, y: 52, a: 'start' }, { x: 400, y: 312, a: 'start' }]
	);
	/** Where to print each region's code. */
	let codeAt = $derived(
		/** @type {Record<string, [number, number]>} */ (
			n === 2
				? { '': [36, 312], A: [170, 172], AB: [300, 172], B: [430, 172] }
				: { '': [36, 312], A: [200, 105], B: [400, 105], C: [300, 285], AB: [300, 80], AC: [240, 200], BC: [360, 200], ABC: [300, 163] }
		)
	);
	/** @param {string} key */
	const idx = (key) => Array.from(key, (c) => 'ABC'.indexOf(c));

	/** @param {string} key */
	const toggle = (key) => (shaded = shaded.includes(key) ? shaded.filter((k) => k !== key) : [...shaded, key]);
	/** @param {string} key @returns {(e: KeyboardEvent) => void} */
	const keys = (key) => (e) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			toggle(key);
		}
	};
	/** @param {string} key */
	const codeText = (key) => (key === '' ? 'outside' : regionToCode(key, letters));

	let opText = $derived(
		{
			none: 'Click regions to shade them',
			union: `${names[0]} ∪ ${names[1]}: in either`,
			intersection: `${names[0]} ∩ ${names[1]}: in both`,
			difference: `${names[0]} − ${names[1]}: in ${names[0]} but not ${names[1]}`,
			complement: `${names[0]}′: everything not in ${names[0]}`
		}[opSel] ?? ''
	);
	let ordered = $derived(regions.filter((k) => shaded.includes(k)));
</script>

<div class="viz-body">
	<div class="viz-controls">
		<select class="viz-select" bind:value={opSel} aria-label="Set operation">
			<option value="none">Free shading</option>
			<option value="union">Union {names[0]} ∪ {names[1]}</option>
			<option value="intersection">Intersection {names[0]} ∩ {names[1]}</option>
			<option value="difference">Difference {names[0]} − {names[1]}</option>
			<option value="complement">Complement of {names[0]}</option>
		</select>
		<button class="viz-btn" onclick={() => (shaded = [])}>Clear shading</button>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 340" role="img" aria-label="Venn diagram of {names.join(', ')}; shaded: {ordered.map((k) => regionDescription(k, names, n)).join('; ') || 'nothing'}">
		<defs>
			{#each circles as c, i (i)}
				<clipPath id="{uid}-c{i}"><circle cx={c.cx} cy={c.cy} r={c.r} /></clipPath>
			{/each}
		</defs>
		<!-- Regions are drawn fewest circles first, each opaque, so each one on top covers exactly its own area. -->
		{#each regions as key (key)}
			{@const ids = idx(key)}
			{@const on = shaded.includes(key)}
			{@const label = `${regionDescription(key, names, n)}: click to ${on ? 'clear' : 'shade'}`}
			{#if ids.length === 0}
				<rect class="region" class:on x={RECT.x} y={RECT.y} width={RECT.w} height={RECT.h} rx="10" role="button" tabindex="0" aria-label={label} onclick={() => toggle(key)} onkeydown={keys(key)}><title>{label}</title></rect>
			{:else if ids.length === 1}
				{@const c = circles[ids[0]]}
				<circle class="region" class:on cx={c.cx} cy={c.cy} r={c.r} role="button" tabindex="0" aria-label={label} onclick={() => toggle(key)} onkeydown={keys(key)}><title>{label}</title></circle>
			{:else if ids.length === 2}
				{@const c = circles[ids[1]]}
				<g clip-path="url(#{uid}-c{ids[0]})">
					<circle class="region" class:on cx={c.cx} cy={c.cy} r={c.r} role="button" tabindex="0" aria-label={label} onclick={() => toggle(key)} onkeydown={keys(key)}><title>{label}</title></circle>
				</g>
			{:else}
				{@const c = circles[ids[2]]}
				<g clip-path="url(#{uid}-c{ids[0]})">
					<g clip-path="url(#{uid}-c{ids[1]})">
						<circle class="region" class:on cx={c.cx} cy={c.cy} r={c.r} role="button" tabindex="0" aria-label={label} onclick={() => toggle(key)} onkeydown={keys(key)}><title>{label}</title></circle>
					</g>
				</g>
			{/if}
		{/each}
		<rect class="outline" x={RECT.x} y={RECT.y} width={RECT.w} height={RECT.h} rx="10" stroke="var(--axis)" />
		{#each circles as c, i (i)}
			<circle class="outline" cx={c.cx} cy={c.cy} r={c.r} stroke="var(--c{i + 1})" />
			<text class="svg-label" x={nameAt[i].x} y={nameAt[i].y} text-anchor={nameAt[i].a} font-size="16" font-weight="700" fill="var(--c{i + 1})">{names[i]}</text>
		{/each}
		{#each regions as key (key)}
			<text class="svg-muted code" x={codeAt[key][0]} y={codeAt[key][1]} text-anchor={key === '' ? 'start' : 'middle'} font-size="12">{codeText(key)}</text>
		{/each}
	</svg>

	<div class="viz-readout">
		<span class="chip"><b>{opSel === 'none' ? 'Shading' : 'Operation'}</b> {opText}</span>
		{#each ordered as key (key)}
			<span class="chip"><b>{codeText(key)}</b> {regionDescription(key, names, n)}</span>
		{/each}
	</div>
</div>

<style>
	.region {
		fill: var(--bg);
		cursor: pointer;
		stroke: none;
	}
	.region:hover {
		fill: color-mix(in srgb, var(--accent) 14%, var(--bg));
	}
	.region.on {
		fill: color-mix(in srgb, var(--accent) 50%, var(--bg));
	}
	.region.on:hover {
		fill: color-mix(in srgb, var(--accent) 60%, var(--bg));
	}
	.region:focus {
		outline: none;
	}
	.region:focus-visible {
		fill: color-mix(in srgb, var(--warn) 30%, var(--bg));
	}
	.outline {
		fill: none;
		stroke-width: 2.5;
		pointer-events: none;
	}
	.code {
		pointer-events: none;
	}
</style>
