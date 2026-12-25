// Pure maths behind the statistics, geometry, sequence and contour visuals
// (BoxPlot, CIRepeater, DistributionBars, ShapeExplorer, SequencePlot,
// ContourPlot). Components hold state and randomness and pass them in here.
// Nothing in this file mutates its inputs or touches the DOM; loops only
// build local values.

import { normalFrom } from './mathviz.js';
import { ticks } from './scale.js';

/** @typedef {readonly [number, number]} Pt */

// ---------------------------------------------------------------- data lists

/**
 * Read a comma- (or space-) separated list of numbers.
 * @param {string} text what the learner typed
 * @returns {{ values: number[], bad: string[] }} the numbers that parsed, in
 *   order, and the pieces that were not numbers (so the UI can say what it ignored)
 */
export function parseNumbers(text) {
	const parts = text.split(/[,;\s]+/).map((s) => s.trim()).filter((s) => s !== '');
	const read = parts.map((s) => {
		const v = Number(s.replace('−', '-'));
		return { s, v, ok: s !== '' && Number.isFinite(v) };
	});
	return { values: read.filter((r) => r.ok).map((r) => r.v), bad: read.filter((r) => !r.ok).map((r) => r.s) };
}

/**
 * The median of an already sorted list.
 * @param {readonly number[]} sorted numbers in ascending order
 * @returns {number} the middle value, or the mean of the two middle values; NaN when empty
 */
export function median(sorted) {
	const n = sorted.length;
	if (!n) return NaN;
	const mid = Math.floor(n / 2);
	return n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * The five-number summary, mean, IQR, fences, whiskers and outliers of a list.
 * Quartiles use one method: Q1 and Q3 are the medians of the lower and upper
 * halves, leaving the median itself out of both halves when n is odd.
 * Fences are Q1 − 1.5·IQR and Q3 + 1.5·IQR; whiskers reach the most extreme
 * values inside the fences; values beyond them are outliers.
 * @param {readonly number[]} values the data, in any order
 * @returns {{ ok: true, n: number, sorted: number[], min: number, q1: number, median: number,
 *   q3: number, max: number, mean: number, iqr: number, lowFence: number, highFence: number,
 *   whiskerLo: number, whiskerHi: number, outliers: number[] } | { ok: false, error: string }}
 *   the summary, or an error when there are no values
 */
export function boxStats(values) {
	if (!values.length) return { ok: false, error: 'no numbers to summarise' };
	const sorted = [...values].sort((a, b) => a - b);
	const n = sorted.length;
	const lower = sorted.slice(0, Math.floor(n / 2));
	const upper = sorted.slice(Math.ceil(n / 2));
	const med = median(sorted);
	const q1 = lower.length ? median(lower) : med;
	const q3 = upper.length ? median(upper) : med;
	const iqr = q3 - q1;
	const lowFence = q1 - 1.5 * iqr;
	const highFence = q3 + 1.5 * iqr;
	const inside = sorted.filter((v) => v >= lowFence && v <= highFence);
	return {
		ok: true,
		n,
		sorted,
		min: sorted[0],
		q1,
		median: med,
		q3,
		max: sorted[n - 1],
		mean: sorted.reduce((s, v) => s + v, 0) / n,
		iqr,
		lowFence,
		highFence,
		whiskerLo: inside[0],
		whiskerHi: inside[inside.length - 1],
		outliers: sorted.filter((v) => v < lowFence || v > highFence)
	};
}

/**
 * Count values into equal-width bins from the smallest to the largest value.
 * @param {readonly number[]} values the data
 * @param {number} count how many bins (rounded, at least 1)
 * @returns {{ x0: number, x1: number, count: number }[]} each bin's edges and
 *   count; a value on an inner edge goes in the bin to its right, the
 *   maximum goes in the last bin. All-equal data gives one bin of width 1.
 */
export function histogram(values, count) {
	if (!values.length) return [];
	const lo = Math.min(...values);
	const hi = Math.max(...values);
	if (lo === hi) return [{ x0: lo - 0.5, x1: lo + 0.5, count: values.length }];
	const k = Math.max(1, Math.round(count));
	const w = (hi - lo) / k;
	const index = (/** @type {number} */ v) => Math.min(k - 1, Math.floor((v - lo) / w));
	return Array.from({ length: k }, (_, i) => ({
		x0: lo + i * w,
		x1: lo + (i + 1) * w,
		count: values.filter((v) => index(v) === i).length
	}));
}

// ---------------------------------------------------------------- t distribution

/**
 * ln Γ(z) for z > 0 by the Lanczos approximation (g = 7, 9 terms).
 * @param {number} z the argument, positive
 * @returns {number} about 15 significant digits
 */
export function logGamma(z) {
	const p = [
		0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
		-176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
		1.5056327351493116e-7
	];
	if (z < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * z))) - logGamma(1 - z);
	const w = z - 1;
	const x = p.slice(1).reduce((s, c, i) => s + c / (w + i + 1), p[0]);
	const t = w + 7.5;
	return 0.5 * Math.log(2 * Math.PI) + (w + 0.5) * Math.log(t) - t + Math.log(x);
}

