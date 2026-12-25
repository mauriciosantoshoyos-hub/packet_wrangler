<!-- A finite automaton (DFA) drawn as states and arrows, stepping through an input string to accept or reject it. -->
<script>
	import { MACHINES, dfaRun, dfaArrows, curvedArrow } from './structviz.js';

	/** @type {{ machine?: string, input?: string }} */
	let { machine = 'even-ones', input } = $props();

	const KEYS = /** @type {(keyof typeof MACHINES)[]} */ (Object.keys(MACHINES));
	const R = 32;
	const uid = $props.id();

	let key = $derived(/** @type {keyof typeof MACHINES} */ (KEYS.includes(/** @type {any} */ (machine)) ? machine : 'even-ones'));
	let m = $derived(MACHINES[key]);
	let text = $derived(input ?? MACHINES[KEYS.includes(/** @type {any} */ (machine)) ? /** @type {keyof typeof MACHINES} */ (machine) : 'even-ones'].sample);
	let run = $derived(dfaRun(m, text));
	let k = $derived.by(() => (run, 0));
	let playing = $derived.by(() => (run, false));
	let n = $derived(run.symbols.length);
	let done = $derived(run.ok && k >= n);
	let current = $derived(run.states[Math.min(k, run.states.length - 1)]);
	let last = $derived(k > 0 && run.ok ? { from: run.states[k - 1], to: run.states[k], sym: run.symbols[k - 1] } : null);

	let pos = $derived(Object.fromEntries(m.states.map((s) => [s.id, /** @type {[number, number]} */ ([s.x, s.y])])));
	let arrows = $derived(
		dfaArrows(m).map((a) => {
			if (a.from === a.to) {
				const [x, y] = pos[a.from];
				return { ...a, d: `M${x - 14} ${y - R + 3} C${x - 44} ${y - R - 62}, ${x + 44} ${y - R - 62}, ${x + 14} ${y - R + 3}`, label: [x, y - R - 52] };
			}
			const far = Math.hypot(pos[a.to][0] - pos[a.from][0], pos[a.to][1] - pos[a.from][1]) > 250;
			const bend = a.reverse ? 26 : far ? 80 : 0;
			return { ...a, ...curvedArrow(pos[a.from], pos[a.to], bend, R) };
		})
	);
	/** @param {{ from: string, to: string }} a */
	const isLast = (a) => last !== null && last.from === a.from && last.to === a.to;

	/** Change machine and load its sample input. @param {Event} e */
	const pick = (e) => {
		key = /** @type {keyof typeof MACHINES} */ (/** @type {HTMLSelectElement} */ (e.currentTarget).value);
		text = MACHINES[key].sample;
	};
	const step = () => (k = Math.min(k + 1, n));
	const reset = () => ((k = 0), (playing = false));
	const play = () => {
		if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
			k = n;
			return;
		}
		if (done) k = 0;
		playing = !playing;
	};

	$effect(() => {
		if (!playing) return;
		const id = setInterval(() => {
			if (k >= n) playing = false;
			else k += 1;
		}, 650);
		return () => clearInterval(id);
	});

	let cell = $derived(Math.min(30, 560 / Math.max(1, n)));
	let tapeX = $derived(300 - (cell * n) / 2);
	let status = $derived(
		!run.ok
			? run.error
			: done
				? `${run.accepted ? 'Accepted' : 'Rejected'}: ended in ${current}, which is ${run.accepted ? '' : 'not '}an accepting state.`
				: k === 0
					? `Start in ${current}. Press Step or Run.`
					: `Read “${last?.sym}”: ${last?.from} → ${last?.to}.`
	);
</script>

