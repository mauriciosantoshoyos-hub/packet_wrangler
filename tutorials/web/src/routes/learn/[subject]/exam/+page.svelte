<!-- A course's final exam: questions from across the course, each marked
     right or wrong at once with the reason; the score and the units to
     review show as you go. Nothing is saved; Reset or Shuffle starts over. -->
<script>
	import { page } from '$app/state';
	import { api } from '#lib/api.js';
	import Inline from '#lib/Inline.svelte';
	import Ring from '#lib/Ring.svelte';
	import { courses, loadCourses, findSubject } from '#lib/courses.svelte.js';
	import { scoreExam, shuffledOrder, percent } from '#lib/progress.js';

	loadCourses();
	let sid = $derived(page.params.subject ?? '');
	let subject = $derived(courses.list ? findSubject(sid) : null);
	/** @type {{ q: string, choices: string[], answer: number, why: string, unit: string, unit_title: string }[]} */
	let questions = $state([]);
	/** @type {number[]} */
	let order = $state([]);
	/** @type {(number | null)[]} */
	let picked = $state([]);
	let error = $state('');
	let loaded = $state(false);

	$effect(() => {
		const id = sid;
		loaded = false;
		api('GET', `/api/exam/${id}`)
			.then((r) => {
				questions = r.questions;
				order = questions.map((_, i) => i);
				picked = questions.map(() => null);
				loaded = true;
			})
			.catch((e) => (error = e.message));
	});

	let score = $derived(scoreExam(questions, picked));
	let finished = $derived(score.total > 0 && score.answered === score.total);
	let unitTitle = $derived(Object.fromEntries(questions.map((q) => [q.unit, q.unit_title])));

	/** @param {number} qi @param {number} ci */
	function pick(qi, ci) {
		if (picked[qi] === null) picked = picked.map((p, i) => (i === qi ? ci : p));
	}
	function reset(shuffle = false) {
		picked = questions.map(() => null);
		order = shuffle ? shuffledOrder(questions.length, questions.map(() => Math.random())) : questions.map((_, i) => i);
		window.scrollTo(0, 0);
	}
</script>

<svelte:head><title>Final exam · {subject?.title ?? 'Tutorials'}</title></svelte:head>

<div class="narrow" style="--h: {subject?.hue ?? 220}">
	<div class="crumbs small"><a href="/learn/{sid}">{subject?.icon ?? ''} {subject?.title ?? 'Course'}</a> <span class="muted">›</span> Final exam</div>
	<h1>Final exam</h1>
	{#if error}
		<p class="error">{error}</p>
	{:else if !loaded}
		<p class="muted">Loading…</p>
	{:else if questions.length === 0}
		<p>This course has no exam yet.</p>
	{:else}
		<div class="bar-row card">
			<Ring value={percent({ done: score.right, total: score.total })} hue={subject?.hue ?? 220} size={56} label="score" />
			<div class="grow">
				<div><strong>{score.right}</strong> right of <strong>{score.answered}</strong> answered · {score.total} questions</div>
				<div class="bar"><span style="width: {percent({ done: score.answered, total: score.total })}%"></span></div>
				<div class="small muted">Answers show at once. Nothing is saved.</div>
			</div>
			<div class="btns">
				<button class="small" onclick={() => reset(false)} disabled={score.answered === 0}>Reset</button>
				<button class="small" onclick={() => reset(true)}>Shuffle</button>
			</div>
		</div>

		{#each order as qi, n (qi)}
			{@const q = questions[qi]}
			{@const done = picked[qi] !== null}
			<div class="question card">
				<div class="q">{n + 1}. <Inline text={q.q} /></div>
				<div class="choices">
					{#each q.choices as c, ci (ci)}
						<button
							class="choice"
							class:right={done && ci === q.answer}
							class:wrong={done && ci === picked[qi] && ci !== q.answer}
							disabled={done && ci !== q.answer && ci !== picked[qi]}
							onclick={() => pick(qi, ci)}
						>{#if done && ci === q.answer}✓ {:else if done && ci === picked[qi]}✗ {/if}<Inline text={c} /></button>
					{/each}
				</div>
				{#if done}
					<div class="why" role="status">
						{picked[qi] === q.answer ? 'Right.' : 'Not quite.'} <Inline text={q.why} />
						{#if q.unit && picked[qi] !== q.answer}<a href="/learn/{sid}#u-{q.unit}">Review {q.unit_title} →</a>{/if}
					</div>
				{/if}
			</div>
		{/each}

		{#if finished}
			<div class="card result">
				<h2>{percent({ done: score.right, total: score.total })}%: {score.right} of {score.total}</h2>
				<p class="muted">
					{score.right === score.total ? 'Perfect. You know this course.' : score.right / score.total >= 0.8 ? 'Strong result.' : 'Worth another look at a few units.'}
				</p>
				{#if score.missedUnits.length}
					<div class="small muted">Review:</div>
					<div class="pills">
						{#each score.missedUnits as u (u)}<a class="pill" href="/learn/{sid}#u-{u}">{unitTitle[u] || u}</a>{/each}
					</div>
				{/if}
				<p><button class="primary" onclick={() => reset(true)}>Try again (shuffled)</button></p>
			</div>
		{/if}
	{/if}
</div>

<style>
	.narrow { max-width: 50rem; margin: 0 auto; }
	.crumbs { margin-bottom: 0.6rem; display: flex; gap: 0.4rem; }
	.bar-row { display: flex; gap: 1rem; align-items: center; margin-bottom: 1rem; position: sticky; top: 3.2rem; z-index: 4; }
	.grow { flex: 1; display: grid; gap: 0.3rem; }
	.btns { display: flex; gap: 0.4rem; }
	.question { margin-bottom: 0.8rem; }
	.result { margin-top: 1rem; border-top: 4px solid hsl(var(--h) 70% 52%); }
	.pills { display: flex; flex-wrap: wrap; gap: 0.3rem; margin: 0.3rem 0 0.8rem; }
</style>