/**
 * Continued fraction for the incomplete beta function (Lentz's method).
 * @param {number} a first shape parameter
 * @param {number} b second shape parameter
 * @param {number} x point in (0, 1)
 * @returns {number}
 */
function betaFraction(a, b, x) {
	const tiny = 1e-300;
	const guard = (/** @type {number} */ v) => (Math.abs(v) < tiny ? tiny : v);
	let c = 1;
	let d = 1 / guard(1 - ((a + b) * x) / (a + 1));
	let h = d;
	for (let m = 1; m <= 300; m++) {
		const m2 = 2 * m;
		const even = (m * (b - m) * x) / ((a - 1 + m2) * (a + m2));
		d = 1 / guard(1 + even * d);
		c = guard(1 + even / c);
		h *= d * c;
		const odd = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + 1 + m2));
		d = 1 / guard(1 + odd * d);
		c = guard(1 + odd / c);
		const step = d * c;
		h *= step;
		if (Math.abs(step - 1) < 3e-15) break;
	}
	return h;
}

/**
 * The regularised incomplete beta function I_x(a, b).
 * @param {number} x the upper limit, clamped to [0, 1]
 * @param {number} a first shape parameter, positive
 * @param {number} b second shape parameter, positive
 * @returns {number} a probability in [0, 1]
 */
export function regIncBeta(x, a, b) {
	if (x <= 0) return 0;
	if (x >= 1) return 1;
	const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
	return x < (a + 1) / (a + b + 2) ? (front * betaFraction(a, b, x)) / a : 1 - (front * betaFraction(b, a, 1 - x)) / b;
}

/**
 * The cumulative distribution function of Student's t.
 * @param {number} t the value
 * @param {number} df degrees of freedom, positive
 * @returns {number} P(T ≤ t)
 */
export function tCdf(t, df) {
	if (!Number.isFinite(t)) return t > 0 ? 1 : 0;
	const tail = 0.5 * regIncBeta(df / (df + t * t), df / 2, 0.5);
	return t >= 0 ? 1 - tail : tail;
}

/**
 * The quantile of Student's t: the t with P(T ≤ t) = p, found by bisection
 * on tCdf.
 * @param {number} p the probability, in (0, 1)
 * @param {number} df degrees of freedom, positive
 * @returns {number} the quantile; ±Infinity at p = 0 or 1, NaN for bad input
 */
export function tQuantile(p, df) {
	if (!(df > 0) || !(p >= 0 && p <= 1)) return NaN;
	if (p === 0) return -Infinity;
	if (p === 1) return Infinity;
	if (p < 0.5) return -tQuantile(1 - p, df);
	let hi = 1;
	while (tCdf(hi, df) < p && hi < 1e12) hi *= 2;
	let lo = 0;
	for (let i = 0; i < 200 && hi - lo > 1e-12 * Math.max(1, hi); i++) {
		const mid = (lo + hi) / 2;
		if (tCdf(mid, df) < p) lo = mid;
		else hi = mid;
	}
	return (lo + hi) / 2;
}

