// Tests for the pure maths behind the statistics, geometry, sequence and
// contour visuals. Run: node --test src/lib/visuals/statviz.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	parseNumbers, median, boxStats, histogram, logGamma, regIncBeta, tCdf, tQuantile, normalSample,
	confidenceInterval, drawIntervals, logFactorials, binomialPmf, poissonPmf, geometricPmf, distribution,
	probAt, triangleInfo, squareOnSide, pythagorasFigure, bounds, circleInfo, angleArc, sequenceTerms,
	limitEstimate, gridValues, robustRange, contourLevels, marchingSquares, gradient, gradientScale
} from './statviz.js';
import { randomSequence } from './mathviz.js';

const near = (/** @type {number} */ a, /** @type {number} */ b, eps = 1e-6) =>
	assert.ok(Math.abs(a - b) < eps, `${a} is not near ${b}`);

test('parseNumbers keeps numbers and reports the rest', () => {
	assert.deepEqual(parseNumbers('3, 5,x, 7 1e1 −2,,'), { values: [3, 5, 7, 10, -2], bad: ['x'] });
	assert.deepEqual(parseNumbers('  '), { values: [], bad: [] });
});

test('median of odd and even lists', () => {
	assert.equal(median([1, 2, 3]), 2);
	assert.equal(median([1, 2, 3, 4]), 2.5);
	assert.ok(Number.isNaN(median([])));
});

test('boxStats: halves without the median for odd n, fences and outliers', () => {
	const s = boxStats([3, 5, 7, 8, 9, 11, 12, 13, 30]);
	assert.ok(s.ok);
	if (!s.ok) return;
	assert.equal(s.median, 9);
	assert.equal(s.q1, 6); // median of 3 5 7 8
	assert.equal(s.q3, 12.5); // median of 11 12 13 30
	assert.equal(s.iqr, 6.5);
	near(s.lowFence, -3.75);
	near(s.highFence, 22.25);
	assert.deepEqual(s.outliers, [30]);
	assert.equal(s.whiskerLo, 3);
	assert.equal(s.whiskerHi, 13);
	near(s.mean, 98 / 9);
	const even = boxStats([4, 1, 3, 2]);
	assert.ok(even.ok && even.q1 === 1.5 && even.q3 === 3.5 && even.median === 2.5);
	const one = boxStats([5]);
	assert.ok(one.ok && one.q1 === 5 && one.q3 === 5 && one.outliers.length === 0);
	assert.equal(boxStats([]).ok, false);
});

test('histogram counts every value once', () => {
	const h = histogram([0, 1, 2, 3, 4, 10], 5);
	assert.equal(h.length, 5);
	assert.equal(h.reduce((s, b) => s + b.count, 0), 6);
	assert.equal(h[4].count, 1); // the maximum lands in the last bin
	assert.deepEqual(histogram([2, 2], 3), [{ x0: 1.5, x1: 2.5, count: 2 }]);
});

test('logGamma matches factorials', () => {
	near(logGamma(1), 0, 1e-12);
	near(logGamma(5), Math.log(24), 1e-12);
	near(logGamma(0.5), Math.log(Math.sqrt(Math.PI)), 1e-12);
});

test('regIncBeta known values', () => {
	near(regIncBeta(0.5, 2, 2), 0.5, 1e-12);
	near(regIncBeta(0.3, 1, 1), 0.3, 1e-12);
	near(regIncBeta(0.2, 2, 3), 1 - 4 * 0.8 ** 3 * 0.2 - 0.8 ** 4, 1e-12);
});

test('t distribution CDF and quantiles', () => {
	near(tCdf(0, 7), 0.5, 1e-12);
	near(tCdf(1, 1), 0.75, 1e-10); // Cauchy
	near(tQuantile(0.975, 19), 2.093, 5e-4);
	near(tQuantile(0.975, 1), 12.706, 5e-3);
	near(tQuantile(0.95, 10), 1.812, 5e-4);
	near(tQuantile(0.995, 29), 2.756, 5e-4);
	near(tQuantile(0.975, 1e6), 1.95996, 1e-4);
	near(tQuantile(0.025, 19), -tQuantile(0.975, 19), 1e-10);
	assert.ok(Number.isNaN(tQuantile(0.5, 0)));
});

test('confidenceInterval uses s with n − 1 and t*', () => {
	const ci = confidenceInterval([1, 2, 3, 4, 5], 0.95);
	assert.ok(ci.ok);
	if (!ci.ok) return;
	near(ci.mean, 3);
	near(ci.sd, Math.sqrt(2.5));
	near(ci.tStar, 2.776, 5e-4);
	near(ci.hi - ci.mean, 2.776 * Math.sqrt(2.5) / Math.sqrt(5), 1e-3);
	assert.equal(confidenceInterval([1], 0.95).ok, false);
});

