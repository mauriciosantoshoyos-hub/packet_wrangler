// Tests for the physics/astronomy helpers. Run: node --test src/lib/visuals/physviz.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	polarToVec, vecToPolar, projectile, projectileAt, oscStep, simulateOscillator, oscRegime,
	incline, coulombForce, fieldAt, bandOf, photon, wavelengthToRgb, hydrogenLevel,
	hydrogenTransition, solveKepler, orbitPosition, mainSequence, temperatureToRgb, spectralClass
} from './physviz.js';

/** @param {number} a @param {number} b @param {number} tol */
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} not near ${b}`);

test('polar vectors round-trip', () => {
	const v = polarToVec(2, 90);
	near(v.x, 0);
	near(v.y, 2);
	const p = vecToPolar({ x: -1, y: 1 });
	near(p.length, Math.SQRT2);
	near(p.angleDeg, 135);
});

test('projectile range, peak and time', () => {
	const f = projectile(20, 45, 9.81);
	near(f.range, 400 / 9.81);
	near(f.peak, 100 / 9.81);
	near(f.time, (2 * 20 * Math.SQRT1_2) / 9.81);
	const land = projectileAt(20, 45, 9.81, f.time);
	near(land.x, f.range);
	near(land.y, 0, 1e-9);
	const top = projectileAt(20, 45, 9.81, f.time / 2);
	near(top.y, f.peak);
	near(top.vy, 0, 1e-9);
});

test('undamped oscillator keeps its period and energy', () => {
	const p = { m: 1, k: 4, b: 0 };
	const period = (2 * Math.PI) / Math.sqrt(4);
	const dt = 0.001;
	const s = simulateOscillator(p, 1, period, dt);
	const last = s[s.length - 1];
	near(last.x, Math.cos(2 * (s.length - 1) * dt), 1e-6);
	const e0 = 0.5 * p.k;
	const e1 = 0.5 * p.k * last.x ** 2 + 0.5 * p.m * last.v ** 2;
	near(e1, e0, 1e-6);
});

test('oscStep does not mutate its input', () => {
	const s = Object.freeze({ x: 1, v: 0 });
	const next = oscStep(s, { m: 1, k: 1, b: 0 }, 0.1);
	assert.notEqual(next, s);
	assert.equal(s.x, 1);
});

test('damping regimes', () => {
	assert.equal(oscRegime({ m: 1, k: 1, b: 0 }).regime, 'undamped');
	assert.equal(oscRegime({ m: 1, k: 1, b: 1 }).regime, 'underdamped');
	assert.equal(oscRegime({ m: 1, k: 1, b: 2 }).regime, 'critical');
	assert.equal(oscRegime({ m: 1, k: 1, b: 5 }).regime, 'overdamped');
	near(oscRegime({ m: 1, k: 1, b: 1 }).omegaD, Math.sqrt(0.75));
});

test('critically damped matches (1 + ω t) e^(−ω t)', () => {
	const s = simulateOscillator({ m: 1, k: 1, b: 2 }, 1, 3, 0.001);
	const last = s[s.length - 1];
	near(last.x, (1 + last.t) * Math.exp(-last.t), 1e-6);
});

test('incline slides only when tanθ > μ', () => {
	const hold = incline(10, 2, 0.3, 9.81);
	assert.equal(hold.slides, false);
	assert.equal(hold.accel, 0);
	near(hold.friction, hold.along);
	const slide = incline(30, 2, 0.3, 9.81);
	assert.equal(slide.slides, true);
	near(slide.accel, 9.81 * (0.5 - 0.3 * Math.cos(Math.PI / 6)));
	near(slide.criticalDeg, (Math.atan(0.3) * 180) / Math.PI);
});

test('Coulomb force and field', () => {
	near(coulombForce(1e-6, 1e-6, 0.1), 0.8988);
	assert.ok(coulombForce(1e-6, -1e-6, 0.1) < 0);
	const f = fieldAt([{ q: 1e-6, x: 0, y: 0 }], 1, 0);
	near(f.ex, 8988);
	near(f.ey, 0);
	near(f.v, 8988);
	const dipole = fieldAt([{ q: 1e-6, x: -1, y: 0 }, { q: -1e-6, x: 1, y: 0 }], 0, 0);
	near(dipole.v, 0);
	assert.ok(dipole.ex > 0);
});

test('EM bands, photon energy and colour', () => {
	assert.equal(bandOf(5.5e-7).id, 'visible');
	assert.equal(bandOf(10).id, 'radio');
	assert.equal(bandOf(0.01).id, 'microwave');
	assert.equal(bandOf(1e-5).id, 'infrared');
	assert.equal(bandOf(1e-7).id, 'ultraviolet');
	assert.equal(bandOf(1e-9).id, 'xray');
	assert.equal(bandOf(1e-13).id, 'gamma');
	near(photon(5e-7).energyEv, 2.47968);
	near(photon(1).frequency, 2.998e8);
	assert.equal(wavelengthToRgb(300), null);
	assert.match(String(wavelengthToRgb(650)), /^rgb\(255, 0, 0\)$/);
});

test('hydrogen levels and lines', () => {
	near(hydrogenLevel(1), -13.6);
	near(hydrogenLevel(2), -3.4);
	const ha = hydrogenTransition(3, 2);
	assert.equal(ha.series, 'Balmer');
	near(ha.wavelengthNm, 656.5, 1e-3);
	assert.equal(hydrogenTransition(2, 1).series, 'Lyman');
	assert.equal(hydrogenTransition(6, 5).series, 'Pfund');
});

test('Kepler equation is solved', () => {
	for (const e of [0, 0.3, 0.9, 0.99]) {
		for (const M of [0, 0.1, 1, 3, Math.PI, 5, 6.2, 9]) {
			const E = solveKepler(M, e);
			near(E - e * Math.sin(E), M, 1e-9);
		}
	}
	const peri = orbitPosition(0, 0.5, 1);
	near(peri.r, 0.5);
	const apo = orbitPosition(0.5, 0.5, 1);
	near(apo.r, 1.5);
	near(apo.x, -1.5);
});

test('main sequence relations', () => {
	const sun = mainSequence(1);
	near(sun.luminosity, 1);
	near(sun.temperature, 5772);
	near(sun.lifetimeGyr, 10);
	near(mainSequence(2).luminosity, 2 ** 3.5);
	assert.equal(spectralClass(5772), 'G');
	assert.equal(spectralClass(40000), 'O');
	assert.match(temperatureToRgb(6500), /^rgb\(/);
});