/**
 * Normal random values from uniform ones (two uniforms per value, Box–Muller).
 * @param {number} mu the population mean
 * @param {number} sigma the population standard deviation
 * @param {number} n how many values
 * @param {readonly number[]} uniforms at least 2·n numbers in [0, 1)
 * @returns {number[]}
 */
export function normalSample(mu, sigma, n, uniforms) {
	return Array.from({ length: n }, (_, i) => mu + sigma * normalFrom(1 - uniforms[2 * i], uniforms[2 * i + 1]));
}

/**
 * The t confidence interval x̄ ± t*·s/√n for a population mean.
 * @param {readonly number[]} values one sample
 * @param {number} confidence the confidence level, e.g. 0.95
 * @returns {{ ok: true, n: number, mean: number, sd: number, se: number, tStar: number, lo: number, hi: number }
 *   | { ok: false, error: string }} the interval, with s the sample standard
 *   deviation (n − 1 divisor) and t* the t quantile for n − 1 df; an error
 *   with fewer than 2 values
 */
export function confidenceInterval(values, confidence) {
	const n = values.length;
	if (n < 2) return { ok: false, error: 'need at least 2 values' };
	const mean = values.reduce((s, v) => s + v, 0) / n;
	const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1));
	const se = sd / Math.sqrt(n);
	const tStar = tQuantile(1 - (1 - confidence) / 2, n - 1);
	return { ok: true, n, mean, sd, se, tStar, lo: mean - tStar * se, hi: mean + tStar * se };
}

/**
 * Draw many samples and build each one's confidence interval.
 * @param {{ mu: number, sigma: number, n: number, confidence: number }} spec the
 *   population, the sample size (at least 2) and the confidence level
 * @param {number} count how many intervals
 * @param {readonly number[]} uniforms at least 2·n·count numbers in [0, 1)
 * @returns {{ mean: number, lo: number, hi: number, hit: boolean }[]} each
 *   interval and whether it contains mu
 */
export function drawIntervals(spec, count, uniforms) {
	const per = 2 * spec.n;
	return Array.from({ length: count }, (_, i) => {
		const ci = confidenceInterval(normalSample(spec.mu, spec.sigma, spec.n, uniforms.slice(i * per, (i + 1) * per)), spec.confidence);
		return ci.ok
			? { mean: ci.mean, lo: ci.lo, hi: ci.hi, hit: ci.lo <= spec.mu && spec.mu <= ci.hi }
			: { mean: NaN, lo: NaN, hi: NaN, hit: false };
	});
}

// ---------------------------------------------------------------- discrete distributions

/** @typedef {{ k: number, p: number }} Bar */

/**
 * ln k! for every k from 0 to N.
 * @param {number} n the largest k (rounded, at least 0)
 * @returns {number[]} N + 1 values, exact sums of logs
 */
export function logFactorials(n) {
	const m = Math.max(0, Math.round(n));
	let sum = 0; // running total, local to this call
	return Array.from({ length: m + 1 }, (_, k) => (sum += k ? Math.log(k) : 0));
}

/**
 * The binomial pmf: P(X = k) for k = 0…n successes in n trials.
 * Uses log-factorials so large n does not overflow.
 * @param {number} n number of trials (rounded, at least 0)
 * @param {number} p success probability in [0, 1]
 * @returns {Bar[]}
 */
export function binomialPmf(n, p) {
	const m = Math.max(0, Math.round(n));
	const lf = logFactorials(m);
	return Array.from({ length: m + 1 }, (_, k) => {
		if (p <= 0) return { k, p: k === 0 ? 1 : 0 };
		if (p >= 1) return { k, p: k === m ? 1 : 0 };
		return { k, p: Math.exp(lf[m] - lf[k] - lf[m - k] + k * Math.log(p) + (m - k) * Math.log(1 - p)) };
	});
}

/**
 * The Poisson pmf for k = 0…kMax.
 * @param {number} lambda the mean rate, positive
 * @param {number} kMax the largest k shown (rounded)
 * @returns {Bar[]}
 */
