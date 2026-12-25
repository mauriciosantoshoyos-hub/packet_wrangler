// Pure progress logic. Progress is a set of finished lessons, each named by
// its key "subject/unit/lesson", plus the last lesson opened. It lives in the
// browser (see progress.svelte.js): no account is needed (spec: Progress).

/**
 * @typedef {{ done: Readonly<Record<string, number>>, last: string }} Progress
 * @typedef {{ id: string, title: string }} LessonRef
 * @typedef {{ id: string, title: string, track: string, stage: string, summary: string, lessons: LessonRef[] }} UnitOutline
 * @typedef {{ id: string, title: string, icon: string, hue: number, summary: string, exam_count?: number, tracks: { id: string, title: string, from?: string }[], units: UnitOutline[] }} SubjectOutline
 */

/** @type {Progress} */
export const EMPTY = Object.freeze({ done: Object.freeze({}), last: '' });

/**
 * Return the key that names one lesson.
 * @param {string} subject subject id
 * @param {string} unit unit id
 * @param {string} lesson lesson id
 * @returns {string}
 */
export function lessonKey(subject, unit, lesson) {
	return `${subject}/${unit}/${lesson}`;
}

/**
 * Read saved progress, accepting only the expected shape.
 * @param {string | null} raw the saved JSON, or null when nothing is saved
 * @returns {Progress}
 */
export function parseProgress(raw) {
	if (!raw) return EMPTY;
	try {
		const v = JSON.parse(raw);
		const done = v && typeof v.done === 'object' && v.done ? v.done : {};
		const clean = Object.fromEntries(
			Object.entries(done).filter(([k, t]) => typeof k === 'string' && typeof t === 'number')
		);
		return { done: clean, last: typeof v?.last === 'string' ? v.last : '' };
	} catch {
		return EMPTY;
	}
}

/**
 * Return PROGRESS with lesson KEY marked done or not done.
 * @param {Progress} progress the current progress
 * @param {string} key the lesson key
 * @param {boolean} done true to mark it learned, false to unmark
 * @param {number} now the time, in ms, stored with a new mark
 * @returns {Progress}
 */
export function setDone(progress, key, done, now) {
	const next = { ...progress.done };
	if (done) next[key] = progress.done[key] ?? now;
	else delete next[key];
	return { ...progress, done: next };
}

/**
 * Return PROGRESS with KEY as the last lesson opened.
 * @param {Progress} progress
 * @param {string} key
 * @returns {Progress}
 */
export function setLast(progress, key) {
	return progress.last === key ? progress : { ...progress, last: key };
}

/**
 * Return PROGRESS with every mark inside SCOPE removed.
 * @param {Progress} progress
 * @param {string} scope '' for everything, "subject" for one course, or
 *   "subject/unit" for one unit
 * @returns {Progress}
 */
export function resetProgress(progress, scope) {
	if (!scope) return EMPTY;
	const prefix = scope + '/';
	const done = Object.fromEntries(Object.entries(progress.done).filter(([k]) => !k.startsWith(prefix)));
	return { done, last: progress.last.startsWith(prefix) ? '' : progress.last };
}

/**
 * Score exam answers.
 * @param {{ answer: number, unit?: string }[]} questions the exam questions
 * @param {(number | null)[]} picked the choice picked for each question, or null
 * @returns {{ answered: number, right: number, total: number, missedUnits: string[] }}
 *   missedUnits lists, once each and in exam order, the units of wrongly answered questions
 */
export function scoreExam(questions, picked) {
	const answered = picked.filter((p) => p !== null && p !== undefined).length;
	const right = questions.filter((q, i) => picked[i] === q.answer).length;
	const missed = questions.filter((q, i) => picked[i] !== null && picked[i] !== undefined && picked[i] !== q.answer && q.unit);
	return { answered, right, total: questions.length, missedUnits: [...new Set(missed.map((q) => /** @type {string} */ (q.unit)))] };
}

/**
 * Return the indexes 0..N-1 in an order set by RANDOM (a list of numbers in [0, 1)).
 * @param {number} n how many items
 * @param {number[]} random at least n random numbers, from the shell
 * @returns {number[]}
 */
export function shuffledOrder(n, random) {
	return Array.from({ length: n }, (_, i) => i)
		.map((i) => ({ i, r: random[i] ?? 0 }))
		.sort((a, b) => a.r - b.r)
		.map((x) => x.i);
}

/**
 * Count finished and total lessons in UNIT.
 * @param {string} subject the unit's subject id
 * @param {UnitOutline} unit
 * @param {Progress['done']} done
 * @returns {{ done: number, total: number }}
 */
export function unitCount(subject, unit, done) {
	const n = unit.lessons.filter((l) => lessonKey(subject, unit.id, l.id) in done).length;
	return { done: n, total: unit.lessons.length };
}

/**
 * Count finished and total lessons in SUBJECT, optionally in one track only.
 * @param {SubjectOutline} subject
 * @param {Progress['done']} done
 * @param {string} [track] a track id, or undefined for all
 * @returns {{ done: number, total: number }}
 */
export function subjectCount(subject, done, track) {
	return subject.units
		.filter((u) => track === undefined || u.track === track)
		.map((u) => unitCount(subject.id, u, done))
		.reduce((a, b) => ({ done: a.done + b.done, total: a.total + b.total }), { done: 0, total: 0 });
}

/**
 * Return the first unfinished lesson of SUBJECT in learning order (main
 * track first, then each branch), or null when all are done.
 * @param {SubjectOutline} subject
 * @param {Progress['done']} done
 * @returns {{ unit: UnitOutline, lesson: LessonRef } | null}
 */
export function nextLesson(subject, done) {
	const order = subject.tracks.flatMap((t) => subject.units.filter((u) => u.track === t.id));
	for (const unit of order) {
		const lesson = unit.lessons.find((l) => !(lessonKey(subject.id, unit.id, l.id) in done));
		if (lesson) return { unit, lesson };
	}
	return null;
}

/**
 * Return a fraction as a whole percentage.
 * @param {{ done: number, total: number }} c
 * @returns {number} 0 to 100
 */
export function percent(c) {
	return c.total === 0 ? 0 : Math.round((100 * c.done) / c.total);
}

/**
 * Group UNITS of one track into consecutive stages for the course map.
 * @param {UnitOutline[]} units the track's units in order
 * @returns {{ stage: string, units: UnitOutline[] }[]}
 */
export function groupStages(units) {
	return units.reduce((groups, u) => {
		const last = groups[groups.length - 1];
		if (last && last.stage === u.stage) return [...groups.slice(0, -1), { stage: last.stage, units: [...last.units, u] }];
		return [...groups, { stage: u.stage, units: [u] }];
	}, /** @type {{ stage: string, units: UnitOutline[] }[]} */ ([]));
}

/**
 * Split inline text into plain, bold, italic and code runs (FORMAT.md:
 * **bold**, *italic*, `code`). Unmatched markers stay as text.
 * @param {string} text
 * @returns {{ kind: 'text' | 'b' | 'i' | 'code', text: string }[]}
 */
export function inlineRuns(text) {
	const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;
	return text
		.split(re)
		.filter((s) => s !== '')
		.map((s) => {
			if (s.startsWith('`') && s.endsWith('`') && s.length > 2) return { kind: 'code', text: s.slice(1, -1) };
			if (s.startsWith('**') && s.endsWith('**') && s.length > 4) return { kind: 'b', text: s.slice(2, -2) };
			if (s.startsWith('*') && s.endsWith('*') && s.length > 2) return { kind: 'i', text: s.slice(1, -1) };
			return { kind: 'text', text: s };
		});
}
