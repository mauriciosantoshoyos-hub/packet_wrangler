<!-- Type text, see its 32-bit FNV-1a hash as bits; a small change flips about half of them (the avalanche effect). -->
<script>
	import { fnv1a32, hex32, toBits, bitDiff, utf8Bytes } from './csviz.js';

	/** @type {{ text?: string }} */
	let { text = 'hello' } = $props();

	let t = $derived(text);
	let hash = $derived(fnv1a32(t));
	/** @type {{ text: string, hash: number } | null} */
	let prev = $state(null);

	let bits = $derived(toBits(hash, 32));
	let prevBits = $derived(prev ? toBits(prev.hash, 32) : null);
	let flipped = $derived(prev ? bitDiff(prev.hash, hash) : 0);
	let bytes = $derived(utf8Bytes(t));

	/** @param {string} next */
	function change(next) {
		if (next === t) return;
		prev = { text: t, hash };
		t = next;
	}
	/** Change the last character to the next one in Unicode, e.g. hello → hellp. */
	function nudge() {
		if (!t.length) return change('a');
		const chars = Array.from(t);
		const lastCh = chars[chars.length - 1];
		change(chars.slice(0, -1).join('') + String.fromCodePoint((lastCh.codePointAt(0) ?? 96) + 1));
	}

	const CW = 16.5;
	/** @param {number} i */
	const cx = (i) => 22 + i * CW + Math.floor(i / 8) * 8;
</script>

<div class="viz-body">
	<div class="viz-controls">
		<input class="viz-input" value={t} oninput={(e) => change(e.currentTarget.value)} spellcheck="false" aria-label="Text to hash" style="flex: 1; min-width: 10em" />
		<button class="viz-btn" onclick={nudge}>Change last letter</button>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 150" role="img" aria-label="FNV-1a hash {hex32(hash)}{prev ? `, ${flipped} bits changed` : ''}">
		{#if prevBits && prev}
			<text class="svg-muted" x="22" y="18" font-size="12">before: “{prev.text.length > 30 ? prev.text.slice(0, 30) + '…' : prev.text}” = {hex32(prev.hash)}</text>
			{#each prevBits as bit, i (i)}
				<rect x={cx(i)} y="26" width={CW - 3} height="16" rx="2" fill={bit ? 'var(--muted)' : 'var(--bg)'} stroke="var(--grid)" opacity="0.6" />
			{/each}
		{/if}
		<text class="svg-label" x="22" y="66" font-size="13">now: {hex32(hash)}</text>
		{#each bits as bit, i (i)}
			{@const flip = prevBits !== null && prevBits[i] !== bit}
			<rect x={cx(i)} y="74" width={CW - 3} height="30" rx="3" fill={bit ? 'var(--accent)' : 'var(--panel)'} stroke={flip ? 'var(--warn)' : 'var(--axis)'} stroke-width={flip ? 3 : 1} />
			<text x={cx(i) + (CW - 3) / 2} y="89" text-anchor="middle" dominant-baseline="central" font-size="13" fill={bit ? 'var(--bg)' : 'var(--text)'}>{bit}</text>
			{#if flip}<text x={cx(i) + (CW - 3) / 2} y="118" text-anchor="middle" font-size="11" fill="var(--warn)">▴</text>{/if}
		{/each}
		{#each [0, 1, 2, 3] as byte (byte)}
			<text class="svg-muted" x={cx(byte * 8) + 4 * CW - 1.5} y="140" text-anchor="middle" font-size="11">byte {byte + 1}: {hex32(hash).slice(byte * 2, byte * 2 + 2)}</text>
		{/each}
	</svg>

	<div class="viz-readout">
		<span class="chip"><b>Hash</b> 0x{hex32(hash)}</span>
		<span class="chip"><b>Decimal</b> {hash}</span>
		{#if prev}
			<span class="chip" style="color: var(--warn)"><b>Bits flipped</b> {flipped} of 32 ({Math.round((flipped / 32) * 100)}%)</span>
		{:else}
			<span class="chip"><b>Tip</b> change one letter and watch the bits</span>
		{/if}
	</div>
	<div class="viz-readout">
		<span class="chip"><b>UTF-8 bytes</b> {bytes.length ? bytes.slice(0, 16).map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(' ') + (bytes.length > 16 ? ' …' : '') : '(none)'}</span>
		<span class="chip"><b>Per byte</b> h ← (h XOR byte) × 16777619, start 2166136261</span>
	</div>
</div>