export function poissonPmf(lambda, kMax) {
	const m = Math.max(0, Math.round(kMax));
	const lf = logFactorials(m);
	return Array.from({ length: m + 1 }, (_, k) => ({ k, p: lambda > 0 ? Math.exp(k * Math.log(lambda) - lambda - lf[k]) : k === 0 ? 1 : 0 }));
}

/**
 * The geometric pmf counting trials up to and including the first success:
 * P(X = k) = (1 − p)^(k − 1)·p for k = 1…kMax.
 * @param {number} p success probability in (0, 1]
 * @param {number} kMax the largest k shown (rounded, at least 1)
 * @returns {Bar[]}
 */
export function geometricPmf(p, kMax) {
	const m = Math.max(1, Math.round(kMax));
	return Array.from({ length: m }, (_, i) => ({ k: i + 1, p: (1 - p) ** i * p }));
}

/** @typedef {'binomial' | 'poisson' | 'geometric'} DistName */

/**
 * The bars, mean and standard deviation of a distribution, with a sensible
 * range of k (Poisson and geometric are cut where the tail is negligible).
 * @param {DistName} dist which distribution
 * @param {{ n: number, p: number, lambda: number }} params binomial n and p,
 *   Poisson lambda, geometric p
 * @returns {{ bars: Bar[], mean: number, sd: number }} binomial np and
 *   √(np(1−p)); Poisson λ and √λ; geometric 1/p and √(1−p)/p
 */
export function distribution(dist, params) {
	const { n, p, lambda } = params;
	if (dist === 'poisson') {
		const kMax = Math.ceil(lambda + 5 * Math.sqrt(lambda) + 4);
		return { bars: poissonPmf(lambda, kMax), mean: lambda, sd: Math.sqrt(lambda) };
	}
	if (dist === 'geometric') {
		const kMax = p >= 1 ? 1 : Math.min(80, Math.max(5, Math.ceil(Math.log(0.002) / Math.log(1 - p))));
		return { bars: geometricPmf(p, kMax), mean: 1 / p, sd: Math.sqrt(1 - p) / p };
	}
	const m = Math.max(0, Math.round(n));
	return { bars: binomialPmf(m, p), mean: m * p, sd: Math.sqrt(m * p * (1 - p)) };
}

/**
 * P(X = k) and P(X ≤ k) from a list of bars.
 * @param {readonly Bar[]} bars the pmf
 * @param {number} k the value asked about
 * @returns {{ exact: number, atMost: number }} 0 for a k outside the bars
 */
export function probAt(bars, k) {
	return {
		exact: bars.find((b) => b.k === k)?.p ?? 0,
		atMost: bars.filter((b) => b.k <= k).reduce((s, b) => s + b.p, 0)
	};
}

// ---------------------------------------------------------------- shapes

/**
 * Side lengths, angles, area and perimeter of triangle ABC.
 * Each angle is found from the two side vectors leaving its vertex:
 * cos A = (AB · AC) / (|AB| |AC|). Area uses the shoelace formula.
 * @param {Pt} A first vertex
 * @param {Pt} B second vertex
 * @param {Pt} C third vertex
 * @returns {{ a: number, b: number, c: number, angleA: number, angleB: number, angleC: number,
 *   sum: number, area: number, perimeter: number }} a = |BC|, b = |CA|, c = |AB|; angles in
 *   degrees (NaN at a vertex where a side has zero length)
 */
export function triangleInfo(A, B, C) {
	/** @param {Pt} P @param {Pt} Q @param {Pt} R */
	const angle = (P, Q, R) => {
		const u = [Q[0] - P[0], Q[1] - P[1]];
		const v = [R[0] - P[0], R[1] - P[1]];
		const lens = Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]);
		if (!lens) return NaN;
		const cos = Math.min(1, Math.max(-1, (u[0] * v[0] + u[1] * v[1]) / lens));
		return (Math.acos(cos) * 180) / Math.PI;
	};
	const a = Math.hypot(C[0] - B[0], C[1] - B[1]);
	const b = Math.hypot(A[0] - C[0], A[1] - C[1]);
	const c = Math.hypot(B[0] - A[0], B[1] - A[1]);
	const angleA = angle(A, B, C);
	const angleB = angle(B, C, A);
	const angleC = angle(C, A, B);
	const area = Math.abs(A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1])) / 2;
	return { a, b, c, angleA, angleB, angleC, sum: angleA + angleB + angleC, area, perimeter: a + b + c };
}

