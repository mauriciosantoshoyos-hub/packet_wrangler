<!-- The electromagnetic spectrum on a log scale, radio to gamma; a slider picks a wavelength and shows its band, frequency, photon energy and visible colour. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber, superscript } from '#lib/expr.js';
	import { linear, seriesColor } from './scale.js';
	import { EM_BANDS, bandOf, photon, wavelengthToRgb } from './physviz.js';

	/** @type {{ wavelength?: number, highlight?: string }} */
	let { wavelength = 5.5e-7, highlight = '' } = $props();

	const uid = $props.id();
	const W = 600;
	const H = 330;
	const LOG_MAX = 4; // 10 km, on the left
	const LOG_MIN = -13; // 0.1 pm, on the right
	const SX = 20;
	const EX = 580;
	const STRIP_Y = 132;
	const STRIP_H = 44;

	// The slider runs over −log₁₀ λ so that moving it right moves the marker right (shorter waves).
	let s = $state(untrack(() => -Math.log10(wavelength)));
	let lambda = $derived(Math.pow(10, -s));
	let nm = $derived(lambda * 1e9);
	let band = $derived(bandOf(lambda));
	let ph = $derived(photon(lambda));
	let colour = $derived(band.id === 'visible' ? wavelengthToRgb(nm) : null);

	const x = linear([LOG_MAX, LOG_MIN], [SX, EX]);
	let markX = $derived(x(Math.log10(lambda)));

	const ALIASES = /** @type {Record<string, string>} */ ({ uv: 'ultraviolet', xrays: 'xray', gammarays: 'gamma', gammaray: 'gamma', light: 'visible', ir: 'infrared', microwaves: 'microwave' });
	let marked = $derived.by(() => {
		const key = String(highlight).toLowerCase().replace(/[^a-z]/g, '');
		return ALIASES[key] ?? key;
	});

	const SHORT = /** @type {Record<string, string>} */ ({ radio: 'Radio', microwave: 'Microwave', infrared: 'Infrared', visible: '', ultraviolet: 'UV', xray: 'X-ray', gamma: 'Gamma' });
	const bands = EM_BANDS.map((b, i) => {
		const left = x(Math.min(LOG_MAX, Math.log10(Math.min(b.max, 1e4))));
		const right = x(Math.max(LOG_MIN, b.min > 0 ? Math.log10(b.min) : LOG_MIN));
		return { ...b, left, right, fill: b.id === 'visible' ? `url(#${uid}-vis)` : seriesColor(i) };
	});

	const decades = Array.from({ length: LOG_MAX - LOG_MIN + 1 }, (_, i) => LOG_MAX - i);
	const sizes = [
		[2, 'building'],
		[0, 'human'],
		[-2, 'bee'],
		[-5, 'cell'],
		[-8, 'virus'],
		[-10, 'atom'],
		[-14, 'nucleus']
	].filter(([p]) => Number(p) >= LOG_MIN);

	// Stops for the visible gradient, from 700 nm (left) to 380 nm (right).
	const visStops = Array.from({ length: 17 }, (_, i) => {
		const w = 700 - i * 20;
		return { offset: i / 16, colour: wavelengthToRgb(w) ?? 'black' };
	});
	const ZX = linear([700, 380], [150, 450]);

	/** The wave drawn across the top: its on-screen wavelength grows with the real one. */
	let wave = $derived.by(() => {
		const t = (Math.log10(lambda) - LOG_MIN) / (LOG_MAX - LOG_MIN); // 0 short … 1 long
		const period = 6 + t * 180;
		const pts = [];
		for (let px = SX; px <= EX; px += 1.5) pts.push(`${px.toFixed(1)},${(62 + 26 * Math.sin(((px - SX) / period) * 2 * Math.PI)).toFixed(1)}`);
		return pts.join(' ');
	});

	/** @param {number} p */
	const tenTo = (p) => `10${superscript(p)}`;
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Electromagnetic spectrum; {band.name} selected at {formatNumber(lambda)} metres">
		<defs>
			<linearGradient id="{uid}-vis" x1="0" x2="1" y1="0" y2="0">
				{#each visStops as st (st.offset)}
					<stop offset={st.offset} stop-color={st.colour} />
				{/each}
			</linearGradient>
		</defs>

		<text class="svg-muted" x={SX} y="22">longer waves, lower energy</text>
		<text class="svg-muted" x={EX} y="22" text-anchor="end">shorter waves, higher energy</text>
		<polyline points={wave} fill="none" stroke={colour ?? 'var(--accent)'} stroke-width="2" />

		{#each bands as b (b.id)}
			<rect x={b.left} y={STRIP_Y} width={Math.max(1, b.right - b.left)} height={STRIP_H} fill={b.fill} fill-opacity={b.id === 'visible' ? 1 : 0.55} />
			{#if marked === b.id}
				<rect x={b.left} y={STRIP_Y - 3} width={Math.max(4, b.right - b.left)} height={STRIP_H + 6} fill="none" stroke="var(--text)" stroke-width="2.5" />
			{/if}
			{#if SHORT[b.id]}
				<text class="svg-label" x={(b.left + b.right) / 2} y={STRIP_Y + STRIP_H / 2 + 5} text-anchor="middle" font-weight={marked === b.id ? 'bold' : 'normal'}>{SHORT[b.id]}</text>
			{/if}
		{/each}
		{#each bands.filter((b) => b.id === 'visible') as v (v.id)}
			<line x1={(v.left + v.right) / 2} y1={STRIP_Y} x2={(v.left + v.right) / 2} y2={STRIP_Y - 14} stroke="var(--muted)" />
			<text class="svg-label" x={(v.left + v.right) / 2} y={STRIP_Y - 18} text-anchor="middle" font-weight={marked === 'visible' ? 'bold' : 'normal'}>Visible</text>
		{/each}

		{#each decades as p (p)}
			<line x1={x(p)} y1={STRIP_Y + STRIP_H} x2={x(p)} y2={STRIP_Y + STRIP_H + (p % 2 === 0 ? 7 : 4)} stroke="var(--axis)" />
			{#if p % 2 === 0}
				<text class="svg-muted" x={x(p)} y={STRIP_Y + STRIP_H + 20} text-anchor="middle">{tenTo(p)}</text>
			{/if}
		{/each}
		<text class="svg-muted" x={EX} y={STRIP_Y + STRIP_H + 36} text-anchor="end">wavelength (m)</text>
		{#each sizes as [p, name] (name)}
			<line x1={x(Number(p))} y1={STRIP_Y + STRIP_H + 44} x2={x(Number(p))} y2={STRIP_Y + STRIP_H + 50} stroke="var(--muted)" />
			<text class="svg-muted" x={x(Number(p))} y={STRIP_Y + STRIP_H + 62} text-anchor="middle">{name}</text>
		{/each}
		<text class="svg-muted" x={SX} y={STRIP_Y + STRIP_H + 36}>about the size of:</text>

		<!-- the visible range, zoomed in -->
		<rect x={ZX(700)} y="272" width={ZX(380) - ZX(700)} height="22" fill="url(#{uid}-vis)" />
		<text class="svg-muted" x={ZX(700)} y="310" text-anchor="middle">700 nm</text>
		<text class="svg-muted" x={ZX(380)} y="310" text-anchor="middle">380 nm</text>
		<text class="svg-muted" x={(ZX(700) + ZX(380)) / 2} y="266" text-anchor="middle">visible light, zoomed in</text>
		{#if band.id === 'visible'}
			<line x1={ZX(nm)} y1="268" x2={ZX(nm)} y2="298" stroke="var(--text)" stroke-width="2.5" />
		{/if}

		<line x1={markX} y1={STRIP_Y - 6} x2={markX} y2={STRIP_Y + STRIP_H + 6} stroke="var(--text)" stroke-width="2.5" />
		<polygon points="{markX - 6},{STRIP_Y - 14} {markX + 6},{STRIP_Y - 14} {markX},{STRIP_Y - 5}" fill="var(--text)" />
	</svg>

	<div class="viz-controls">
		<Slider label="wavelength" min={-LOG_MAX} max={-LOG_MIN} step={0.01} bind:value={s} format={(v) => `${formatNumber(Math.pow(10, -v))} m`} />
	</div>

	<div class="viz-readout">
		<span class="chip"><b>band</b> {band.name}</span>
		<span class="chip"><b>λ</b> {nm >= 1 && nm < 1e4 ? `${formatNumber(nm)} nm` : `${formatNumber(lambda)} m`}</span>
		<span class="chip"><b>f = c/λ</b> {formatNumber(ph.frequency)} Hz</span>
		<span class="chip"><b>E = hc/λ</b> {formatNumber(ph.energyEv)} eV</span>
		{#if colour}
			<span class="chip"><b>colour</b> <span class="swatch" style="background: {colour}"></span></span>
		{/if}
	</div>
</div>

<style>
	.swatch {
		display: inline-block;
		width: 1.6em;
		height: 0.9em;
		vertical-align: middle;
		border-radius: 3px;
		border: 1px solid var(--axis);
	}
</style>
