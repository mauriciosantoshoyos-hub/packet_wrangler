<!-- Moon phases: a top-down Sun–Earth–Moon view (the Moon's sunlit half always faces the Sun) beside the phase as seen from Earth, named, with rough rise and set times. -->
<script>
	import { untrack } from 'svelte';
	import Slider from './Slider.svelte';
	import { formatNumber } from '#lib/expr.js';
	import { moonPhase, clock12, SYNODIC_MONTH } from './skyviz.js';

	/** @type {{ day?: number }} */
	let { day = 7.4 } = $props();

	const uid = $props.id();
	const W = 660;
	const H = 350;
	// top-down panel
	const EX = 250;
	const EY = 170;
	const ORBIT = 110;
	const ER = 17;
	const MR = 10;
	// "as seen from Earth" panel
	const PX = 548;
	const PY = 150;
	const PR = 70;
	const DAYS_PER_SECOND = 2.5;
	const LIT = '#f1eee2';
	const DARK = '#2b303b';

	let age = $state(untrack(() => ((day % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH));
	let south = $state(false);
	let playing = $state(false);
	/** @type {SVGSVGElement | undefined} */
	let svg = $state();

	let ph = $derived(moonPhase(age));
	// Seen from above the north pole the Moon goes anticlockwise; new moon sits between Earth and the Sun (left).
	let moon = $derived({ x: EX + ORBIT * Math.cos(((180 + ph.angleDeg) * Math.PI) / 180), y: EY - ORBIT * Math.sin(((180 + ph.angleDeg) * Math.PI) / 180) });

	/** Outline of the lit part of the Moon's face as seen from the northern hemisphere. */
	let litPath = $derived.by(() => {
		const c = Math.cos((ph.angleDeg * Math.PI) / 180);
		const rx = Math.abs(c) * PR;
		const top = `${PX} ${PY - PR}`;
		const bottom = `${PX} ${PY + PR}`;
		// Waxing: lit limb on the right. The terminator is half an ellipse of width |cos θ|·r.
		return ph.waxing
			? `M ${top} A ${PR} ${PR} 0 0 1 ${bottom} A ${rx} ${PR} 0 0 ${c > 0 ? 0 : 1} ${top} Z`
			: `M ${top} A ${PR} ${PR} 0 0 0 ${bottom} A ${rx} ${PR} 0 0 ${c > 0 ? 1 : 0} ${top} Z`;
	});

	const markers = [
		{ t: 'new', a: 180, dx: -6, dy: 4, anchor: 'end' },
		{ t: 'first quarter', a: 270, dx: 0, dy: 16, anchor: 'middle' },
		{ t: 'full', a: 0, dx: 6, dy: 4, anchor: 'start' },
		{ t: 'last quarter', a: 90, dx: 0, dy: -8, anchor: 'middle' }
	].map((m) => ({ ...m, x: EX + (ORBIT + 18) * Math.cos((m.a * Math.PI) / 180) + m.dx, y: EY - (ORBIT + 18) * Math.sin((m.a * Math.PI) / 180) + m.dy }));

	$effect(() => {
		if (!playing) return;
		let raf = 0;
		let last = performance.now();
		/** @param {number} ms */
		const tick = (ms) => {
			const dt = Math.min(0.05, (ms - last) / 1000);
			last = ms;
			age = (age + dt * DAYS_PER_SECOND) % SYNODIC_MONTH;
			raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	});

	// Drag the Moon around its orbit.
	let dragging = false;
	/** @param {PointerEvent} e */
	const setFromPointer = (e) => {
		const box = /** @type {SVGSVGElement} */ (svg).getBoundingClientRect();
		const x = ((e.clientX - box.left) * W) / box.width;
		const y = ((e.clientY - box.top) * H) / box.height;
		const a = (Math.atan2(-(y - EY), x - EX) * 180) / Math.PI;
		age = ((((a - 180) % 360) + 360) % 360 / 360) * SYNODIC_MONTH;
	};
	/** @param {PointerEvent} e */
	const down = (e) => {
		dragging = true;
		playing = false;
		/** @type {Element} */ (e.currentTarget).setPointerCapture(e.pointerId);
		setFromPointer(e);
	};
	/** @param {PointerEvent} e */
	const move = (e) => dragging && setFromPointer(e);
	/** @param {KeyboardEvent} e */
	const key = (e) => {
		const steps = /** @type {Record<string, number>} */ ({ ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5, PageUp: 3, PageDown: -3 });
		if (!(e.key in steps)) return;
		e.preventDefault();
		age = (((age + steps[e.key]) % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
	};
</script>

<div class="viz-body">
	<svg bind:this={svg} class="viz-svg" viewBox="0 0 {W} {H}" role="img" aria-label="Moon {formatNumber(ph.age, 3)} days after new moon: {ph.name}, {Math.round(ph.fraction * 100)}% lit">
		<defs>
			<marker id="{uid}-ray" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
				<path d="M0 0 L10 5 L0 10 z" fill="#f6c445" />
			</marker>
			<radialGradient id="{uid}-sun" cx="0" cy="0.5" r="1">
				<stop offset="0%" stop-color="#ffd75e" />
				<stop offset="100%" stop-color="#ffd75e" stop-opacity="0" />
			</radialGradient>
		</defs>

		<!-- Sunlight from the left -->
		<rect x="0" y="30" width="46" height={H - 60} fill="url(#{uid}-sun)" />
		{#each [EY - 100, EY - 50, EY + 50, EY + 100] as y (y)}
			<line x1="18" y1={y} x2="96" y2={y} stroke="#f6c445" stroke-width="1.5" marker-end="url(#{uid}-ray)" />
		{/each}
		<text class="svg-muted" x="18" y={EY - 108}>sunlight</text>

		<circle cx={EX} cy={EY} r={ORBIT} fill="none" stroke="var(--axis)" stroke-dasharray="3 5" />
		{#each markers as m (m.t)}
			<text class="svg-muted" x={m.x} y={m.y} text-anchor={m.anchor}>{m.t}</text>
		{/each}
		<text class="svg-muted" x={EX + ORBIT * 0.78} y={EY - ORBIT * 0.78}>orbit ↺</text>

		<!-- Earth: day side faces the Sun -->
		<circle cx={EX} cy={EY} r={ER} fill="#1d3f7a" />
		<path d="M {EX} {EY - ER} A {ER} {ER} 0 0 0 {EX} {EY + ER} Z" fill="#5aa0e6" />
		<text class="svg-label" x={EX} y={EY + ER + 15} text-anchor="middle">Earth</text>
		<line x1={EX} y1={EY} x2={moon.x} y2={moon.y} stroke="var(--muted)" stroke-dasharray="2 3" />

		<!-- Moon: the half facing the Sun is always lit -->
		<g
			role="slider"
			tabindex="0"
			aria-label="Moon's place in its orbit: drag it, or use the arrow keys"
			aria-valuemin={0}
			aria-valuemax={SYNODIC_MONTH}
			aria-valuenow={Math.round(ph.age * 10) / 10}
			aria-valuetext="{formatNumber(ph.age, 3)} days, {ph.name}"
			style="cursor: grab; touch-action: none"
			onpointerdown={down}
			onpointermove={move}
			onpointerup={() => (dragging = false)}
			onpointercancel={() => (dragging = false)}
			onkeydown={key}
		>
			<circle cx={moon.x} cy={moon.y} r={MR + 10} fill="transparent" />
			<circle cx={moon.x} cy={moon.y} r={MR} fill={DARK} stroke="var(--axis)" />
			<path d="M {moon.x} {moon.y - MR} A {MR} {MR} 0 0 0 {moon.x} {moon.y + MR} Z" fill={LIT} />
			<circle class="focus-ring" cx={moon.x} cy={moon.y} r={MR + 5} fill="none" stroke="var(--accent)" stroke-width="2" />
		</g>
		<text class="svg-muted" x={EX} y={H - 6} text-anchor="middle">view from above the North Pole — drag the Moon</text>

		<!-- As seen from Earth -->
		<line x1="430" y1="20" x2="430" y2={H - 20} stroke="var(--grid)" />
		<g transform={south ? `translate(${2 * PX} 0) scale(-1 1)` : undefined}>
			<circle cx={PX} cy={PY} r={PR} fill={DARK} />
			<path d={litPath} fill={LIT} />
			<circle cx={PX} cy={PY} r={PR} fill="none" stroke="var(--axis)" />
		</g>
		<text class="svg-label" x={PX} y={PY + PR + 26} text-anchor="middle" font-size="17" font-weight="700">{ph.name}</text>
		<text class="svg-muted" x={PX} y={PY + PR + 46} text-anchor="middle">{Math.round(ph.fraction * 100)}% lit · {formatNumber(ph.age, 3)} days old</text>
		<text class="svg-muted" x={PX} y="40" text-anchor="middle">as seen from the {south ? 'southern' : 'northern'} hemisphere</text>
	</svg>

	<div class="viz-controls">
		<Slider label="days since new moon" min={0} max={29.5} step={0.1} bind:value={age} />
		<button class="viz-btn" type="button" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play a month'}</button>
		<select class="viz-select" bind:value={south} aria-label="Hemisphere">
			<option value={false}>Northern hemisphere view</option>
			<option value={true}>Southern hemisphere view</option>
		</select>
	</div>

	<div class="viz-readout">
		<span class="chip"><b>phase</b> {ph.name} ({ph.waxing ? 'growing' : 'shrinking'})</span>
		<span class="chip"><b>lit</b> {Math.round(ph.fraction * 100)}%</span>
		<span class="chip"><b>rises</b> ≈ {clock12(ph.riseHour)}</span>
		<span class="chip"><b>highest</b> ≈ {clock12(ph.highestHour)}</span>
		<span class="chip"><b>sets</b> ≈ {clock12(ph.setHour)}</span>
	</div>
	<p class="viz-note">Half the Moon is always sunlit; the phase is how much of that half faces us. It rises about 50 minutes later each day: a first quarter rises around noon, a full moon around sunset. Times are rough (they shift with season and latitude).</p>
</div>

<style>
	.focus-ring {
		opacity: 0;
	}
	g[role='slider']:focus-visible {
		outline: none;
	}
	g[role='slider']:focus-visible .focus-ring {
		opacity: 1;
	}
	.viz-note {
		color: var(--muted);
		font-size: 0.85em;
		margin: 0.4em 0 0;
	}
</style>