/**
 * The square built on segment PQ, on the side away from the point AWAY.
 * @param {Pt} p one end of the side
 * @param {Pt} q the other end
 * @param {Pt} away a point the square must not cover (the triangle's third vertex)
 * @returns {Pt[]} the four corners in order: p, q, then the two new corners
 */
export function squareOnSide(p, q, away) {
	const d = [q[0] - p[0], q[1] - p[1]];
	const nrm = [-d[1], d[0]];
	const toAway = (away[0] - p[0]) * nrm[0] + (away[1] - p[1]) * nrm[1];
	const s = toAway > 0 ? -1 : 1;
	return [p, q, [q[0] + s * nrm[0], q[1] + s * nrm[1]], [p[0] + s * nrm[0], p[1] + s * nrm[1]]];
}

/**
 * A right triangle with legs A and B and the squares on all three sides.
 * The right angle is at C = (0, 0), B lies on the x axis, A on the y axis
 * (y pointing up).
 * @param {number} a the horizontal leg, from C to B
 * @param {number} b the vertical leg, from C to A
 * @returns {{ A: Pt, B: Pt, C: Pt, c: number, squareA: Pt[], squareB: Pt[], squareC: Pt[] }}
 *   the vertices, the hypotenuse c = √(a² + b²) and each square's corners
 */
export function pythagorasFigure(a, b) {
	/** @type {Pt} */ const C = [0, 0];
	/** @type {Pt} */ const B = [a, 0];
	/** @type {Pt} */ const A = [0, b];
	return {
		A, B, C,
		c: Math.hypot(a, b),
		squareA: squareOnSide(C, B, A),
		squareB: squareOnSide(A, C, B),
		squareC: squareOnSide(B, A, C)
	};
}

/**
 * The bounding box of some points.
 * @param {readonly Pt[]} points at least one point
 * @returns {{ x0: number, y0: number, x1: number, y1: number }}
 */