<div class="viz-body">
	<div class="viz-controls">
		<select class="viz-select" value={key} onchange={pick} aria-label="Machine">
			{#each KEYS as id (id)}<option value={id}>{MACHINES[id].name}</option>{/each}
		</select>
		<input class="viz-input" bind:value={text} maxlength="40" aria-label="Input string" placeholder="input, e.g. {m.sample}" spellcheck="false" />
		<button class="viz-btn" onclick={step} disabled={!run.ok || done}>Step</button>
		<button class="viz-btn" onclick={play} disabled={!run.ok}>{playing ? 'Pause' : 'Run'}</button>
		<button class="viz-btn" onclick={reset}>Reset</button>
	</div>

	<svg class="viz-svg" viewBox="0 0 600 310" role="img" aria-label="{m.name} automaton. {status}">
		<defs>
			<marker id="{uid}-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
				<path d="M0 0 L10 5 L0 10 Z" class="head" />
			</marker>
			<marker id="{uid}-h" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
				<path d="M0 0 L10 5 L0 10 Z" class="head hot" />
			</marker>
		</defs>

		{#each arrows as a (a.from + a.to)}
			<path class="arrow" class:hot={isLast(a)} d={a.d} marker-end="url(#{uid}-{isLast(a) ? 'h' : 'a'})" />
			<text class="sym" class:hot={isLast(a)} x={a.label[0]} y={a.label[1]} text-anchor="middle" dominant-baseline="central">{a.symbols.join(', ')}</text>
		{/each}

		<path class="arrow" d="M{pos[m.start][0] - R - 46} {pos[m.start][1]} L{pos[m.start][0] - R - 2} {pos[m.start][1]}" marker-end="url(#{uid}-a)" />
		<text class="svg-muted" x={pos[m.start][0] - R - 48} y={pos[m.start][1] - 8}>start</text>

		{#each m.states as s (s.id)}
			{@const accepting = m.accept.includes(s.id)}
			<g class="state" class:current={current === s.id} class:won={done && current === s.id && run.accepted} class:lost={done && current === s.id && !run.accepted}>
				<circle cx={s.x} cy={s.y} r={R} />
				{#if accepting}<circle cx={s.x} cy={s.y} r={R - 6} class="inner" />{/if}
				<text x={s.x} y={s.y} text-anchor="middle" dominant-baseline="central" font-size="13">{s.label}</text>
			</g>
		{/each}

		{#if n > 0}
			{#each run.symbols as sym, i (i)}
				<rect class="tape" class:used={run.ok && i < k} class:next={run.ok && i === k} class:bad={!run.ok && i === run.symbols.findIndex((x) => !m.alphabet.includes(x))} x={tapeX + i * cell} y="272" width={cell - 2} height="28" rx="4" />
				<text class="svg-label" x={tapeX + i * cell + cell / 2 - 1} y="286" text-anchor="middle" dominant-baseline="central" font-size={Math.min(15, cell * 0.6)}>{sym}</text>
			{/each}
		{:else}
			<text class="svg-muted" x="300" y="290" text-anchor="middle">empty input (ε)</text>
		{/if}
	</svg>

	<p class="desc">{m.description}</p>

	<div class="viz-readout">
		<span class="chip" class:ok={done && run.accepted} class:no={!run.ok || (done && !run.accepted)}><b>{done ? 'Result' : run.ok ? 'Now' : 'Error'}</b> {status}</span>
		<span class="chip"><b>Read</b> {run.ok ? k : 0} / {n}</span>
		<span class="chip"><b>Alphabet</b> {'{'}{m.alphabet.join(', ')}{'}'}</span>
		<span class="chip"><b>Accepting</b> {m.accept.join(', ')} (double circle)</span>
	</div>
</div>

<style>
	.arrow {
		fill: none;
		stroke: var(--axis);
		stroke-width: 2;
	}
	.arrow.hot {
		stroke: var(--warn);
		stroke-width: 3.5;
	}
	.head {
		fill: var(--axis);
	}
	.head.hot {
		fill: var(--warn);
	}
	.sym {
		fill: var(--text);
		font-size: 14px;
		font-weight: 700;
	}
	.sym.hot {
		fill: var(--warn);
	}
	.state circle {
		fill: var(--panel);
		stroke: var(--text);
		stroke-width: 2;
	}
	.state .inner {
		fill: none;
	}
	.state text {
		fill: var(--text);
		font-weight: 700;
	}
	.state.current circle {
		fill: color-mix(in srgb, var(--accent) 22%, var(--panel));
		stroke: var(--accent);
		stroke-width: 3.5;
	}
	.state.current .inner {
		fill: none;
	}
	.state.won circle {
		fill: color-mix(in srgb, var(--ok) 25%, var(--panel));
		stroke: var(--ok);
	}
	.state.lost circle {
		fill: color-mix(in srgb, var(--bad) 20%, var(--panel));
		stroke: var(--bad);
	}
	.state.won .inner,
	.state.lost .inner {
		fill: none;
	}
	.tape {
		fill: var(--panel);
		stroke: var(--axis);
		stroke-width: 1.5;
	}
	.tape.used {
		fill: var(--panel-2);
		stroke: var(--grid);
	}
	.tape.next {
		stroke: var(--accent);
		stroke-width: 3;
	}
	.tape.bad {
		fill: color-mix(in srgb, var(--bad) 25%, var(--panel));
		stroke: var(--bad);
	}
	.desc {
		margin: 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
	.chip.ok {
		background: color-mix(in srgb, var(--ok) 18%, var(--panel-2));
	}
	.chip.no {
		background: color-mix(in srgb, var(--bad) 16%, var(--panel-2));
	}
	@media (prefers-reduced-motion: no-preference) {
		.state circle,
		.arrow {
			transition: fill 0.2s, stroke 0.2s;
		}
	}
</style>
