<!-- A tiny accumulator CPU running a program one phase at a time: fetch, decode, execute, with registers and memory shown. -->
<script>
	import Slider from './Slider.svelte';
	import { CPU_PROGRAMS, cpuInit, cpuStep, disassemble, OPCODE_HELP } from './csviz.js';

	/** @type {{ program?: 'add' | 'countdown' }} */
	let { program = 'add' } = $props();

	let prog = $derived(program in CPU_PROGRAMS ? program : 'add');
	let source = $derived(CPU_PROGRAMS[prog]);
	let cpu = $derived(cpuInit(source));
	let playing = $derived.by(() => (source, false));
	let speed = $state(2);
	let halted = $derived(cpu.phase === 'halted');

	$effect(() => {
		if (!playing) return;
		const id = setInterval(() => {
			if (cpu.phase === 'halted' || cpu.cycles > 200) playing = false;
			else cpu = cpuStep(cpu);
		}, 1000 / speed);
		return () => clearInterval(id);
	});

	/** Finish the current instruction (step until the next execute). */
	function instruction() {
		let s = cpuStep(cpu);
		while (s.phase !== 'execute' && s.phase !== 'halted') s = cpuStep(s);
		cpu = s;
	}

	const PHASES = /** @type {const} */ (['fetch', 'decode', 'execute']);
	let irText = $derived(cpu.ir === null ? '—' : cpu.phase === 'fetch' ? String(cpu.ir) : `${cpu.ir} = ${disassemble(cpu.ir)}`);
	let helpOps = $derived([...new Set(source.mem.slice(0, source.code).map((w) => disassemble(w).split(' ')[0]))]);
</script>