export function bounds(points) {
	const xs = points.map((p) => p[0]);
	const ys = points.map((p) => p[1]);
	return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/**
 * Diameter, circumference, area and C/d for a circle.
 * @param {number} r the radius
 * @returns {{ d: number, C: number, A: number, ratio: number }} ratio is C/d, always π
 */
export function circleInfo(r) {
	const C = 2 * Math.PI * r;
	return { d: 2 * r, C, A: Math.PI * r * r, ratio: r ? C / (2 * r) : NaN };
}

/**
 * An SVG arc marking the angle at vertex P between rays to Q and R (the
 * interior angle, under 180°), for coordinates with y pointing down.
 * @param {Pt} p the vertex
 * @param {Pt} q a point on the first ray
 * @param {Pt} r a point on the second ray
 * @param {number} radius the arc's radius in drawing units
 * @returns {{ d: string, label: Pt }} the path and a point just outside the
 *   arc on the angle's bisector, for its label; empty d when a ray has zero length
 */
export function angleArc(p, q, r, radius) {
	const u = [q[0] - p[0], q[1] - p[1]];
	const v = [r[0] - p[0], r[1] - p[1]];
	const lu = Math.hypot(u[0], u[1]);
	const lv = Math.hypot(v[0], v[1]);
	if (!lu || !lv) return { d: '', label: p };
	const ux = u[0] / lu;
	const uy = u[1] / lu;
	const vx = v[0] / lv;
	const vy = v[1] / lv;
	const sweep = ux * vy - uy * vx > 0 ? 1 : 0;
	const bx = ux + vx;
	const by = uy + vy;
	const bl = Math.hypot(bx, by) || 1;
	const f = (/** @type {number} */ n) => n.toFixed(1);
	return {
		d: `M${f(p[0] + radius * ux)} ${f(p[1] + radius * uy)}A${radius} ${radius} 0 0 ${sweep} ${f(p[0] + radius * vx)} ${f(p[1] + radius * vy)}`,
		label: [p[0] + ((radius + 13) * bx) / bl, p[1] + ((radius + 13) * by) / bl]
	};
}

// ---------------------------------------------------------------- sequences

/**
 * The terms aₙ and partial sums Sₙ = a₁ + … + aₙ for n = 1…count.
 * @param {(n: number) => number} f the sequence as a function of n
 * @param {number} count how many terms (rounded, at least 1)
 * @returns {{ n: number, a: number, s: number }[]} once a term is not
 *   finite, every later partial sum is NaN
 */
export function sequenceTerms(f, count) {
	const m = Math.max(1, Math.round(count));
	const terms = Array.from({ length: m }, (_, i) => f(i + 1));
	let sum = 0; // running total, local to this call
	return terms.map((a, i) => ({ n: i + 1, a, s: (sum += Number.isFinite(a) ? a : NaN) }));
}

/**
 * Guess whether a list of values settles to a limit, and where. This is an
 * estimate from finitely many terms, not a proof. It compares how much the
 * values move over the last half (n from N/2 to N) with the quarter before
 * (N/4 to N/2): for a convergent pattern like L + C·n^(−α) the ratio is
 * 2^(−α) < 1; for slow divergence like the harmonic sums it is about 1.
 * @param {readonly number[]} values v₁ … v_N
 * @returns {{ converges: false } | { converges: true, limit: number, how: 'settled' | 'oscillating' | 'extrapolated' | 'midrange' }}
 *   'settled' when the tail is flat (the last value); 'oscillating' when the
 *   last steps alternate (the mean of the last two values); 'extrapolated'
 *   for geometric-like settling (Aitken's Δ²) or a monotone tail (the
 *   pattern L + C·n^(−α) carried on); otherwise 'midrange', the middle of
 *   the last half's range. Each limit is rounded to about a quarter of its
 *   own likely error.
 */
export function limitEstimate(values) {
	const N = values.length;
	if (N < 8) return { converges: false };
	const mid = Math.floor(N / 2) - 1;
	const quarter = Math.floor(N / 4) - 1;
	const late = values.slice(mid);
	const early = values.slice(quarter, mid + 1);
	if (![...early, ...late].every(Number.isFinite)) return { converges: false };
	const spread = (/** @type {readonly number[]} */ vs) => Math.max(...vs) - Math.min(...vs);
	const last = values[N - 1];
	const s2 = spread(late);
	const s1 = spread(early);
	if (s2 <= 1e-12 * (1 + Math.abs(last))) return { converges: true, limit: Math.abs(last) < 1e-12 ? 0 : last, how: 'settled' };
	if (!(s1 > 0)) return { converges: false };
	const r = s2 / s1;
	if (r > 0.85) return { converges: false };
	const diffs = values.slice(N - 5).map((v, i, a) => (i ? v - a[i - 1] : 0)).slice(1);
	const alternates = diffs.every((d, i) => i === 0 || Math.sign(d) === -Math.sign(diffs[i - 1]));
	// Round each estimate to about a quarter of its own likely error, so a
	// limit of 0 reads as 0 rather than 0.00132.
	const rounded = (/** @type {number} */ L, /** @type {number} */ err) => {
		if (!(err > 0) || !Number.isFinite(err)) return L;
		const step = 10 ** Math.floor(Math.log10(err / 4));
		const v = Number((Math.round(L / step) * step).toPrecision(12));
		return Math.abs(v) < 1e-12 ? 0 : v;
	};
	// Geometric-like settling (L + C·qⁿ, with steps shrinking by a steady
	// factor q): Aitken's Δ² on the last three values is exact for it.
	const [p4, p3, p2, p1] = values.slice(N - 5, N - 1);
	const bend = last - 2 * p1 + p2;
	const ratios = [(last - p1) / (p1 - p2), (p1 - p2) / (p2 - p3), (p2 - p3) / (p3 - p4)];
	const steady = ratios.every((x) => Number.isFinite(x) && Math.abs(x) < 1 && Math.abs(x - ratios[0]) < 0.02);
	if (bend !== 0 && steady && (Math.abs(ratios[0]) < 0.8 || r < 0.1)) {
		const L = last - (last - p1) ** 2 / bend;
		const before = p1 - (p1 - p2) ** 2 / (p1 - 2 * p2 + p3); // the same estimate one step earlier
		const err = Number.isFinite(before) ? Math.abs(L - before) : Math.abs(last - L);
		return { converges: true, limit: rounded(L, Math.max(err, 1e-12 * (1 + Math.abs(L)))), how: 'extrapolated' };
	}
	if (alternates) {
		return { converges: true, limit: rounded((last + p1) / 2, Math.abs(last - p1) / 2), how: 'oscillating' };
	}
	const steps = late.slice(1).map((v, i) => Math.sign(v - late[i])).filter((d) => d !== 0);
	const monotone = steps.every((d) => d === steps[0]);
	if (!monotone) return { converges: true, limit: rounded((Math.max(...late) + Math.min(...late)) / 2, s2 / 2), how: 'midrange' };
	// Power-law settling, L + C·n^(−α): carry the pattern on.
	const half = values[Math.floor(N / 2) - 1];
	const correction = ((last - half) * r) / (1 - r);
	return { converges: true, limit: rounded(last + correction, Math.abs(correction)), how: 'extrapolated' };
}

// ---------------------------------------------------------------- contours

/**
 * Sample f(x, y) on a grid of (cols + 1) × (rows + 1) points.
 * @param {(x: number, y: number) => number} f the function
 * @param {readonly [number, number]} xr the x range
 * @param {readonly [number, number]} yr the y range
 * @param {number} cols cells across
 * @param {number} rows cells up
 * @returns {number[][]} grid[j][i] = f(x_i, y_j), with j = 0 at the bottom (y = yr[0])
 */
export function gridValues(f, xr, yr, cols, rows) {
	return Array.from({ length: rows + 1 }, (_, j) => {
		const y = yr[0] + ((yr[1] - yr[0]) * j) / rows;
		return Array.from({ length: cols + 1 }, (_, i) => f(xr[0] + ((xr[1] - xr[0]) * i) / cols, y));
	});
}

/**
 * The value range to colour and contour: the 2nd to 98th percentile of the
 * finite grid values, so one spike (like 1/r at r = 0) does not wash out the rest.
 * @param {readonly (readonly number[])[]} grid from gridValues
 * @returns {[number, number]} [lo, hi] with lo < hi; [−1, 1] when nothing is finite
 */
export function robustRange(grid) {
	const vs = grid.flat().filter(Number.isFinite).sort((a, b) => a - b);
	if (!vs.length) return [-1, 1];
	const at = (/** @type {number} */ q) => vs[Math.min(vs.length - 1, Math.max(0, Math.round(q * (vs.length - 1))))];
	const lo = at(0.02);
	const hi = at(0.98);
	return lo < hi ? [lo, hi] : [lo - 1, hi + 1];
}

/**
 * Contour levels strictly inside (lo, hi): round tick values when that gives
 * 8 to 12 of them, else COUNT evenly spaced levels.
 * @param {number} lo the lowest value coloured
 * @param {number} hi the highest value coloured
 * @param {number} [count] how many evenly spaced levels as a fallback
 * @returns {number[]}
 */
export function contourLevels(lo, hi, count = 10) {
	const nice = [10, 12, 8, 14].map((c) => ticks(lo, hi, c).filter((v) => v > lo && v < hi)).find((t) => t.length >= 8 && t.length <= 12);
	return nice ?? Array.from({ length: count }, (_, i) => lo + ((hi - lo) * (i + 1)) / (count + 1));
}

/**
 * Line segments where f = LEVEL, by marching squares with linear
 * interpolation along cell edges. Saddle cells are split using the value at
 * the cell's centre (the mean of its corners). Cells with a non-finite
 * corner are skipped.
 * @param {readonly (readonly number[])[]} grid from gridValues
 * @param {number} level the contour value
 * @param {readonly [number, number]} xr the grid's x range
 * @param {readonly [number, number]} yr the grid's y range
 * @returns {[Pt, Pt][]} segments in data coordinates
 */
export function marchingSquares(grid, level, xr, yr) {
	const rows = grid.length - 1;
	const cols = rows >= 0 ? grid[0].length - 1 : 0;
	const X = (/** @type {number} */ i) => xr[0] + ((xr[1] - xr[0]) * i) / cols;
	const Y = (/** @type {number} */ j) => yr[0] + ((yr[1] - yr[0]) * j) / rows;
	/** @type {[Pt, Pt][]} */
	const out = [];
	for (let j = 0; j < rows; j++) {
		for (let i = 0; i < cols; i++) {
			// corners: 0 bottom-left, 1 bottom-right, 2 top-right, 3 top-left
			/** @type {[number, number, number][]} */
			const c = [
				[i, j, grid[j][i]],
				[i + 1, j, grid[j][i + 1]],
				[i + 1, j + 1, grid[j + 1][i + 1]],
				[i, j + 1, grid[j + 1][i]]
			];
			if (!c.every((k) => Number.isFinite(k[2]))) continue;
			const up = c.map((k) => k[2] >= level);
			// edges: 0 bottom (0-1), 1 right (1-2), 2 top (2-3), 3 left (3-0)
			/** @param {number} e @returns {Pt | null} */
			const cross = (e) => {
				const p = c[e];
				const q = c[(e + 1) % 4];
				if (up[e] === up[(e + 1) % 4]) return null;
				const t = (level - p[2]) / (q[2] - p[2]);
				return [X(p[0] + t * (q[0] - p[0])), Y(p[1] + t * (q[1] - p[1]))];
			};
			const pts = [0, 1, 2, 3].map(cross);
			const hit = pts.flatMap((p, e) => (p ? [e] : []));
			if (hit.length === 2) {
				out.push([/** @type {Pt} */ (pts[hit[0]]), /** @type {Pt} */ (pts[hit[1]])]);
			} else if (hit.length === 4) {
				const centreUp = c.reduce((s, k) => s + k[2], 0) / 4 >= level;
				// Cut off each corner on the other side from the centre; corner k touches edges k-1 and k.
				for (let k = 0; k < 4; k++) {
					if (up[k] !== centreUp) out.push([/** @type {Pt} */ (pts[(k + 3) % 4]), /** @type {Pt} */ (pts[k])]);
				}
			}
		}
	}
	return out;
}

/**
 * The partial derivatives of f at (x, y) by central differences.
 * @param {(x: number, y: number) => number} f the function
 * @param {number} x the point's x
 * @param {number} y the point's y
 * @param {number} h the step; small against the plot's scale
 * @returns {{ fx: number, fy: number }} ∂f/∂x and ∂f/∂y
 */
export function gradient(f, x, y, h) {
	return { fx: (f(x + h, y) - f(x - h, y)) / (2 * h), fy: (f(x, y + h) - f(x, y - h)) / (2 * h) };
}

/**
 * A typical steepness of the gridded function: the 95th percentile of the
 * gradient's size from forward differences between neighbouring grid points.
 * Used to scale gradient arrows so the steepest parts get the longest ones.
 * @param {readonly (readonly number[])[]} grid from gridValues
 * @param {readonly [number, number]} xr the grid's x range
 * @param {readonly [number, number]} yr the grid's y range
 * @returns {number} 0 when nothing finite was found
 */
export function gradientScale(grid, xr, yr) {
	const rows = grid.length - 1;
	const cols = rows > 0 ? grid[0].length - 1 : 0;
	if (rows < 1 || cols < 1) return 0;
	const hx = (xr[1] - xr[0]) / cols;
	const hy = (yr[1] - yr[0]) / rows;
	const mags = grid
		.slice(0, rows)
		.flatMap((row, j) => row.slice(0, cols).map((v, i) => Math.hypot((row[i + 1] - v) / hx, (grid[j + 1][i] - v) / hy)))
		.filter(Number.isFinite)
		.sort((a, b) => a - b);
	return mags.length ? mags[Math.floor(0.95 * (mags.length - 1))] : 0;
}
