<!-- Home: every course with its progress, and where to pick up. -->
<script>
	import Ring from '#lib/Ring.svelte';
	import { courses, loadCourses, findSubject } from '#lib/courses.svelte.js';
	import { progress, resetAll } from '#lib/progress.svelte.js';
	import { subjectCount, percent, nextLesson } from '#lib/progress.js';

	loadCourses();
	let done = $derived(progress.value.done);
	let totals = $derived(
		(courses.list ?? []).map((s) => subjectCount(s, done)).reduce((a, b) => ({ done: a.done + b.done, total: a.total + b.total }), { done: 0, total: 0 })
	);
	let resume = $derived.by(() => {
		const [sid] = progress.value.last.split('/');
		const s = sid ? findSubject(sid) : null;
		const n = s ? nextLesson(s, done) : null;
		return s && n ? { s, n } : null;
	});
</script>

<div class="hero">
	<div>
		<h1>What do you want to learn?</h1>
		<p class="muted">Ten courses, each from the very basics. No account needed: your progress stays in this browser.</p>
	</div>
	{#if courses.list}
		<div class="overall">
			<div class="small muted">{totals.done} of {totals.total} lessons learned</div>
			<div class="bar" style="width: 14rem"><span style="width: {percent(totals)}%"></span></div>
		</div>
	{/if}
</div>

{#if resume}
	<a class="card resume" href="/learn/{resume.s.id}/{resume.n.unit.id}/{resume.n.lesson.id}" style="--h: {resume.s.hue}">
		<span class="icon">{resume.s.icon}</span>
		<span><span class="small muted">Pick up where you left off · {resume.s.title}</span><br /><strong>{resume.n.lesson.title}</strong> <span class="muted">in {resume.n.unit.title}</span></span>
		<span class="go">Continue →</span>
	</a>
{/if}

{#if courses.error}
	<p class="error">{courses.error} <button onclick={() => loadCourses(true)}>Try again</button></p>
{:else if !courses.list}
	<p class="muted">Loading courses…</p>
{:else}
	<div class="grid">
		{#each courses.list as s (s.id)}
			{@const c = subjectCount(s, done)}
			<a class="card course" href="/learn/{s.id}" style="--h: {s.hue}">
				<div class="top">
					<span class="icon">{s.icon}</span>
					<Ring value={percent(c)} hue={s.hue} size={52} />
				</div>
				<h2>{s.title}</h2>
				<p class="muted small">{s.summary}</p>
				<div class="small muted foot">{s.units.length} units · {c.done}/{c.total} lessons</div>
			</a>
		{/each}
	</div>
{/if}

{#if totals.done > 0}
	<p class="small muted resetall">
		<button class="quiet small" onclick={() => confirm('Clear all your progress in every course? This cannot be undone.') && resetAll('')}>Reset all progress</button>
	</p>
{/if}

<style>
	.resetall { margin-top: 2rem; text-align: center; }
	.hero { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; flex-wrap: wrap; margin-bottom: 1rem; }
	.hero p { margin: 0; }
	.overall { display: grid; gap: 0.3rem; }
	.icon {
		display: inline-grid; place-items: center; width: 2.6rem; height: 2.6rem; border-radius: 12px; font-size: 1.35rem;
		background: hsl(var(--h) 75% 55% / 0.16); color: hsl(var(--h) 70% 45%);
	}
	:global([data-theme='dark']) .icon { color: hsl(var(--h) 80% 70%); }
	.resume { display: flex; align-items: center; gap: 0.9rem; margin-bottom: 1.1rem; color: var(--text); border-left: 5px solid hsl(var(--h) 70% 52%); }
	.resume:hover, .course:hover { text-decoration: none; border-color: hsl(var(--h) 70% 52%); }
	.resume .go { margin-left: auto; color: var(--accent); font-weight: 600; white-space: nowrap; }
	.course { color: var(--text); display: flex; flex-direction: column; gap: 0.3rem; transition: transform 0.15s; border-top: 4px solid hsl(var(--h) 70% 52%); }
	.course:hover { transform: translateY(-2px); }
	.course h2 { margin: 0.2rem 0 0; }
	.course p { margin: 0; flex: 1; }
	.top { display: flex; justify-content: space-between; align-items: center; }
	.foot { margin-top: 0.4rem; }
</style>
