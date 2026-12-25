<!-- Diffie–Hellman key exchange with small numbers, beside the paint-mixing picture of why it works. -->
<script>
	import Slider from './Slider.svelte';
	import { primesBetween, isPrime, isPrimitiveRoot, diffieHellman } from './csviz.js';
	import { clamp } from './scale.js';

	/** @type {{ p?: number, g?: number }} */
	let { p = 23, g = 5 } = $props();

	let P = $derived(isPrime(Math.round(p)) && p >= 5 ? Math.round(p) : 23);
	let primes = $derived([...new Set([...primesBetween(5, 101), P])].sort((x, y) => x - y));
	let G = $derived(clamp(Math.round(g), 2, P - 1));
	let a = $derived(Math.min(6, P - 2));
	let b = $derived(Math.min(15, P - 2));

	let dh = $derived(diffieHellman(P, G, a, b));
	let root = $derived(isPrimitiveRoot(G, P));
	const int = (/** @type {number} */ v) => String(v);
	const uid = $props.id();

	// Paint: the public colour, each secret colour, and their mixes.
	const COMMON = 'var(--c3)';
	const SA = 'var(--c1)';
	const SB = 'var(--c2)';
	const MIX_A = `color-mix(in oklab, ${COMMON}, ${SA})`;
	const MIX_B = `color-mix(in oklab, ${COMMON}, ${SB})`;
	const SHARED_A = `color-mix(in oklab, ${MIX_B} 67%, ${SA})`;
	const SHARED_B = `color-mix(in oklab, ${MIX_A} 67%, ${SB})`;

	const AX = 30;
	const MX = 300;
	const BX = 400;
</script>

<div class="viz-body">
	<div class="viz-controls">
		<label class="svg-muted">Prime p
			<select class="viz-select" bind:value={P} aria-label="Prime p">
				{#each primes as q (q)}<option value={q}>{q}</option>{/each}
			</select>
		</label>
		<Slider label="Base g" min={2} max={P - 1} step={1} bind:value={G} format={int} />
		<Slider label="Alice's secret a" min={1} max={P - 2} step={1} bind:value={a} format={int} />
		<Slider label="Bob's secret b" min={1} max={P - 2} step={1} bind:value={b} format={int} />
	</div>

	<svg class="viz-svg" viewBox="0 0 600 330" role="img" aria-label="Alice sends {dh.A}, Bob sends {dh.B}, both get the shared secret {dh.sAlice}">
		<rect x="200" y="6" width="200" height="318" rx="10" fill="color-mix(in srgb, var(--grid) 35%, transparent)" />
		<text class="svg-label" x={AX} y="28" font-size="16" font-weight="700">Alice</text>
		<text class="svg-label" x={MX} y="28" font-size="14" font-weight="700" text-anchor="middle">Public: everyone sees</text>
		<text class="svg-label" x="570" y="28" font-size="16" font-weight="700" text-anchor="end">Bob</text>

		<!-- Public numbers -->
		<circle cx="232" cy="66" r="11" fill={COMMON} />
		<text class="svg-label" x="250" y="71" font-size="15">p = {P}, g = {G}</text>

		<!-- Secrets -->
		<circle cx={AX + 11} cy="120" r="11" fill={SA} />
		<text class="svg-label" x={AX + 30} y="125" font-size="15">secret a = {a}</text>
		<circle cx={BX + 11} cy="120" r="11" fill={SB} />
		<text class="svg-label" x={BX + 30} y="125" font-size="15">secret b = {b}</text>
		<text class="svg-muted" x={MX} y="125" font-size="12" text-anchor="middle">secrets are never sent</text>

		<!-- Public values -->
		<circle cx={AX + 11} cy="180" r="11" fill={MIX_A} />
		<text class="svg-label" x={AX + 30} y="177" font-size="14">A = g<tspan dy="-6" font-size="10">a</tspan><tspan dy="6"> mod p</tspan></text>
		<text class="svg-muted" x={AX + 30} y="195" font-size="12">{G}<tspan dy="-5" font-size="9">{a}</tspan><tspan dy="5"> mod {P} = {dh.A}</tspan></text>
		<circle cx={BX + 11} cy="180" r="11" fill={MIX_B} />
		<text class="svg-label" x={BX + 30} y="177" font-size="14">B = g<tspan dy="-6" font-size="10">b</tspan><tspan dy="6"> mod p</tspan></text>
		<text class="svg-muted" x={BX + 30} y="195" font-size="12">{G}<tspan dy="-5" font-size="9">{b}</tspan><tspan dy="5"> mod {P} = {dh.B}</tspan></text>

		<circle cx={MX - 50} cy="150" r="9" fill={MIX_A} />
		<text class="svg-label" x={MX - 34} y="155" font-size="14">A = {dh.A}</text>
		<line class="arrow" x1="210" y1="166" x2="390" y2="166" marker-end="url(#{uid}-head)" />
		<circle cx={MX - 50} cy="200" r="9" fill={MIX_B} />
		<text class="svg-label" x={MX - 34} y="205" font-size="14">B = {dh.B}</text>
		<line class="arrow" x1="390" y1="216" x2="210" y2="216" marker-end="url(#{uid}-head)" />

		<!-- Shared secret -->
		<circle cx={AX + 11} cy="262" r="13" fill={SHARED_A} />
		<text class="svg-label" x={AX + 30} y="259" font-size="14">s = B<tspan dy="-6" font-size="10">a</tspan><tspan dy="6"> mod p</tspan></text>
		<text class="svg-muted" x={AX + 30} y="277" font-size="12">{dh.B}<tspan dy="-5" font-size="9">{a}</tspan><tspan dy="5"> mod {P} = </tspan><tspan font-weight="700" fill="var(--ok)">{dh.sAlice}</tspan></text>
		<circle cx={BX + 11} cy="262" r="13" fill={SHARED_B} />
		<text class="svg-label" x={BX + 30} y="259" font-size="14">s = A<tspan dy="-6" font-size="10">b</tspan><tspan dy="6"> mod p</tspan></text>
		<text class="svg-muted" x={BX + 30} y="277" font-size="12">{dh.A}<tspan dy="-5" font-size="9">{b}</tspan><tspan dy="5"> mod {P} = </tspan><tspan font-weight="700" fill="var(--ok)">{dh.sBob}</tspan></text>
		<text class="svg-muted" x={MX} y="267" font-size="12" text-anchor="middle">s is never sent</text>

		<text class="svg-muted" x={MX} y="312" font-size="11" text-anchor="middle">Paint: mixing is easy, un-mixing is hard</text>
		<defs>
			<marker id="{uid}-head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
				<path d="M0,0 L10,5 L0,10 Z" fill="var(--muted)" />
			</marker>
		</defs>
	</svg>

	<div class="viz-readout">
		<span class="chip" style="color: var(--ok)"><b>Shared secret</b> {dh.sAlice}{dh.sAlice === dh.sBob ? ' — both sides agree' : ''}</span>
		<span class="chip" style={root ? '' : 'color: var(--warn)'}><b>g = {G}</b> {root ? `is a primitive root mod ${P}: its powers reach every value 1…${P - 1}` : `is not a primitive root mod ${P}: its powers miss some values, so secrets are easier to guess`}</span>
		<span class="chip"><b>An eavesdropper</b> sees p, g, A and B, and must find a from A = g<sup>a</sup> mod p: easy here, hopeless with 600-digit primes</span>
	</div>
</div>

<style>
	.arrow {
		stroke: var(--muted);
		stroke-width: 1.5;
		stroke-dasharray: 5 4;
	}
</style>