test('drawIntervals covers the mean about as often as promised', () => {
	const spec = { mu: 50, sigma: 10, n: 10, confidence: 0.9 };
	const count = 2000;
	const ivs = drawIntervals(spec, count, randomSequence(7, 2 * spec.n * count));
	const rate = ivs.filter((i) => i.hit).length / count;
	assert.ok(rate > 0.87 && rate < 0.93, `coverage ${rate}`);
	const xs = normalSample(0, 1, 4000, randomSequence(3, 8000));
	near(xs.reduce((s, v) => s + v, 0) / xs.length, 0, 0.06);
});

test('logFactorials', () => {
	const lf = logFactorials(5);
	assert.equal(lf.length, 6);
	near(lf[5], Math.log(120), 1e-12);
});

test('binomial pmf', () => {
	const b = binomialPmf(10, 0.5);
	near(b[5].p, 0.24609375, 1e-12);
	near(b.reduce((s, x) => s + x.p, 0), 1, 1e-12);
	near(binomialPmf(1000, 0.3)[300].p, 0.027531, 1e-5);
	assert.deepEqual(binomialPmf(3, 0).map((x) => x.p), [1, 0, 0, 0]);
	assert.deepEqual(binomialPmf(3, 1).map((x) => x.p), [0, 0, 0, 1]);
});

test('Poisson and geometric pmfs', () => {
	near(poissonPmf(3, 10)[2].p, 4.5 * Math.exp(-3), 1e-12);
	const g = geometricPmf(0.25, 3);
	assert.deepEqual(g.map((x) => x.k), [1, 2, 3]);
	near(g[2].p, 0.75 ** 2 * 0.25, 1e-12);
});

test('distribution moments and tails', () => {
	const bin = distribution('binomial', { n: 10, p: 0.3, lambda: 0 });
	near(bin.mean, 3);
	near(bin.sd, Math.sqrt(2.1));
	const poi = distribution('poisson', { n: 0, p: 0, lambda: 4 });
	near(poi.sd, 2);
	assert.ok(poi.bars.reduce((s, x) => s + x.p, 0) > 0.999);
	const geo = distribution('geometric', { n: 0, p: 0.2, lambda: 0 });
	near(geo.mean, 5);
	near(geo.sd, Math.sqrt(0.8) / 0.2);
	assert.ok(geo.bars.reduce((s, x) => s + x.p, 0) > 0.997);
	const pa = probAt(binomialPmf(10, 0.5), 5);
	near(pa.exact, 0.24609375, 1e-12);
	near(pa.atMost, 638 / 1024, 1e-12);
	assert.equal(probAt(binomialPmf(2, 0.5), 9).exact, 0);
});

test('triangleInfo: 3-4-5 triangle', () => {
	const t = triangleInfo([0, 0], [4, 0], [0, 3]);
	near(t.a, 5);
	near(t.b, 3);
	near(t.c, 4);
	near(t.angleA, 90);
	near(t.angleB, (Math.atan2(3, 4) * 180) / Math.PI);
	near(t.sum, 180);
	near(t.area, 6);
	near(t.perimeter, 12);
	assert.ok(Number.isNaN(triangleInfo([0, 0], [0, 0], [1, 1]).angleA));
});

test('squares on the sides of a right triangle', () => {
	const sq = squareOnSide([0, 0], [2, 0], [0, 1]);
	assert.deepEqual(sq, [[0, 0], [2, 0], [2, -2], [0, -2]]);
	const f = pythagorasFigure(3, 4);
	near(f.c, 5);
	const area = (/** @type {readonly (readonly [number, number])[]} */ p) =>
		Math.abs(p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0)) / 2;
	near(area(f.squareA), 9);
	near(area(f.squareB), 16);
	near(area(f.squareC), 25);
	// the hypotenuse square lies away from the right angle
	assert.ok(f.squareC.every((p) => p[0] + p[1] >= -1e-9));
	assert.deepEqual(bounds([[1, 5], [-2, 3]]), { x0: -2, y0: 3, x1: 1, y1: 5 });
});

test('circleInfo', () => {
	const c = circleInfo(2);
	near(c.C, 4 * Math.PI);
	near(c.A, 4 * Math.PI);
	near(c.ratio, Math.PI);
});

