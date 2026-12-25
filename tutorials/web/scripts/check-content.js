// Check lesson files against content/FORMAT.md and the visual catalog.
// Usage: node scripts/check-content.js [../content/subjects/NAME.json ...]
// With no arguments it checks every subject file. Exits 1 on any problem.
// The server checks the same rules on API writes (internal Go validation);
// this script is the quick check while writing content.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '../src/lib/expr.js';

const here = dirname(fileURLToPath(import.meta.url));
const contentDir = join(here, '..', '..', 'content');
const catalog = JSON.parse(readFileSync(join(contentDir, 'visuals.json'), 'utf8'));
const ID = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])$/;
const BLOCKS = {
	p: ['text'], math: ['text', 'note'], list: ['items'], steps: ['items'], terms: ['items'],
	note: ['text'], visual: ['v', 'props', 'caption'], see: ['subject', 'unit', 'text'],
	example: ['title', 'items', 'answer']
};

/**
 * Return every problem found in one subject.
 * @param {any} s the parsed subject file
 * @param {string} file its name, for messages
 * @returns {string[]}
 */
export function checkSubject(s, file) {
	const out = [];
	const at = (/** @type {string} */ w, /** @type {string} */ m) => out.push(`${file}: ${w}: ${m}`);
	if (!ID.test(s.id ?? '')) at('subject', 'bad id');
	for (const k of ['title', 'icon', 'summary']) if (typeof s[k] !== 'string' || !s[k]) at('subject', `missing ${k}`);
	if (!Number.isInteger(s.hue) || s.hue < 0 || s.hue > 359) at('subject', 'hue must be 0..359');
	const tracks = new Set((s.tracks ?? []).map((/** @type {any} */ t) => t.id));
	if (!s.tracks?.length || s.tracks[0].from) at('subject', 'first track must exist and have no from');
	const unitIds = new Set();
	for (const u of s.units ?? []) {
		const w = `unit ${u.id}`;
		if (!ID.test(u.id ?? '')) at(w, 'bad id');
		if (unitIds.has(u.id)) at(w, 'duplicate id');
		unitIds.add(u.id);
		if (!tracks.has(u.track)) at(w, `unknown track ${u.track}`);
		if (!u.title || !u.summary) at(w, 'missing title or summary');
		const lessonIds = new Set();
		if (!u.lessons?.length) at(w, 'no lessons');
		for (const l of u.lessons ?? []) {
			const lw = `${w} lesson ${l.id}`;
			if (!ID.test(l.id ?? '') || lessonIds.has(l.id)) at(lw, 'bad or duplicate id');
			lessonIds.add(l.id);
			if (!l.title) at(lw, 'missing title');
			if (!l.blocks?.length) at(lw, 'no blocks');
			(l.blocks ?? []).forEach((/** @type {any} */ b, /** @type {number} */ i) => checkBlock(b, (m) => at(`${lw} block ${i}`, m)));
			const q = l.quiz ?? [];
			if (q.length < 2 || q.length > 5) at(lw, 'quiz needs 2 to 5 questions');
			q.forEach((/** @type {any} */ x, /** @type {number} */ i) => {
				if (!x.q || !x.why) at(`${lw} q${i}`, 'missing q or why');
				if (!Array.isArray(x.choices) || x.choices.length < 2 || x.choices.length > 5) at(`${lw} q${i}`, '2 to 5 choices');
				else if (!Number.isInteger(x.answer) || x.answer < 0 || x.answer >= x.choices.length) at(`${lw} q${i}`, 'answer out of range');
				else if (new Set(x.choices).size !== x.choices.length) at(`${lw} q${i}`, 'duplicate choices');
			});
		}
	}
	for (const t of s.tracks ?? []) if (t.from && !unitIds.has(t.from)) at(`track ${t.id}`, `from names unknown unit ${t.from}`);
	const exam = s.exam ?? [];
	if (exam.length && (exam.length < 10 || exam.length > 40)) at('exam', 'needs 10 to 40 questions');
	exam.forEach((/** @type {any} */ x, /** @type {number} */ i) => {
		const w = `exam q${i}`;
		if (!x.q || !x.why) at(w, 'missing q or why');
		if (x.unit !== undefined && !unitIds.has(x.unit)) at(w, `unknown unit ${x.unit}`);
		for (const k of Object.keys(x)) if (!['q', 'choices', 'answer', 'why', 'unit'].includes(k)) at(w, `unknown field ${k}`);
		if (!Array.isArray(x.choices) || x.choices.length < 2 || x.choices.length > 5) at(w, '2 to 5 choices');
		else if (!Number.isInteger(x.answer) || x.answer < 0 || x.answer >= x.choices.length) at(w, 'answer out of range');
		else if (new Set(x.choices).size !== x.choices.length) at(w, 'duplicate choices');
	});
	return out;
}

/**
 * Report problems in one block through AT.
 * @param {any} b the block
 * @param {(m: string) => void} at reports a problem
 */
function checkBlock(b, at) {
	const allowed = BLOCKS[/** @type {keyof typeof BLOCKS} */ (b.t)];
	if (!allowed) return at(`unknown block type ${b.t}`);
	for (const k of Object.keys(b)) if (k !== 't' && !allowed.includes(k)) at(`unknown field ${k}`);
	if (['list', 'steps', 'terms', 'example'].includes(b.t) && !b.items?.length) at('empty items');
	if (b.t === 'example' && !b.title) at('an example needs a title');
	if (b.t === 'terms' && !b.items.every((/** @type {any} */ p) => Array.isArray(p) && p.length === 2)) at('terms are [term, meaning] pairs');
	if (b.t === 'visual') {
		const meta = catalog[b.v];
		if (!meta) return at(`unknown visual ${b.v}`);
		for (const k of Object.keys(b.props ?? {})) if (!(k in meta.props)) at(`${b.v} has no prop ${k}`);
		for (const [k, d] of Object.entries(meta.props)) if (String(d).startsWith('required') && !(k in (b.props ?? {}))) at(`${b.v} needs ${k}`);
		for (const e of exprsOf(b.props ?? {}, meta.exprProps ?? [])) {
			const p = parse(e);
			if (!p.ok) at(`${b.v} expression "${e}": ${p.error}`);
		}
	}
}

/**
 * Return the expression strings in PROPS named by PATHS ("fns[].expr" style).
 * @param {any} props
 * @param {string[]} paths
 * @returns {string[]}
 */
function exprsOf(props, paths) {
	return paths.flatMap((p) => {
		const m = p.match(/^(\w+)\[\]\.(\w+)$/);
		if (m) return (props[m[1]] ?? []).map((/** @type {any} */ x) => x[m[2]]).filter(Boolean);
		return props[p] ? [props[p]] : [];
	});
}

const files = process.argv.slice(2).length
	? process.argv.slice(2)
	: readdirSync(join(contentDir, 'subjects')).filter((f) => f.endsWith('.json')).map((f) => join(contentDir, 'subjects', f));
let problems = [];
let lessons = 0;
for (const f of files) {
	try {
		const s = JSON.parse(readFileSync(f, 'utf8'));
		problems = problems.concat(checkSubject(s, f));
		lessons += (s.units ?? []).reduce((n, /** @type {any} */ u) => n + (u.lessons?.length ?? 0), 0);
	} catch (err) {
		problems.push(`${f}: ${/** @type {Error} */ (err).message}`);
	}
}
problems.forEach((p) => console.error(p));
console.log(`${files.length} file(s), ${lessons} lessons, ${problems.length} problem(s)`);
process.exit(problems.length ? 1 : 0);
