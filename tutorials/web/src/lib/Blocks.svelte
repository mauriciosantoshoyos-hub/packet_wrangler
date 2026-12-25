<!-- A lesson's blocks, in order (FORMAT.md, "Blocks"). -->
<script>
	import Inline from './Inline.svelte';
	import Visual from './Visual.svelte';
	/** @type {{ blocks: any[] }} */
	let { blocks } = $props();
</script>

{#each blocks as b, i (i)}
	{#if b.t === 'p'}
		<p><Inline text={b.text} /></p>
	{:else if b.t === 'math'}
		<div class="math">{b.text}{#if b.note}<span class="note"><Inline text={b.note} /></span>{/if}</div>
	{:else if b.t === 'list'}
		<ul>{#each b.items as it, j (j)}<li><Inline text={it} /></li>{/each}</ul>
	{:else if b.t === 'steps'}
		<ol>{#each b.items as it, j (j)}<li><Inline text={it} /></li>{/each}</ol>
	{:else if b.t === 'terms'}
		<dl class="terms">{#each b.items as [term, meaning], j (j)}<dt>{term}</dt><dd><Inline text={meaning} /></dd>{/each}</dl>
	{:else if b.t === 'note'}
		<div class="callout"><Inline text={b.text} /></div>
	{:else if b.t === 'visual'}
		<Visual name={b.v} props={b.props} caption={b.caption} />
	{:else if b.t === 'example'}
		<div class="example">
			<div class="ex-head"><span class="ex-tag">Example</span> <Inline text={b.title} /></div>
			<ol>{#each b.items as it, j (j)}<li><Inline text={it} /></li>{/each}</ol>
			{#if b.answer}<div class="ex-answer">→ <Inline text={b.answer} /></div>{/if}
		</div>
	{:else if b.t === 'see'}
		<p class="see">→ <a href="/learn/{b.subject}{b.unit ? '#u-' + b.unit : ''}"><Inline text={b.text} /></a></p>
	{/if}
{/each}
