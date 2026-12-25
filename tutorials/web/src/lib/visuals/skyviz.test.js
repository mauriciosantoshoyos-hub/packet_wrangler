// Tests for the sky helpers. Run: node --test src/lib/visuals/skyviz.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	STARS, CONSTELLATIONS, equatorialToHorizontal, domeXY, eclipticToEquatorial, clipToHorizon,
	starRadius, formatHM, clock12, phaseName, moonPhase, solarDeclination, noonAltitude, dayLength,
	seasonOf, dayToDate, parallax, OBLIQUITY
} from './skyviz.js';

/** @param {number} a @param {number} b @param {number} tol */
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);
/** @param {string} id */
const star = (id) => {
	const s = STARS.find((x) => x.id === id);
	assert.ok(s, id);
	return s;
};

test('every constellation line names a known star, and ids are unique', () => {
	const ids = new Set(STARS.map((s) => s.id));
	assert.equal(ids.size, STARS.length);
	for (const c of CONSTELLATIONS) for (const [a, b] of c.lines) assert.ok(ids.has(a) && ids.has(b), `${c.name}: ${a}–${b}`);
	near(star('mintaka').dec, -(17 / 60 + 57 / 3600));
});

test('Polaris stands at an altitude about equal to the latitude, almost due north', () => {
	const p = star('polaris');
	for (const lat of [10, 25, 40, 60]) {
		for (const lst of [0, 6, 12, 18]) {
			const { alt, az } = equatorialToHorizontal(p.ra, p.dec, lat, lst);
			near(alt, lat, 0.8);
			assert.ok(az < 2 || az > 358, `az ${az}`);
		}
	}
	assert.ok(equatorialToHorizontal(p.ra, p.dec, -30, 3).alt < 0);
});

test('a star on the meridian is due south at the right altitude; it rises in the east and sets in the west', () => {
	const transit = equatorialToHorizontal(6, 0, 40, 6);
	near(transit.alt, 50, 1e-9);
	near(transit.az, 180, 1e-9);
	near(equatorialToHorizontal(6, 0, 40, 0).az, 90, 1e-9); // 6 h before transit: rising due east
	near(equatorialToHorizontal(6, 0, 40, 0).alt, 0, 1e-9);
	near(equatorialToHorizontal(6, 0, 40, 12).az, 270, 1e-9); // 6 h after: setting due west
	near(equatorialToHorizontal(0, 30, 30, 0).alt, 90, 1e-9); // dec = lat on the meridian: zenith
});

test('dome projection: zenith at centre, north up, east left', () => {
	near(domeXY(90, 0, 100).x, 0);
	near(domeXY(90, 0, 100).y, 0);
	near(domeXY(0, 0, 100).y, -100);
	near(domeXY(0, 90, 100).x, -100);
	near(domeXY(0, 270, 100).x, 100);
	near(domeXY(45, 180, 100).y, 50);
});

test('ecliptic: equinox points on the equator, solstice points at ±obliquity', () => {
	near(eclipticToEquatorial(0).dec, 0);
	near(eclipticToEquatorial(90).dec, OBLIQUITY, 1e-9);
	near(eclipticToEquatorial(90).ra, 6, 1e-9);
	near(eclipticToEquatorial(270).dec, -OBLIQUITY, 1e-9);
	near(eclipticToEquatorial(180).ra, 12, 1e-9);
});

test('clipToHorizon keeps the visible runs and adds the crossings', () => {
	const pts = [{ alt: -10, az: 0 }, { alt: 10, az: 10 }, { alt: 20, az: 20 }, { alt: -20, az: 30 }];
	const runs = clipToHorizon(pts);
	assert.equal(runs.length, 1);
	assert.equal(runs[0].length, 4);
	near(runs[0][0].alt, 0);
	near(runs[0][0].az, 5);
	near(runs[0][3].az, 25);
	near(clipToHorizon([{ alt: 10, az: 355 }, { alt: -10, az: 5 }])[0][1].az, 0);
	assert.deepEqual(clipToHorizon([{ alt: -1, az: 0 }, { alt: -2, az: 1 }]), []);
});

