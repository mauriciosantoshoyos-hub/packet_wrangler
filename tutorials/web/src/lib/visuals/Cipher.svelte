<!-- Caesar or Vigenère cipher on typed text, with letter-frequency bars against English and a Caesar cracker. -->
<script>
	import Slider from './Slider.svelte';
	import { caesar, vigenere, letterCounts, percentages, crackCaesar, ENGLISH_FREQ } from './csviz.js';

	/** @type {{ mode?: 'caesar' | 'vigenere', text?: string, shift?: number, key?: string }} */
	let {
		mode = 'caesar',
		text = 'Meet me by the old oak tree at noon. Bring the map and tell nobody where we are going.',
		shift = 3,
		key = 'KEY'
	} = $props();

	let m = $derived(mode === 'vigenere' ? 'vigenere' : 'caesar');
	let plain = $derived(text);
	let k = $derived(Math.round(shift));
	let vkey = $derived(key);
	let cracking = $state(false);
	const uid = $props.id();

	let cipher = $derived(m === 'caesar' ? caesar(plain, k) : vigenere(plain, vkey));
	let pf = $derived(percentages(letterCounts(plain)));
	let cf = $derived(percentages(letterCounts(cipher)));
	let crack = $derived(cracking && m === 'caesar' ? crackCaesar(cipher) : null);
	let keyLetters = $derived(Array.from(vkey.toUpperCase()).filter((c) => c >= 'A' && c <= 'Z'));

	const ABC = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
	const X0 = 30;
	const GW = 21.5;
	const BASE = 190;
	let top = $derived(Math.max(13, ...pf, ...cf));
	/** @param {number} pct */
	const bh = (pct) => (pct / top) * 150;

	/** Up to 30 letters of plaintext lined up with their key letter and cipher letter. */
	let aligned = $derived.by(() => {
		if (!keyLetters.length) return [];
		const out = [];
		let i = 0;
		for (const ch of plain) {
			if (out.length >= 30) break;
			if (!/[A-Za-z]/.test(ch)) continue;
			const kk = keyLetters[i % keyLetters.length];
			out.push({ p: ch.toUpperCase(), k: kk, c: vigenere(ch, kk).toUpperCase() });
			i++;
		}
		return out;
	});
	let worstScore = $derived(crack ? Math.max(...crack.scores) : 1);
</script>

