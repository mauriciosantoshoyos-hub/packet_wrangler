<!-- A row of clickable bits with place values, read as decimal, hex and (optionally) two's complement. -->
<script>
	import { clampBits, wrapUnsigned, toBits, toSigned, flipBit, toHex } from './csviz.js';

	/** @type {{ bits?: number, value?: number, signed?: boolean }} */
	let { bits = 8, value = 0, signed = false } = $props();

	const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
	/** @param {number} k */
	const sup = (k) => Array.from(String(k), (d) => SUP[Number(d)]).join('');

	let n = $derived(clampBits(bits));
	let v = $derived(wrapUnsigned(value, clampBits(bits)));
	let twos = $derived(signed);
	let row = $derived(toBits(v, n));
	let signedValue = $derived(toSigned(v, n));

	const W = 600;
	let cell = $derived(Math.min(64, 560 / n));
	let x0 = $derived((W - cell * n) / 2);
	let font = $derived(Math.max(9, Math.min(26, cell * 0.45)));

	/** Place value of bit I (0 = leftmost), negative for the sign bit in two's complement. */
	let places = $derived(row.map((_, i) => (twos && i === 0 ? -1 : 1) * 2 ** (n - 1 - i)));
	/** @param {number} i */
	const placeLabel = (i) => {
		const k = n - 1 - i;
		const neg = twos && i === 0 ? '−' : '';
		return n <= 10 ? `${neg}${2 ** k}` : `${neg}2${sup(k)}`;
	};
	let sumText = $derived.by(() => {
		const parts = places.filter((_, i) => row[i]);
		if (!parts.length) return '0';
		const total = parts.reduce((a, b) => a + b, 0);
		const terms = parts.map((p, i) => (i === 0 ? (p < 0 ? `−${-p}` : `${p}`) : p < 0 ? ` − ${-p}` : ` + ${p}`)).join('');
		return parts.length === 1 ? terms : `${terms} = ${total}`;
	});

	/** @param {number} i */
	const toggle = (i) => (v = flipBit(v, n, i));
	/** @param {number} d */
	const add = (d) => (v = wrapUnsigned(v + d, n));
	/** @param {() => void} fn @returns {(e: KeyboardEvent) => void} */
	const keys = (fn) => (e) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			fn();
		}
	};
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 600 170" role="img" aria-label="{n} bits: {row.join('')}, value {v}">
		<text class="svg-muted" x={x0} y="22" font-size="12">place value</text>
		{#each row as bit, i (i)}
			{@const x = x0 + i * cell}
			<g
				class="bit"
				class:on={bit === 1}
				role="button"
				tabindex="0"
				aria-label="bit worth {placeLabel(i)}: {bit}. Click to flip"
				onclick={() => toggle(i)}
				onkeydown={keys(() => toggle(i))}
			>
				<rect x={x + 2} y="36" width={cell - 4} height={cell * 1.1} rx="6" />
				<text class="bit-digit" x={x + cell / 2} y={36 + cell * 0.55} font-size={font * 1.3} text-anchor="middle" dominant-baseline="central">{bit}</text>
			</g>
			<text class="svg-muted" x={x + cell / 2} y={36 + cell * 1.1 + 18} font-size={Math.max(8, Math.min(13, cell * 0.28))} text-anchor="middle">{placeLabel(i)}</text>
		{/each}
		<text class="svg-label" x="300" y="160" font-size="15" text-anchor="middle">{sumText}</text>
	</svg>

	<div class="viz-controls">
		<button class="viz-btn" onclick={() => add(-1)}>− 1</button>
		<button class="viz-btn" onclick={() => add(1)}>+ 1</button>
		<button class="viz-btn" onclick={() => (v = 0)}>Clear</button>
		<button class="viz-btn" onclick={() => (v = 2 ** n - 1)}>All ones</button>
		<button class="viz-btn" aria-pressed={twos} onclick={() => (twos = !twos)}>Two's complement: {twos ? 'on' : 'off'}</button>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>Binary</b> {row.join('')}</span>
		<span class="chip"><b>Decimal</b> {v}</span>
		<span class="chip"><b>Hex</b> 0x{toHex(v, n)}</span>
		{#if twos}<span class="chip"><b>Signed</b> {signedValue}</span>{/if}
		<span class="chip"><b>Range</b> {twos ? `${-(2 ** (n - 1))} to ${2 ** (n - 1) - 1}` : `0 to ${2 ** n - 1}`}</span>
	</div>
</div>

<style>
	.bit {
		cursor: pointer;
	}
	.bit rect {
		fill: var(--panel);
		stroke: var(--axis);
		stroke-width: 1.5;
	}
	.bit.on rect {
		fill: var(--accent);
		stroke: var(--accent);
	}
	.bit-digit {
		fill: var(--text);
		font-family: ui-monospace, monospace;
		font-weight: 600;
	}
	.bit.on .bit-digit {
		fill: var(--bg);
	}
	.bit:focus-visible rect {
		stroke: var(--warn);
		stroke-width: 3;
	}
	.bit:focus {
		outline: none;
	}
</style>
