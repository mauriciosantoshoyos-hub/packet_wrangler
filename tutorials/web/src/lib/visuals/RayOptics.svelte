<!-- Ray diagrams for thin lenses and spherical mirrors (principal rays, image, di and m), or refraction at a boundary with Snell's law and total internal reflection. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { imageOf, principalRays, snell, criticalAngle, reflectance } from './waveviz.js';

	/** @typedef {'converging-lens' | 'diverging-lens' | 'concave-mirror' | 'convex-mirror' | 'refraction'} Mode */
	/** @type {{ mode?: Mode, f?: number, distance?: number, n1?: number, n2?: number }} */
	let { mode = 'converging-lens', f = 10, distance = 25, n1 = 1.0, n2 = 1.5 } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 360;
	const AY = 175; // the optic axis
	const PX = 5; // px per cm
	const OBJ_H = 8; // object height in cm
	const MODES = /** @type {[Mode, string][]} */ ([
		['converging-lens', 'Converging lens'],
		['diverging-lens', 'Diverging lens'],
		['concave-mirror', 'Concave mirror'],
		['convex-mirror', 'Convex mirror'],
		['refraction', 'Refraction at a boundary']
	]);
	const RAY_COLORS = ['var(--c3)', 'var(--c4)', 'var(--c6)'];

	let focal = $state(untrack(() => Math.abs(f) || 10));
	let incidence = $state(40);

	let isMirror = $derived(mode === 'concave-mirror' || mode === 'convex-mirror');
	let optic = $derived(/** @type {'lens' | 'mirror'} */ (isMirror ? 'mirror' : 'lens'));
	let fSigned = $derived(mode === 'diverging-lens' || mode === 'convex-mirror' ? -focal : focal);
	let OX = $derived(isMirror ? 440 : 300);

	/** @param {number} x cm along the axis from the optic */
	const px = (x) => OX + x * PX;
	/** @param {number} y cm above the axis */
	const py = (y) => AY - y * PX;

	let im = $derived(imageOf(fSigned, distance));
	let rays = $derived(principalRays(optic, fSigned, distance, OBJ_H));
	// Image position in the optic's coordinates: beyond a lens, in front of a mirror, when real.
	let imgX = $derived(isMirror ? -im.di : im.di);
	let imgH = $derived(im.m * OBJ_H);
	let imgOnScreen = $derived(!im.atInfinity && px(imgX) > 0 && px(imgX) < W);
	let imgFits = $derived(imgOnScreen && Math.abs(imgH * PX) < AY - 10);

	/**
	 * A point far along a ray from where it meets the optic, in px (the clip path trims it).
	 * @param {[number, number]} hit where the ray meets the optic, in cm
	 * @param {[number, number]} dir its outgoing direction, in cm (y up)
	 */
	function farPoint(hit, dir) {
		const len = Math.hypot(dir[0], dir[1]);
		return [px(hit[0]) + (dir[0] / len) * 1400, py(hit[1]) - (dir[1] / len) * 1400];
	}

	let nature = $derived.by(() => {
		if (im.atInfinity) return 'no image: rays leave parallel';
		const size = Math.abs(im.m) > 1.0005 ? 'larger' : Math.abs(im.m) < 0.9995 ? 'smaller' : 'same size';
		return `${im.real ? 'real' : 'virtual'}, ${im.m < 0 ? 'inverted' : 'upright'}, ${size}`;
	});

	// Focal points and centre of curvature, in cm from the optic.
	let marks = $derived(
		isMirror
			? [{ x: -fSigned, label: 'F' }, { x: -2 * fSigned, label: 'C' }]
			: [{ x: -fSigned, label: 'F' }, { x: fSigned, label: 'F′' }]
	);

	let opticPath = $derived.by(() => {
		const t = 28;
		const b = H - 28;
		if (mode === 'converging-lens') return `M ${OX} ${t} Q ${OX + 16} ${AY} ${OX} ${b} Q ${OX - 16} ${AY} ${OX} ${t} Z`;
		if (mode === 'diverging-lens') return `M ${OX - 9} ${t} L ${OX + 9} ${t} Q ${OX + 2} ${AY} ${OX + 9} ${b} L ${OX - 9} ${b} Q ${OX - 2} ${AY} ${OX - 9} ${t} Z`;
		const s = mode === 'concave-mirror' ? -6 : 6;
		return `M ${OX + s} ${t} Q ${OX - s} ${AY} ${OX + s} ${b}`;
	});

	// ── refraction ──
	const RO = 300;
	const RL = 165;
	let refr = $derived(snell(n1, n2, incidence));
	let crit = $derived(criticalAngle(n1, n2));
	let refl = $derived(reflectance(n1, n2, incidence));
	let th1 = $derived((incidence * Math.PI) / 180);
	let th2 = $derived(refr.theta2Deg === null ? 0 : (refr.theta2Deg * Math.PI) / 180);
	/** @param {number} n */
	const shade = (n) => Math.min(0.9, (n - 1) / 1.5 + 0.08);
	/**
	 * An angle arc at the point where the ray meets the boundary.
	 * @param {number} r radius in px
	 * @param {number} a0 start angle from the normal in rad (negative = left), less than a1
	 * @param {number} a1 end angle from the normal in rad
	 * @param {boolean} down true to measure from the downward normal
	 */
	function arc(r, a0, a1, down = false) {
		const s = down ? 1 : -1;
		const p = (/** @type {number} */ a) => `${RO + r * Math.sin(a)} ${AY + s * r * Math.cos(a)}`;
		return `M ${p(a0)} A ${r} ${r} 0 0 ${down ? 0 : 1} ${p(a1)}`;
	}
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label={mode === 'refraction' ? `Light going from index ${n1} to ${n2} at ${incidence} degrees` : `Ray diagram for a ${mode.replace('-', ' ')}, object at ${distance} cm, focal length ${focal} cm`}>
		<defs>
			<clipPath id="{uid}-clip"><rect x="0" y="0" width={W} height={H} /></clipPath>
			{#each ['var(--c1)', 'var(--c2)', ...RAY_COLORS, 'var(--warn)'] as c, i (i)}
				<marker id="{uid}-m{i}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="3.5" markerHeight="3.5" orient="auto-start-reverse">
					<path d="M0 0 L10 5 L0 10 z" fill={c} />
				</marker>
			{/each}
		</defs>

		{#if mode !== 'refraction'}
			<g clip-path="url(#{uid}-clip)">
				<line x1="0" y1={AY} x2={W} y2={AY} stroke="var(--axis)" />
				{#if isMirror}
					{#each Array.from({ length: 22 }, (_, i) => 34 + i * 14) as y (y)}
						<line x1={OX + 6} y1={y} x2={OX + 14} y2={y - 8} stroke="var(--muted)" stroke-opacity="0.6" />
					{/each}
					<path d={opticPath} fill="none" stroke="var(--accent)" stroke-width="3" />
				{:else}
					<path d={opticPath} fill="var(--panel-2)" stroke="var(--accent)" stroke-width="1.5" />
				{/if}

				{#each marks as m (m.label)}
					<circle cx={px(m.x)} cy={AY} r="3.5" fill="var(--text)" />
					<text class="svg-label" x={px(m.x)} y={AY + 18} text-anchor="middle">{m.label}</text>
				{/each}

				{#each rays as r, i (r.name)}
					{@const far = farPoint(r.hit, r.dir)}
					{#if r.guide}
						<line x1={px(r.guide[0][0])} y1={py(r.guide[0][1])} x2={px(r.guide[1][0])} y2={py(r.guide[1][1])} stroke={RAY_COLORS[i]} stroke-opacity="0.45" stroke-dasharray="2 4" />
					{/if}
					<line x1={px(r.from[0])} y1={py(r.from[1])} x2={px(r.hit[0])} y2={py(r.hit[1])} stroke={RAY_COLORS[i]} stroke-width="2" />
					<line x1={px(r.hit[0])} y1={py(r.hit[1])} x2={far[0]} y2={far[1]} stroke={RAY_COLORS[i]} stroke-width="2" />
					{#if !im.real && !im.atInfinity}
						<line x1={px(r.hit[0])} y1={py(r.hit[1])} x2={px(imgX)} y2={py(imgH)} stroke={RAY_COLORS[i]} stroke-width="1.5" stroke-dasharray="5 4" />
					{/if}
				{/each}

				<line x1={px(-distance)} y1={AY} x2={px(-distance)} y2={py(OBJ_H)} stroke="var(--c1)" stroke-width="3.5" marker-end="url(#{uid}-m0)" />
				<text class="svg-label" x={px(-distance)} y={AY + 34} text-anchor="middle">object</text>
				{#if imgOnScreen}
					<line x1={px(imgX)} y1={AY} x2={px(imgX)} y2={py(imgH)} stroke="var(--c2)" stroke-width="3.5" stroke-dasharray={im.real ? undefined : '6 4'} marker-end="url(#{uid}-m1)" />
					<text class="svg-label" x={px(imgX)} y={imgH >= 0 ? AY + 34 : AY - 10} text-anchor="middle">{im.real ? 'real' : 'virtual'} image</text>
				{/if}
			</g>
			<text class="svg-muted" x="8" y={H - 8}>Real is positive: dᵢ &lt; 0 means a virtual image; f &gt; 0 for converging or concave.</text>
			{#if !im.real && !im.atInfinity}<text class="svg-muted" x="8" y="16">dashed: rays traced back to where they seem to come from</text>{/if}
		{:else}
			<rect x="0" y="0" width={W} height={AY} fill="var(--c1)" fill-opacity={shade(n1) * 0.35} />
			<rect x="0" y={AY} width={W} height={H - AY} fill="var(--c1)" fill-opacity={shade(n2) * 0.35} />
			<line x1="0" y1={AY} x2={W} y2={AY} stroke="var(--axis)" stroke-width="1.5" />
			<line x1={RO} y1="12" x2={RO} y2={H - 12} stroke="var(--muted)" stroke-dasharray="4 4" />
			<text class="svg-muted" x={RO + 6} y="22">normal</text>
			<text class="svg-label" x="14" y="26">n₁ = {formatNumber(n1)}</text>
			<text class="svg-label" x="14" y={H - 14}>n₂ = {formatNumber(n2)}</text>

			{#if crit !== null}
				{@const c = (crit * Math.PI) / 180}
				<line x1={RO - RL * Math.sin(c)} y1={AY - RL * Math.cos(c)} x2={RO} y2={AY} stroke="var(--warn)" stroke-opacity="0.6" stroke-dasharray="3 5" />
				<text class="svg-muted" x={RO - RL * Math.sin(c) - 4} y={AY - RL * Math.cos(c) - 6} text-anchor="middle">θc</text>
			{/if}

			<!-- incoming ray, reflected ray (stronger the more reflects), refracted ray -->
			<line x1={RO - RL * Math.sin(th1)} y1={AY - RL * Math.cos(th1)} x2={RO} y2={AY} stroke="var(--c2)" stroke-width="3" />
			<line x1={RO - RL * Math.sin(th1)} y1={AY - RL * Math.cos(th1)} x2={RO - (RL / 2) * Math.sin(th1)} y2={AY - (RL / 2) * Math.cos(th1)} stroke="var(--c2)" stroke-width="3" marker-end="url(#{uid}-m1)" />
			<line x1={RO} y1={AY} x2={RO + RL * Math.sin(th1)} y2={AY - RL * Math.cos(th1)} stroke="var(--c2)" stroke-width={1 + 2 * Math.sqrt(refl)} stroke-opacity={0.25 + 0.75 * Math.sqrt(refl)} marker-end="url(#{uid}-m1)" />
			{#if !refr.tir}
				<line x1={RO} y1={AY} x2={RO + RL * Math.sin(th2)} y2={AY + RL * Math.cos(th2)} stroke="var(--c2)" stroke-width="3" stroke-opacity={0.3 + 0.7 * (1 - refl)} marker-end="url(#{uid}-m1)" />
				<path d={arc(46, 0, th2, true)} fill="none" stroke="var(--text)" />
				<text class="svg-label" x={RO + 56 * Math.sin(th2 / 2) + 4} y={AY + 56 * Math.cos(th2 / 2) + 4}>θ₂</text>
			{:else}
				<text class="svg-label" x={RO} y={AY + 40} text-anchor="middle" style="fill: var(--warn)">total internal reflection: no light gets through</text>
			{/if}
			<path d={arc(40, -th1, 0)} fill="none" stroke="var(--text)" />
			<text class="svg-label" x={RO - 52 * Math.sin(th1 / 2) - 4} y={AY - 52 * Math.cos(th1 / 2)} text-anchor="end">θ₁</text>
			<text class="svg-muted" x={W - 8} y={H - 8} text-anchor="end">angles measured from the normal</text>
		{/if}
	</svg>

	<div class="viz-controls">
		<select class="viz-select" bind:value={mode} aria-label="Optic">
			{#each MODES as [v, name] (v)}<option value={v}>{name}</option>{/each}
		</select>
		{#if mode === 'refraction'}
			<Slider label="angle θ₁" min={0} max={89} step={1} bind:value={incidence} unit="°" />
			<Slider label="n₁" min={1} max={2.5} step={0.01} bind:value={n1} />
			<Slider label="n₂" min={1} max={2.5} step={0.01} bind:value={n2} />
		{:else}
			<Slider label="object distance dₒ" min={2} max={55} step={0.5} bind:value={distance} unit="cm" />
			<Slider label={isMirror ? 'focal length |f| (R = 2f)' : 'focal length |f|'} min={3} max={25} step={0.5} bind:value={focal} unit="cm" />
		{/if}
	</div>

	<div class="viz-readout">
		{#if mode === 'refraction'}
			<span class="chip"><b>n₁ sin θ₁ = n₂ sin θ₂</b> {formatNumber(n1 * Math.sin(th1))}</span>
			<span class="chip"><b>θ₂</b> {refr.theta2Deg === null ? 'none' : formatNumber(refr.theta2Deg) + '°'}</span>
			<span class="chip"><b>critical angle asin(n₂/n₁)</b> {crit === null ? 'none (n₁ ≤ n₂)' : formatNumber(crit) + '°'}</span>
			<span class="chip"><b>reflected</b> {formatNumber(refl * 100, 2)}%</span>
			{#if refr.tir}<span class="chip" style="color: var(--warn)"><b>θ₁ &gt; θc</b> total internal reflection</span>{/if}
		{:else}
			<span class="chip"><b>1/f = 1/dₒ + 1/dᵢ</b> f = {formatNumber(fSigned)} cm</span>
			{#if isMirror}<span class="chip"><b>R = 2f</b> {formatNumber(2 * fSigned)} cm</span>{/if}
			<span class="chip"><b>dᵢ</b> {formatNumber(im.di)} cm</span>
			<span class="chip"><b>m = −dᵢ/dₒ</b> {formatNumber(im.m)}</span>
			<span class="chip" style="color: var(--c2)"><b>image</b> {nature}</span>
			{#if !im.atInfinity && !imgFits}<span class="chip"><b>note</b> image runs off the view</span>{/if}
			{#each rays as r, i (r.name)}
				<span class="chip" style="color: {RAY_COLORS[i]}"><b>ray {i + 1}</b> {r.name}</span>
			{/each}
		{/if}
	</div>
</div>