<div class="viz-body">
	<div class="viz-controls">
		<select class="viz-select" bind:value={m} aria-label="Cipher">
			<option value="caesar">Caesar (one shift)</option>
			<option value="vigenere">Vigenère (keyword)</option>
		</select>
		{#if m === 'caesar'}
			<Slider label="Shift" min={0} max={25} step={1} bind:value={k} format={(v) => String(v)} />
			<button class="viz-btn" onclick={() => (cracking = !cracking)}>{cracking ? 'Hide crack' : 'Crack it'}</button>
		{:else}
			<label class="svg-muted">Key <input class="viz-input" bind:value={vkey} spellcheck="false" style="width: 8em" /></label>
		{/if}
	</div>

	<label class="svg-muted" for="{uid}-plain">Plaintext</label>
	<textarea id="{uid}-plain" class="viz-input cipher-text" rows="2" bind:value={plain} spellcheck="false"></textarea>
	<div class="svg-muted">Ciphertext</div>
	<div class="cipher-out">{cipher}</div>

	{#if m === 'caesar'}
		<svg class="viz-svg" viewBox="0 0 600 62" role="img" aria-label="Alphabet shifted by {k}">
			{#each ABC as ch, i (ch)}
				<text class="svg-muted" x={X0 + i * GW + GW / 2} y="18" text-anchor="middle" font-size="13">{ch}</text>
				<text class="svg-muted" x={X0 + i * GW + GW / 2} y="33" text-anchor="middle" font-size="10">↓</text>
				<text class="svg-label" x={X0 + i * GW + GW / 2} y="52" text-anchor="middle" font-size="14" font-weight="700">{ABC[(i + k) % 26]}</text>
			{/each}
		</svg>
	{:else if aligned.length}
		<svg class="viz-svg" viewBox="0 0 600 70" role="img" aria-label="Plaintext letters, key letters and cipher letters lined up">
			{#each ['plain', 'key', 'cipher'] as row, r (row)}
				<text class="svg-muted" x="0" y={18 + r * 22} font-size="11">{row}</text>
			{/each}
			{#each aligned as a, i (i)}
				{@const x = 52 + i * 18.2}
				<text class="svg-label" x={x} y="18" text-anchor="middle" font-size="13">{a.p}</text>
				<text x={x} y="40" text-anchor="middle" font-size="13" fill="var(--c3)">{a.k}</text>
				<text class="svg-label" x={x} y="62" text-anchor="middle" font-size="13" font-weight="700">{a.c}</text>
			{/each}
		</svg>
	{/if}

	<svg class="viz-svg" viewBox="0 0 600 220" role="img" aria-label="Letter frequencies of plaintext and ciphertext">
		<rect x="30" y="8" width="11" height="11" fill="var(--c1)" />
		<text class="svg-label" x="46" y="18" font-size="12">plaintext</text>
		<rect x="120" y="8" width="11" height="11" fill="var(--c2)" />
		<text class="svg-label" x="136" y="18" font-size="12">ciphertext</text>
		<rect x="220" y="8" width="11" height="11" fill="var(--grid)" />
		<text class="svg-label" x="236" y="18" font-size="12">typical English</text>
		<text class="svg-muted" x="570" y="18" font-size="11" text-anchor="end">% of letters</text>
		{#each ABC as ch, i (ch)}
			{@const x = X0 + i * GW}
			<rect x={x + 1} y={BASE - bh(ENGLISH_FREQ[i])} width={GW - 2} height={bh(ENGLISH_FREQ[i])} fill="var(--grid)" opacity="0.7" />
			<rect x={x + 3} y={BASE - bh(pf[i])} width={(GW - 6) / 2} height={bh(pf[i])} fill="var(--c1)" />
			<rect x={x + 3 + (GW - 6) / 2} y={BASE - bh(cf[i])} width={(GW - 6) / 2} height={bh(cf[i])} fill="var(--c2)" />
			<text class="svg-muted" x={x + GW / 2} y={BASE + 15} text-anchor="middle" font-size="11">{ch}</text>
		{/each}
		<line x1={X0} x2={X0 + 26 * GW} y1={BASE} y2={BASE} stroke="var(--axis)" />
	</svg>

	{#if crack}
		<svg class="viz-svg" viewBox="0 0 600 130" role="img" aria-label="Chi-squared score for each of the 26 shifts; best is {crack.shift}">
			<text class="svg-label" x="30" y="16" font-size="12">Try every shift: χ² against English (lower = more English-like)</text>
			{#each crack.scores as s, i (i)}
				{@const x = X0 + i * GW}
				{@const h = Math.max(1, (s / worstScore) * 80)}
				<rect x={x + 3} y={105 - h} width={GW - 6} height={h} fill={i === crack.shift ? 'var(--ok)' : 'var(--muted)'} opacity={i === crack.shift ? 1 : 0.45} />
				<text class={i === crack.shift ? 'svg-label' : 'svg-muted'} x={x + GW / 2} y="120" text-anchor="middle" font-size="10">{i}</text>
			{/each}
		</svg>
	{/if}

	<div class="viz-readout">
		{#if m === 'caesar'}
			<span class="chip"><b>Rule</b> each letter moves {k} place{k === 1 ? '' : 's'} on</span>
		{:else}
			<span class="chip"><b>Key</b> {keyLetters.join('') || '(no letters: nothing changes)'}</span>
			<span class="chip"><b>Shifts</b> {keyLetters.map((c) => c.charCodeAt(0) - 65).join(', ') || '—'}</span>
		{/if}
		{#if crack}
			<span class="chip" style="color: var(--ok)"><b>Best guess</b> shift {crack.shift}{crack.shift === k ? ' ✓' : ''}</span>
		{/if}
	</div>
	{#if crack}<div class="viz-readout"><span class="chip"><b>Decrypted</b> {crack.plaintext}</span></div>{/if}
</div>

<style>
	.cipher-text {
		width: 100%;
		box-sizing: border-box;
		font-family: ui-monospace, monospace;
		resize: vertical;
	}
	.cipher-out {
		font-family: ui-monospace, monospace;
		padding: 0.5rem 0.6rem;
		border: 1px solid var(--grid);
		border-radius: 6px;
		background: var(--panel);
		color: var(--text);
		word-break: break-word;
		white-space: pre-wrap;
		margin-bottom: 0.5rem;
	}
</style>