test('angleArc draws the interior angle', () => {
	const a = angleArc([0, 0], [10, 0], [0, 10], 5);
	assert.equal(a.d, 'M5.0 0.0A5 5 0 0 1 0.0 5.0');
	near(a.label[0], a.label[1]);
	assert.equal(angleArc([0, 0], [0, 0], [1, 1], 5).d, '');
});

test('sequenceTerms builds partial sums', () => {
	const t = sequenceTerms((n) => 1 / 2 ** n, 4);
	assert.deepEqual(t.map((x) => x.n), [1, 2, 3, 4]);
	near(t[3].s, 0.9375);
	const bad = sequenceTerms((n) => (n === 2 ? NaN : 1), 3);
	assert.ok(Number.isNaN(bad[2].s));
});

test('limitEstimate tells convergence from slow divergence', () => {
	const seq = (/** @type {(n: number) => number} */ f, N = 20) => sequenceTerms(f, N);
	const geo = limitEstimate(seq((n) => 1 / 2 ** n).map((x) => x.s));
	assert.ok(geo.converges && Math.abs(geo.limit - 1) < 1e-4);
	const recip = limitEstimate(seq((n) => 1 / n).map((x) => x.a));
	assert.ok(recip.converges && Math.abs(recip.limit) < 0.01);
	const basel = limitEstimate(seq((n) => 1 / (n * n), 40).map((x) => x.s));
	assert.ok(basel.converges && Math.abs(basel.limit - Math.PI ** 2 / 6) < 0.01);
	const alt = limitEstimate(seq((n) => (-1) ** (n + 1) / n).map((x) => x.s));
	assert.ok(alt.converges && alt.how === 'oscillating' && Math.abs(alt.limit - Math.LN2) < 0.002);
	assert.equal(limitEstimate(seq((n) => 1 / n, 200).map((x) => x.s)).converges, false); // harmonic
	assert.equal(limitEstimate(seq((n) => (-1) ** n).map((x) => x.a)).converges, false);
	assert.equal(limitEstimate(seq((n) => 2 ** n).map((x) => x.a)).converges, false);
	const fast = limitEstimate(seq((n) => 0.7 ** n).map((x) => x.s));
	assert.ok(fast.converges && Math.abs(fast.limit - 7 / 3) < 1e-6); // Aitken's Δ² is exact here
	const zero = limitEstimate(seq((n) => (-0.5) ** n).map((x) => x.a));
	assert.ok(zero.converges && zero.limit === 0);
	const flat = limitEstimate(seq(() => 3).map((x) => x.a));
	assert.ok(flat.converges && flat.how === 'settled' && flat.limit === 3);
});

test('gridValues, robustRange and contourLevels', () => {
	const g = gridValues((x, y) => x + 10 * y, [0, 2], [0, 1], 2, 1);
	assert.deepEqual(g, [[0, 1, 2], [10, 11, 12]]);
	const r = robustRange(gridValues((x, y) => x * x + y * y, [-3, 3], [-3, 3], 30, 30));
	assert.ok(r[0] >= 0 && r[1] < 18 && r[1] > 10);
	const lv = contourLevels(0, 18);
	assert.ok(lv.length >= 8 && lv.length <= 12 && lv.every((v) => v > 0 && v < 18));
	assert.equal(contourLevels(0, 1, 9).length >= 8, true);
	assert.deepEqual(robustRange([[NaN]]), [-1, 1]);
});

test('marchingSquares traces a circle at the right radius', () => {
	const f = (/** @type {number} */ x, /** @type {number} */ y) => x * x + y * y;
	const segs = marchingSquares(gridValues(f, [-2, 2], [-2, 2], 40, 40), 1, [-2, 2], [-2, 2]);
	assert.ok(segs.length > 20);
	for (const [p, q] of segs) {
		near(Math.hypot(p[0], p[1]), 1, 0.01);
		near(Math.hypot(q[0], q[1]), 1, 0.01);
	}
	// a saddle cell gives two segments
	assert.equal(marchingSquares([[1, 0], [0, 1]], 0.5, [0, 1], [0, 1]).length, 2);
	assert.equal(marchingSquares([[NaN, 0], [0, 1]], 0.5, [0, 1], [0, 1]).length, 0);
});

test('gradient by central differences', () => {
	const g = gradient((x, y) => x * x + 3 * y, 2, 5, 1e-4);
	near(g.fx, 4, 1e-6);
	near(g.fy, 3, 1e-6);
});

test('gradientScale of a plane is its slope', () => {
	const g = gridValues((x, y) => 3 * x + 4 * y, [0, 1], [0, 1], 10, 10);
	near(gradientScale(g, [0, 1], [0, 1]), 5, 1e-9);
	assert.equal(gradientScale([[1]], [0, 1], [0, 1]), 0);
});