<div class="viz-body">
	<div class="viz-controls">
		<select class="viz-select" bind:value={prog} aria-label="Program">
			{#each Object.entries(CPU_PROGRAMS) as [key, p] (key)}<option value={key}>{p.title}</option>{/each}
		</select>
		<button class="viz-btn" onclick={() => (cpu = cpuStep(cpu))} disabled={halted}>Step phase</button>
		<button class="viz-btn" onclick={instruction} disabled={halted}>Whole instruction</button>
		<button class="viz-btn" onclick={() => (playing = !playing)} disabled={halted && !playing}>{playing ? 'Pause' : 'Run'}</button>
		<button class="viz-btn" onclick={() => ((cpu = cpuInit(source)), (playing = false))}>Reset</button>
		<Slider label="Speed" min={1} max={10} step={1} bind:value={speed} unit="phases/s" format={(v) => String(v)} />
	</div>

	<div class="cpu-grid">
		<svg class="viz-svg" viewBox="0 0 300 330" role="img" aria-label="CPU: PC {cpu.pc}, IR {irText}, ACC {cpu.acc}, phase {cpu.phase}">
			<rect class="chipbox" x="8" y="8" width="284" height="314" rx="12" />
			<text class="svg-label" x="24" y="36" font-size="15" font-weight="700">CPU</text>

			{#each PHASES as ph, i (ph)}
				{@const on = cpu.phase === ph}
				<rect class="phase" class:on x={24 + i * 90} y="52" width="78" height="30" rx="15" />
				<text class="phase-t" class:on x={63 + i * 90} y="67" text-anchor="middle" dominant-baseline="central" font-size="13">{ph[0].toUpperCase() + ph.slice(1)}</text>
				{#if i < 2}<text class="svg-muted" x={107 + i * 90} y="67" text-anchor="middle" dominant-baseline="central" font-size="12">›</text>{/if}
			{/each}

			{#each [
				{ name: 'PC', help: 'program counter: next address', v: String(cpu.pc), hot: cpu.phase === 'fetch' || (cpu.phase === 'execute' && (cpu.op === 'JUMP' || cpu.op === 'JZ')) },
				{ name: 'IR', help: 'instruction register', v: irText, hot: cpu.phase === 'fetch' || cpu.phase === 'decode' },
				{ name: 'ACC', help: 'accumulator', v: String(cpu.acc), hot: cpu.phase === 'execute' && ['LOAD', 'ADD', 'SUB'].includes(cpu.op ?? '') }
			] as reg, i (reg.name)}
				{@const y = 104 + i * 58}
				<text class="svg-label" x="24" y={y + 18} font-size="14" font-weight="700">{reg.name}</text>
				<rect class="reg" class:hot={reg.hot} x="70" y={y} width="206" height="32" rx="6" />
				<text class="reg-t" x="82" y={y + 17} dominant-baseline="central" font-size="15">{reg.v}</text>
				<text class="svg-muted" x="70" y={y + 46} font-size="11">{reg.help}</text>
			{/each}

			<text class="svg-label" x="24" y="290" font-size="14" font-weight="700">Output</text>
			<text class="out-t" x="90" y="290" font-size="16">{cpu.out.length ? cpu.out.join('  ') : '—'}</text>
			{#if halted}<text x="276" y="36" text-anchor="end" font-size="13" fill="var(--bad)" font-weight="700">HALTED</text>{/if}
		</svg>

		<table class="viz-table mem">
			<thead><tr><th></th><th>Addr</th><th>Value</th><th>Meaning</th></tr></thead>
			<tbody>
				{#each cpu.mem as word, i (i)}
					{@const code = i < source.code}
					<tr class:pc={i === cpu.pc && !halted} class:read={i === cpu.read} class:wrote={i === cpu.wrote}>
						<td class="arrow">{i === cpu.pc && !halted ? 'PC ▸' : ''}</td>
						<td>{i}</td>
						<td class="mono">{word}</td>
						<td>
							{#if code}<span class="mono">{disassemble(word)}</span>{:else}<span class="svg-muted">data</span>{/if}
							{#if source.comments[i]}<span class="svg-muted"> · {source.comments[i]}</span>{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>{cpu.phase === 'ready' ? 'Ready' : cpu.phase === 'halted' ? 'Halted' : cpu.phase[0].toUpperCase() + cpu.phase.slice(1)}</b> {cpu.note}</span>
	</div>
	<div class="viz-readout">
		<span class="chip"><b>Instructions run</b> {cpu.cycles}</span>
		{#each helpOps as op (op)}
			<span class="chip"><b>{op}</b> {OPCODE_HELP[/** @type {keyof typeof OPCODE_HELP} */ (op)]}</span>
		{/each}
		<span class="chip"><b>Word</b> opcode × 100 + address</span>
	</div>
</div>

<style>
	.cpu-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 0.75rem;
		align-items: start;
	}
	@media (max-width: 640px) {
		.cpu-grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.chipbox {
		fill: var(--panel);
		stroke: var(--axis);
		stroke-width: 1.5;
	}
	.phase {
		fill: var(--bg);
		stroke: var(--grid);
		stroke-width: 1.5;
	}
	.phase.on {
		fill: var(--accent);
		stroke: var(--accent);
	}
	.phase-t {
		fill: var(--muted);
	}
	.phase-t.on {
		fill: var(--bg);
		font-weight: 700;
	}
	.reg {
		fill: var(--bg);
		stroke: var(--grid);
		stroke-width: 1.5;
	}
	.reg.hot {
		stroke: var(--warn);
		stroke-width: 3;
	}
	.reg-t,
	.out-t {
		fill: var(--text);
		font-family: ui-monospace, monospace;
		font-weight: 600;
	}
	.mono {
		font-family: ui-monospace, monospace;
	}
	.mem td.arrow {
		color: var(--accent);
		font-weight: 700;
		white-space: nowrap;
		width: 3.5em;
	}
	.mem tr.pc td {
		background: color-mix(in srgb, var(--accent) 14%, transparent);
	}
	.mem tr.read td {
		background: color-mix(in srgb, var(--c2) 26%, transparent);
	}
	.mem tr.wrote td {
		background: color-mix(in srgb, var(--warn) 30%, transparent);
	}
</style>