test('formatting helpers', () => {
	assert.equal(formatHM(6.0833), '6h 05m');
	assert.equal(formatHM(24), '0h 00m');
	assert.equal(clock12(12), 'noon');
	assert.equal(clock12(0), 'midnight');
	assert.equal(clock12(18.5), '6:30 pm');
	assert.equal(clock12(6), '6:00 am');
	assert.ok(starRadius(-1.46) > starRadius(1) && starRadius(1) > starRadius(3));
	assert.equal(dayToDate(1), 'Jan 1');
	assert.equal(dayToDate(172), 'Jun 21');
	assert.equal(dayToDate(365), 'Dec 31');
});

test('Moon phases: names, lit fraction and rise times', () => {
	const P = 29.53;
	assert.equal(phaseName(0), 'new moon');
	assert.equal(phaseName(3), 'waxing crescent');
	assert.equal(phaseName(P / 4), 'first quarter');
	assert.equal(phaseName(11), 'waxing gibbous');
	assert.equal(phaseName(P / 2), 'full moon');
	assert.equal(phaseName(18), 'waning gibbous');
	assert.equal(phaseName((3 * P) / 4), 'last quarter');
	assert.equal(phaseName(26), 'waning crescent');
	assert.equal(phaseName(P - 0.2), 'new moon');
	near(moonPhase(0).fraction, 0);
	near(moonPhase(P / 4).fraction, 0.5, 1e-9);
	near(moonPhase(P / 2).fraction, 1, 1e-9);
	near(moonPhase(P / 4).riseHour, 12, 1e-9); // first quarter rises around noon
	near(moonPhase(P / 2).riseHour, 18, 1e-9); // full moon rises around sunset
	near(moonPhase(P / 2).highestHour, 0, 1e-9); // and is highest at midnight
	assert.equal(moonPhase(P + 1).age.toFixed(6), (1).toFixed(6));
	assert.ok(moonPhase(5).waxing && !moonPhase(20).waxing);
});

test('Sun: declination, noon altitude and day length at 40° N', () => {
	near(solarDeclination(172), 23.44, 0.05);
	near(solarDeclination(355), -23.44, 0.1);
	near(solarDeclination(81), 0, 0.5);
	near(noonAltitude(40, solarDeclination(172)), 73.4, 0.1);
	near(noonAltitude(40, solarDeclination(355)), 26.6, 0.1);
	near(dayLength(40, solarDeclination(172)), 15, 0.3);
	near(dayLength(40, solarDeclination(355)), 9.2, 0.3);
	near(dayLength(0, 23.44), 12, 1e-9);
	near(dayLength(40, 0), 12, 1e-9);
});

test('polar day and night', () => {
	assert.equal(dayLength(70, 23.44), 24);
	assert.equal(dayLength(70, -23.44), 0);
	assert.equal(dayLength(-80, 23.44), 0);
	assert.equal(dayLength(90, 10), 24);
	assert.ok(noonAltitude(80, -23.44) < 0);
});

test('seasons are opposite in the two hemispheres', () => {
	assert.equal(seasonOf(200, true), 'summer');
	assert.equal(seasonOf(200, false), 'winter');
	assert.equal(seasonOf(10, true), 'winter');
	assert.equal(seasonOf(100, true), 'spring');
	assert.equal(seasonOf(300, false), 'spring');
});

test('parallax: p = 1/d, 1 pc = 3.26 ly', () => {
	near(parallax(1).arcsec, 1);
	near(parallax(4).arcsec, 0.25);
	near(parallax(10).mas, 100, 1e-9);
	near(parallax(1.3).arcsec, 0.769, 0.001); // Proxima Centauri
	near(parallax(10).lightYears, 32.6, 1e-9);
});
