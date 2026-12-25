<!-- RSA with small primes: from p and q to n, φ(n), e and d, then a message m encrypted and decrypted step by step. -->
<script>
	import Slider from './Slider.svelte';
	import { primesBetween, isPrime, rsaKeys, modPow, gcd, RSA_EXPONENTS } from './csviz.js';

	/** @type {{ p?: number, q?: number, m?: number }} */
	let { p = 61, q = 53, m = 65 } = $props();

	/** @param {number} v the prop value @param {number} d the fallback when it isn't prime */
	const primeOr = (v, d) => (isPrime(Math.round(v)) ? Math.round(v) : d);
	let P = $derived(primeOr(p, 61));
	let Q = $derived(primeOr(q, 53));
	let primes = $derived([...new Set([...primesBetween(11, 97), P, Q])].sort((x, y) => x - y));
	let keys = $derived(rsaKeys(P, Q));
	let M = $derived(Math.min(Math.max(0, Math.round(m)), keys.ok ? keys.n - 1 : 0));

	let c = $derived(keys.ok ? Number(modPow(M, keys.e, keys.n)) : 0);
	let back = $derived(keys.ok ? Number(modPow(c, keys.d, keys.n)) : 0);
	let skipped = $derived(keys.ok ? RSA_EXPONENTS.filter((x) => x < keys.e).map((x) => `${x} (gcd ${gcd(x, keys.phi)})`) : []);
	let kMult = $derived(keys.ok ? (keys.e * keys.d - 1) / keys.phi : 0);
	const int = (/** @type {number} */ v) => String(v);
	const uid = $props.id();
</script>

<div class="viz-body">
	<div class="viz-controls">
		<label class="svg-muted">p
			<select class="viz-select" bind:value={P} aria-label="Prime p">
				{#each primes as x (x)}<option value={x}>{x}</option>{/each}
			</select>
		</label>
		<label class="svg-muted">q
			<select class="viz-select" bind:value={Q} aria-label="Prime q">
				{#each primes as x (x)}<option value={x}>{x}</option>{/each}
			</select>
		</label>
		{#if keys.ok}
			<Slider label="Message m" min={0} max={keys.n - 1} step={1} bind:value={M} format={int} />
		{/if}
	</div>

	{#if !keys.ok}
		<div class="viz-readout"><span class="chip" style="color: var(--bad)"><b>Can't make a key</b> {keys.error}</span></div>
	{:else}
		<svg class="viz-svg" viewBox="0 0 600 150" role="img" aria-label="m = {M} encrypts to c = {c} and decrypts back to {back}">
			<defs>
				<marker id="{uid}-head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
					<path d="M0,0 L10,5 L0,10 Z" fill="var(--muted)" />
				</marker>
			</defs>
			{#each [
				{ x: 10, label: 'message m', v: M, col: 'var(--c1)' },
				{ x: 250, label: 'ciphertext c', v: c, col: 'var(--c2)' },
				{ x: 490, label: 'decrypted', v: back, col: back === M ? 'var(--ok)' : 'var(--bad)' }
			] as box (box.label)}
				<rect x={box.x} y="44" width="100" height="50" rx="8" fill="var(--panel)" stroke={box.col} stroke-width="3" />
				<text class="svg-muted" x={box.x + 50} y="36" font-size="12" text-anchor="middle">{box.label}</text>
				<text class="svg-label" x={box.x + 50} y="70" font-size="20" font-weight="700" text-anchor="middle" dominant-baseline="central">{box.v}</text>
			{/each}
			<line x1="114" y1="69" x2="244" y2="69" stroke="var(--muted)" stroke-width="2" marker-end="url(#{uid}-head)" />
			<line x1="354" y1="69" x2="484" y2="69" stroke="var(--muted)" stroke-width="2" marker-end="url(#{uid}-head)" />
			<text class="svg-label" x="180" y="58" font-size="13" text-anchor="middle">m<tspan dy="-6" font-size="10">e</tspan><tspan dy="6"> mod n</tspan></text>
			<text class="svg-muted" x="180" y="90" font-size="11" text-anchor="middle">public key (n, e)</text>
			<text class="svg-label" x="420" y="58" font-size="13" text-anchor="middle">c<tspan dy="-6" font-size="10">d</tspan><tspan dy="6"> mod n</tspan></text>
			<text class="svg-muted" x="420" y="90" font-size="11" text-anchor="middle">private key d</text>
			<text class="svg-muted" x="300" y="130" font-size="12" text-anchor="middle">Anyone can lock with (n = {keys.n}, e = {keys.e}); only the holder of d = {keys.d} can unlock.</text>
		</svg>

		<table class="viz-table">
			<thead><tr><th>Step</th><th>Rule</th><th>Here</th></tr></thead>
			<tbody>
				<tr><td>1. Modulus</td><td>n = p × q</td><td>{P} × {Q} = <b>{keys.n}</b></td></tr>
				<tr><td>2. Totient</td><td>φ(n) = (p − 1)(q − 1)</td><td>{P - 1} × {Q - 1} = <b>{keys.phi}</b></td></tr>
				<tr>
					<td>3. Public exponent</td><td>smallest of 3, 5, 17, 257, 65537 with gcd(e, φ) = 1</td>
					<td><b>e = {keys.e}</b>{#if skipped.length}<span class="svg-muted"> (skipped {skipped.join(', ')})</span>{/if}</td>
				</tr>
				<tr><td>4. Private exponent</td><td>d = e⁻¹ mod φ (extended Euclid)</td><td><b>d = {keys.d}</b><span class="svg-muted"> — check: {keys.e} × {keys.d} = {kMult} × {keys.phi} + 1</span></td></tr>
				<tr><td>5. Encrypt</td><td>c = m<sup>e</sup> mod n</td><td>{M}<sup>{keys.e}</sup> mod {keys.n} = <b>{c}</b></td></tr>
				<tr><td>6. Decrypt</td><td>m = c<sup>d</sup> mod n</td><td>{c}<sup>{keys.d}</sup> mod {keys.n} = <b style="color: {back === M ? 'var(--ok)' : 'var(--bad)'}">{back}</b>{back === M ? ' ✓' : ''}</td></tr>
			</tbody>
		</table>
		<div class="viz-readout">
			<span class="chip"><b>Public key</b> (n = {keys.n}, e = {keys.e})</span>
			<span class="chip"><b>Private key</b> d = {keys.d}</span>
			<span class="chip"><b>Why it's safe</b> finding d needs φ, which needs p and q: factoring n. Easy for {keys.n}; infeasible for 600-digit n.</span>
		</div>
	{/if}
</div>
