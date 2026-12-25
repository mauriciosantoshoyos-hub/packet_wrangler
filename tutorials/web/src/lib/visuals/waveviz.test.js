// Tests for the optics, waves, pendulum, magnetism, gas and antenna helpers.
// Run: node --test src/lib/visuals/waveviz.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	MU0, imageOf, mirrorFocal, principalRays, criticalAngle, snell, reflectance, pathDifference,
	twoSourceIntensity, hyperbolaY, fringeSpacing, doubleSlitIntensity, pendulumStep, simulatePendulum,
	measurePeriod, smallAnglePeriod, exactPendulumPeriod, wireField, loopCentreField, solenoidField,
	loopsField, traceFieldLine, gasState, processPoints, processEnergy, makeProcess, carnotCycle,
	ottoCycle, cycleTotals, carnotEfficiency, ottoEfficiency, wavelengthOf, antennaLengths,
	dipolePattern, radioBand, dimRgb, marksAlong
} from './waveviz.js';

/** @param {number} a @param {number} b @param {number} [tol] relative tolerance */
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} not near ${b}`);
const RAD = Math.PI / 180;

test('thin lens and mirror equation, real positive', () => {
	const a = imageOf(10, 25);
	near(a.di, 50 / 3);
	near(a.m, -2 / 3);
	assert.equal(a.real, true);
	const b = imageOf(10, 5); // magnifying glass: virtual, upright, twice the size
	near(b.di, -10);
	near(b.m, 2);
	assert.equal(b.real, false);
	const c = imageOf(-10, 20); // diverging lens: always virtual, upright, smaller
	near(c.di, -20 / 3);
	near(c.m, 1 / 3);
	near(imageOf(mirrorFocal(20), 30).di, 15); // concave mirror R = 20 cm
	near(imageOf(mirrorFocal(-20), 10).m, 0.5); // convex mirror
	assert.equal(imageOf(10, 10).atInfinity, true);
});

test('every principal ray passes through the image point', () => {
	for (const optic of /** @type {const} */ (['lens', 'mirror'])) {
		for (const [f, d] of [[10, 25], [10, 15], [10, 5], [-10, 20], [-8, 6], [10, 20], [6, 30]]) {
			const im = imageOf(f, d);
			const h = 3;
			const ix = optic === 'lens' ? im.di : -im.di;
			const iy = im.m * h;
			const rays = principalRays(optic, f, d, h);
			assert.equal(rays.length, 3);
			for (const r of rays) {
				// Distance from the image point to the line through hit along dir.
				const [hx, hy] = r.hit;
				const [dx, dy] = r.dir;
				const dist = Math.abs((ix - hx) * dy - (iy - hy) * dx) / Math.hypot(dx, dy);
				assert.ok(dist < 1e-9, `${optic} f=${f} do=${d} ${r.name}: off by ${dist}`);
				// Light leaves to the right of a lens and back to the left off a mirror.
				assert.ok(optic === 'lens' ? dx > 0 : dx < 0);
			}
		}
	}
});

test('Snell, critical angle and reflectance', () => {
	near(/** @type {number} */ (snell(1, 1.5, 30).theta2Deg), Math.asin(0.5 / 1.5) / RAD);
	near(/** @type {number} */ (criticalAngle(1.5, 1)), 41.810314895778596);
	assert.equal(criticalAngle(1, 1.5), null);
	assert.equal(snell(1.5, 1, 45).tir, true);
	assert.equal(snell(1.5, 1, 41).tir, false);
	near(reflectance(1, 1.5, 0), 0.04);
	assert.equal(reflectance(1.5, 1, 60), 1);
});

test('two-source path difference and fringe curves', () => {
	near(pathDifference(6, 0, 10), 7 - 13);
	near(twoSourceIntensity(6, 2, 30, 0), 1);
	for (const delta of [2, -3, 1.5]) {
		for (const x of [0, 5, 20]) near(pathDifference(6, x, hyperbolaY(6, delta, x)), delta, 1e-9);
	}
	assert.ok(Number.isNaN(hyperbolaY(6, 6, 3)));
});

test('double slit fringes y = λL/d', () => {
	const dy = fringeSpacing(550e-9, 1, 0.2e-3);
	near(dy, 2.75e-3);
	near(doubleSlitIntensity(0, 550e-9, 1, 0.2e-3), 1);
	near(doubleSlitIntensity(dy, 550e-9, 1, 0.2e-3), 1);
	near(doubleSlitIntensity(dy / 2, 550e-9, 1, 0.2e-3), 0, 1e-12);
	// With slit width d/5 the 5th bright fringe falls on the envelope's first zero.
	near(doubleSlitIntensity(5 * dy, 550e-9, 1, 0.2e-3, 0.04e-3), 0, 1e-12);
});

test('pendulum: RK4 period matches the exact (AGM) period and small-angle limit', () => {
	const T0 = smallAnglePeriod(1, 9.81);
	near(T0, 2.0060666807106475, 1e-12);
	near(exactPendulumPeriod(1, 9.81, 90 * RAD) / T0, 1.1803405990160962, 1e-9);
	const small = measurePeriod(simulatePendulum(1, 9.81, 1 * RAD, 5, 0.002));
	near(small, exactPendulumPeriod(1, 9.81, 1 * RAD), 1e-5);
	near(small, T0, 1e-4);
	const big = simulatePendulum(1, 9.81, 120 * RAD, 10, 0.002);
	near(measurePeriod(big), exactPendulumPeriod(1, 9.81, 120 * RAD), 1e-5);
	// Energy per unit mass stays put: ½L²ω² + gL(1 − cos θ).
	const e = (/** @type {{ theta: number, omega: number }} */ s) => 0.5 * s.omega ** 2 + 9.81 * (1 - Math.cos(s.theta));
	near(e(big[big.length - 1]), e(big[0]), 1e-8);
	const s0 = { t: 0, theta: 0.5, omega: 0 };
	pendulumStep(s0, 0.01, 1, 9.81);
	assert.deepEqual(s0, { t: 0, theta: 0.5, omega: 0 }, 'no mutation');
});

test('magnetic fields', () => {
	near(MU0, 1.2566370614359173e-6);
	near(wireField(5, 0.1), 1e-5);
	near(loopCentreField(5, 0.05), MU0 * 5 / 0.1);
	near(solenoidField(1000, 2), MU0 * 2000);
	const c = loopsField([{ x0: 0, a: 0.05 }], 5, 0, 0);
	near(c.bx, loopCentreField(5, 0.05), 1e-9);
	near(c.by, 0, 1e-9);
	// On the axis: μ₀Ia²/(2(a²+x²)^{3/2}).
	near(loopsField([{ x0: 0, a: 0.05 }], 5, 0.05, 0, 96).bx, (MU0 * 5 * 0.0025) / (2 * Math.pow(0.005, 1.5)), 1e-6);
	// A finite solenoid's centre: μ₀nI · (ℓ/2)/√((ℓ/2)² + a²).
	const turns = Array.from({ length: 201 }, (_, i) => ({ x0: -0.1 + i * 0.001, a: 0.02 }));
	const n = 200 / 0.2;
	near(loopsField(turns, 1, 0, 0, 36).bx, solenoidField(n, 1) * (0.1 / Math.hypot(0.1, 0.02)), 1e-2);
	// Straight wire: field lines are circles.
	const wire = (/** @type {number} */ x, /** @type {number} */ y) => ({ bx: -y / (x * x + y * y), by: x / (x * x + y * y) });
	const line = traceFieldLine(wire, [1, 0], { step: 0.02, maxSteps: 1000, box: [-5, -5, 5, 5], stops: [], stopRadius: 0 });
	assert.equal(line.closed, true);
	for (const [x, y] of line.points) near(Math.hypot(x, y), 1, 1e-3);
});

test('ideal gas processes and cycles', () => {
	const nR = 8.314;
	const s = gasState(nR, 10, 400);
	near(s.P, 332.56);
	const iso = makeProcess('isothermal', s, 30, nR, 1.4);
	near(processEnergy(iso, 1.4).W, nR * 400 * Math.log(3));
	near(processEnergy(iso, 1.4).dU, 0, 1e-9);
	const ad = makeProcess('adiabatic', s, 30, nR, 1.4);
	near(ad.b.P * Math.pow(ad.b.V, 1.4), s.P * Math.pow(s.V, 1.4));
	near(ad.b.P * ad.b.V, nR * ad.b.T);
	assert.equal(processEnergy(ad, 1.4).Q, 0);
	const bar = makeProcess('isobaric', s, 30, nR, 1.4);
	near(processEnergy(bar, 1.4).Q, (nR * (bar.b.T - 400) * 1.4) / 0.4);
	const cho = makeProcess('isochoric', s, 700, nR, 1.4);
	near(processEnergy(cho, 1.4).Q, (nR * 300) / 0.4);
	assert.equal(processEnergy(cho, 1.4).W, 0);
	const pts = processPoints(ad, 1.4, 5);
	near(pts[4][1], ad.b.P);
	const carnot = cycleTotals(carnotCycle(nR, 500, 300, 10, 18, 1.4), 1.4);
	near(carnot.efficiency, carnotEfficiency(500, 300));
	near(carnot.qIn - carnot.qOut, carnot.wNet, 1e-9);
	const otto = cycleTotals(ottoCycle(nR, 8, 300, 1500, 40, 1.4), 1.4);
	near(otto.efficiency, ottoEfficiency(8, 1.4));
	near(ottoEfficiency(8, 1.4), 1 - Math.pow(8, -0.4));
});

test('antenna lengths and pattern', () => {
	near(wavelengthOf(146e6), 2.998e8 / 146e6);
	const a = antennaLengths(146);
	near(a.lambda, 2.053424657534247);
	near(a.half, a.lambda / 2);
	near(a.quarter, a.lambda / 4);
	near(dipolePattern(Math.PI / 2), 1);
	near(dipolePattern(0), 0);
	near(dipolePattern(Math.PI / 6, false), 0.5);
	assert.equal(radioBand(146), 'VHF (30–300 MHz)');
	assert.equal(radioBand(462), 'UHF (0.3–3 GHz)');
	assert.equal(radioBand(7), 'HF (3–30 MHz)');
});

test('dimming a light colour', () => {
	assert.equal(dimRgb('rgb(200, 100, 0)', 0.5), 'rgb(100, 50, 0)');
	assert.equal(dimRgb('rgb(200, 100, 0)', 2), 'rgb(200, 100, 0)');
	assert.equal(dimRgb('rgb(200, 100, 0)', 0), 'rgb(0, 0, 0)');
});

test('marks along a polyline', () => {
	const m = marksAlong([[0, 0], [10, 0], [10, 10]], 4);
	assert.deepEqual(m.map((p) => [p.x, p.y, p.ux, p.uy]), [[2, 0, 1, 0], [6, 0, 1, 0], [10, 0, 1, 0], [10, 4, 0, 1], [10, 8, 0, 1]]);
});
