<!-- An argument as boxes: premises with arrows into the conclusion; doubt a premise to see if the conclusion still follows. -->
<script>
	import { argumentStatus, wrapText } from './lifeviz.js';

	/** @type {{ premises: string[], conclusion: string, form?: string, valid?: boolean }} */
	let { premises, conclusion, form = '', valid = true } = $props();

	const uid = $props.id();
	const LINE = 17;
	const P = { x: 16, w: 330 };
	const K = { x: 404, w: 180 };
	const GAP = 14;
	let TOP = $derived(form ? 40 : 16);

	let list = $derived((Array.isArray(premises) ? premises : []).slice(0, 5));
	/** @type {boolean[]} */
	let doubted = $state([]);
	let flags = $derived(list.map((_, i) => doubted[i] === true));
	let status = $derived(argumentStatus(valid !== false, flags));

	let boxes = $derived.by(() => {
		let y = TOP;
		return list.map((text) => {
			const lines = wrapText(text, 40);
			const h = 16 + lines.length * LINE;
			const box = { y, h, lines };
			y += h + GAP;
			return box;
		});
	});
	let premH = $derived(boxes.length ? boxes[boxes.length - 1].y + boxes[boxes.length - 1].h - TOP : 0);
	let concLines = $derived(wrapText(`∴ ${conclusion ?? ''}`, 21));
	let concH = $derived(16 + concLines.length * LINE);
	let concY = $derived(TOP + Math.max(0, (premH - concH) / 2));
	let height = $derived(Math.max(TOP + premH, concY + concH) + 16);

	const color = { follows: 'var(--ok)', doubted: 'var(--warn)', invalid: 'var(--bad)' };
	const message = {
		follows: 'The conclusion follows: the form is valid and every premise is accepted.',
		doubted: 'No longer guaranteed: a valid form only guarantees the conclusion when every premise is true.',
		invalid: 'Does not follow even if all premises are true: the form itself is invalid.'
	};

	/** @param {number} i */
	const toggle = (i) => {
		doubted = list.map((_, k) => (k === i ? !flags[k] : flags[k]));
	};
	/** @param {KeyboardEvent} e @param {number} i */
	const key = (e, i) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			toggle(i);
		}
	};
</script>

<div class="viz-body">
	<svg class="viz-svg" viewBox="0 0 600 {height}" role="img" aria-label="Argument map: {list.length} premises and a conclusion">
		<defs>
			<marker id="arrow-{uid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
				<path d="M0 0 L10 5 L0 10 Z" fill="var(--axis)" />
			</marker>
		</defs>
		{#if form}
			<text x={P.x} y="24" class="svg-muted">Form: <tspan class="svg-label" font-weight="700">{form}</tspan>{valid === false ? ' (invalid)' : ''}</text>
		{/if}
		{#each boxes as b, i (i)}
			<path
				d="M{P.x + P.w} {b.y + b.h / 2} C{P.x + P.w + 30} {b.y + b.h / 2} {K.x - 30} {concY + concH / 2} {K.x - 2} {concY + concH / 2}"
				fill="none"
				stroke="var(--axis)"
				stroke-width="1.5"
				stroke-dasharray={flags[i] ? '4 4' : ''}
				opacity={flags[i] ? 0.5 : 1}
				marker-end="url(#arrow-{uid})"
			/>
			<g
				class="premise"
				class:doubted={flags[i]}
				role="button"
				tabindex="0"
				aria-pressed={flags[i]}
				aria-label="Premise {i + 1}: {list[i]}{flags[i] ? ' (doubted)' : ''}"
				onclick={() => toggle(i)}
				onkeydown={(e) => key(e, i)}
			>
				<rect x={P.x} y={b.y} width={P.w} height={b.h} rx="8" fill="var(--panel)" stroke={flags[i] ? 'var(--muted)' : 'var(--c1)'} stroke-width="2" stroke-dasharray={flags[i] ? '5 4' : ''} />
				<text x={P.x + 10} y={b.y + 21} class="svg-muted" font-weight="700">P{i + 1}</text>
				{#each b.lines as line, k (k)}
					<text x={P.x + 38} y={b.y + 21 + k * LINE} class={flags[i] ? 'svg-muted struck' : 'svg-label'}>{line}</text>
				{/each}
			</g>
		{/each}
		<rect x={K.x} y={concY} width={K.w} height={concH} rx="8" fill="var(--panel)" stroke={color[status]} stroke-width="2.5" />
		{#each concLines as line, k (k)}
			<text x={K.x + 10} y={concY + 21 + k * LINE} class="svg-label" font-weight="600">{line}</text>
		{/each}
	</svg>
	<div class="viz-controls">
		<button class="viz-btn" onclick={() => (doubted = [])} disabled={!flags.some(Boolean)}>Accept all premises</button>
		<span class="hint">Click a premise to doubt it.</span>
	</div>
	<div class="viz-readout">
		<span class="chip status" style:border-color={color[status]}><b style:color={color[status]}>{status === 'follows' ? 'Follows' : status === 'doubted' ? 'Not guaranteed' : 'Invalid'}</b> {message[status]}</span>
	</div>
</div>

<style>
	.premise {
		cursor: pointer;
	}
	.premise:focus-visible rect,
	.premise:hover rect {
		stroke: var(--accent);
	}
	.premise:focus {
		outline: none;
	}
	.struck {
		text-decoration: line-through;
	}
	.hint {
		color: var(--muted);
		font-size: 0.9em;
	}
</style>
