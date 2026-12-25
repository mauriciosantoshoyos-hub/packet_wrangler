// Pure physics and astronomy helpers for the physics/astronomy visuals.
// Every function takes its inputs as parameters, returns new values and never
// mutates what it was given, so each can be tested on its own.

/** Standard gravity in m/s². */
export const G_EARTH = 9.81;
/** Coulomb constant k = 1/(4πε₀) in N·m²/C². */
export const COULOMB_K = 8.988e9;
/** Speed of light in m/s. */
export const C_LIGHT = 2.998e8;
/** h·c in eV·nm, so a photon's energy in eV is HC_EV_NM / wavelength in nm. */
export const HC_EV_NM = 1239.84;
/** Hydrogen ground-state energy magnitude in eV. */
export const RYDBERG_EV = 13.6;

const RAD = Math.PI / 180;

/**
 * @typedef {{ x: number, y: number }} Vec
 */

/**
 * Turn a length and an angle into x and y components.
 * @param {number} length the vector's magnitude
 * @param {number} angleDeg its direction in degrees, counter-clockwise from +x
 * @returns {Vec} the components
 */
export function polarToVec(length, angleDeg) {
	return { x: length * Math.cos(angleDeg * RAD), y: length * Math.sin(angleDeg * RAD) };
}

/**
 * Describe a vector by its length and direction.
 * @param {Vec} v the vector
 * @returns {{ length: number, angleDeg: number }} magnitude and angle in degrees, −180 to 180
 */
export function vecToPolar(v) {
	return { length: Math.hypot(v.x, v.y), angleDeg: Math.atan2(v.y, v.x) / RAD };
}

/**
 * @typedef {{ range: number, peak: number, time: number, vx: number, vy: number }} Flight
 */

/**
 * The key numbers of a projectile launched from ground level, no air resistance.
 * @param {number} speed launch speed in m/s
 * @param {number} angleDeg launch angle above horizontal in degrees
 * @param {number} g gravitational acceleration in m/s² (positive)
 * @returns {Flight} range v²sin2θ/g, peak height v²sin²θ/(2g), flight time 2v·sinθ/g, and the launch velocity components
 */
export function projectile(speed, angleDeg, g) {
	const th = angleDeg * RAD;
	const vx = speed * Math.cos(th);
	const vy = speed * Math.sin(th);
	return {
		range: (speed * speed * Math.sin(2 * th)) / g,
		peak: (vy * vy) / (2 * g),
		time: (2 * vy) / g,
		vx,
		vy
	};
}

/**
 * Where a projectile is, and how fast it moves, at time t.
 * @param {number} speed launch speed in m/s
 * @param {number} angleDeg launch angle in degrees
 * @param {number} g gravitational acceleration in m/s²
 * @param {number} t seconds since launch
 * @returns {{ x: number, y: number, vx: number, vy: number }} position in m and velocity in m/s
 */
export function projectileAt(speed, angleDeg, g, t) {
	const th = angleDeg * RAD;
	const vx = speed * Math.cos(th);
	const vy0 = speed * Math.sin(th);
	return { x: vx * t, y: vy0 * t - 0.5 * g * t * t, vx, vy: vy0 - g * t };
}

/**
 * @typedef {{ x: number, v: number }} OscState
 * @typedef {{ m: number, k: number, b: number }} OscParams
 */

/**
 * The acceleration of a damped mass on a spring: a = (−kx − bv)/m.
 * @param {OscState} s position (m) and velocity (m/s)
 * @param {OscParams} p mass (kg), spring constant (N/m), damping coefficient (kg/s)
 * @returns {number} acceleration in m/s²
 */
function oscAccel(s, p) {
	return (-p.k * s.x - p.b * s.v) / p.m;
}

/**
 * Advance a damped oscillator by one fixed time step (4th-order Runge–Kutta).
 * @param {OscState} s the current position and velocity
 * @param {OscParams} p mass, spring constant and damping coefficient
 * @param {number} dt the step in seconds
 * @returns {OscState} the state dt later
 */
export function oscStep(s, p, dt) {
	const k1 = { x: s.v, v: oscAccel(s, p) };
	const s2 = { x: s.x + (k1.x * dt) / 2, v: s.v + (k1.v * dt) / 2 };
	const k2 = { x: s2.v, v: oscAccel(s2, p) };
	const s3 = { x: s.x + (k2.x * dt) / 2, v: s.v + (k2.v * dt) / 2 };
	const k3 = { x: s3.v, v: oscAccel(s3, p) };
	const s4 = { x: s.x + k3.x * dt, v: s.v + k3.v * dt };
	const k4 = { x: s4.v, v: oscAccel(s4, p) };
	return {
		x: s.x + (dt / 6) * (k1.x + 2 * k2.x + 2 * k3.x + k4.x),
		v: s.v + (dt / 6) * (k1.v + 2 * k2.v + 2 * k3.v + k4.v)
	};
}

/**
 * Simulate a damped oscillator released from rest.
 * @param {OscParams} p mass, spring constant and damping coefficient
 * @param {number} x0 the starting displacement in m (released at rest)
 * @param {number} tMax how long to simulate, in s
 * @param {number} dt the fixed step in s; samples are dt apart
 * @returns {{ t: number, x: number, v: number }[]} one sample per step, starting at t = 0
 */
export function simulateOscillator(p, x0, tMax, dt) {
	const n = Math.max(1, Math.ceil(tMax / dt));
	/** @type {{ t: number, x: number, v: number }[]} */
	const out = [];
	let s = { x: x0, v: 0 };
	for (let i = 0; i <= n; i++) {
		out.push({ t: i * dt, x: s.x, v: s.v });
		s = oscStep(s, p, dt);
	}
	return out;
}

/**
 * Classify a damped oscillator.
 * @param {OscParams} p mass, spring constant and damping coefficient
 * @returns {{ omega0: number, zeta: number, regime: 'undamped' | 'underdamped' | 'critical' | 'overdamped', omegaD: number }}
 *   natural angular frequency √(k/m), damping ratio b/(2√(km)), the regime, and the damped angular frequency (0 unless underdamped)
 */
export function oscRegime(p) {
	const omega0 = Math.sqrt(p.k / p.m);
	const zeta = p.b / (2 * Math.sqrt(p.k * p.m));
	const regime =
		p.b === 0 ? 'undamped' : Math.abs(zeta - 1) < 0.02 ? 'critical' : zeta < 1 ? 'underdamped' : 'overdamped';
	const omegaD = regime === 'underdamped' || regime === 'undamped' ? omega0 * Math.sqrt(1 - zeta * zeta) : 0;
	return { omega0, zeta, regime, omegaD };
}

/**
 * The forces on a block resting on a slope, with one friction coefficient
 * standing in for both static and kinetic friction.
 * @param {number} angleDeg the slope angle in degrees
 * @param {number} m the block's mass in kg
 * @param {number} mu the coefficient of friction
 * @param {number} g gravitational acceleration in m/s²
 * @returns {{ weight: number, normal: number, along: number, friction: number, slides: boolean, accel: number, criticalDeg: number }}
 *   weight mg, normal force mg·cosθ, the weight's down-slope part mg·sinθ, the friction force actually acting (N),
 *   whether it slides (tanθ > μ), its acceleration g(sinθ − μcosθ) or 0, and the angle where sliding starts (arctan μ)
 */
export function incline(angleDeg, m, mu, g) {
	const th = angleDeg * RAD;
	const weight = m * g;
	const normal = weight * Math.cos(th);
	const along = weight * Math.sin(th);
	const slides = Math.tan(th) > mu + 1e-12;
	const friction = slides ? mu * normal : along;
	const accel = slides ? g * (Math.sin(th) - mu * Math.cos(th)) : 0;
	return { weight, normal, along, friction, slides, accel, criticalDeg: Math.atan(mu) / RAD };
}

/**
 * @typedef {{ q: number, x: number, y: number }} Charge  charge in C at a position in m
 */

/**
 * The force between two point charges (Coulomb's law).
 * @param {number} q1 the first charge in C
 * @param {number} q2 the second charge in C
 * @param {number} r their distance apart in m
 * @returns {number} the force in N; positive means they repel, negative that they attract
 */
export function coulombForce(q1, q2, r) {
	return (COULOMB_K * q1 * q2) / (r * r);
}

/**
 * The electric field and potential at a point due to some point charges.
 * @param {readonly Charge[]} charges the charges (C) and their positions (m)
 * @param {number} x the point's x in m
 * @param {number} y the point's y in m
 * @returns {{ ex: number, ey: number, v: number }} field components in N/C and the potential in V
 */
export function fieldAt(charges, x, y) {
	return charges.reduce(
		(acc, c) => {
			const dx = x - c.x;
			const dy = y - c.y;
			const r2 = dx * dx + dy * dy;
			const r = Math.sqrt(r2);
			if (r === 0) return acc;
			const e = (COULOMB_K * c.q) / r2;
			return { ex: acc.ex + (e * dx) / r, ey: acc.ey + (e * dy) / r, v: acc.v + (COULOMB_K * c.q) / r };
		},
		{ ex: 0, ey: 0, v: 0 }
	);
}

/**
 * The bands of the electromagnetic spectrum, longest wavelength first.
 * min and max are wavelengths in m.
 */
export const EM_BANDS = Object.freeze([
	{ id: 'radio', name: 'Radio', min: 1, max: Infinity },
	{ id: 'microwave', name: 'Microwave', min: 1e-3, max: 1 },
	{ id: 'infrared', name: 'Infrared', min: 7e-7, max: 1e-3 },
	{ id: 'visible', name: 'Visible', min: 3.8e-7, max: 7e-7 },
	{ id: 'ultraviolet', name: 'Ultraviolet', min: 1e-8, max: 3.8e-7 },
	{ id: 'xray', name: 'X-ray', min: 1e-11, max: 1e-8 },
	{ id: 'gamma', name: 'Gamma', min: 0, max: 1e-11 }
]);

/**
 * Which band of the spectrum a wavelength falls in.
 * @param {number} lambda the wavelength in m
 * @returns {{ id: string, name: string, min: number, max: number }} the band
 */
export function bandOf(lambda) {
	return EM_BANDS.find((b) => lambda >= b.min) ?? EM_BANDS[EM_BANDS.length - 1];
}

/**
 * A photon's frequency and energy.
 * @param {number} lambda the wavelength in m
 * @returns {{ frequency: number, energyEv: number }} frequency c/λ in Hz and energy hc/λ in eV
 */
export function photon(lambda) {
	return { frequency: C_LIGHT / lambda, energyEv: HC_EV_NM / (lambda * 1e9) };
}

/**
 * The colour of visible light (an approximation after Dan Bruton), dimmed
 * near the ends of the visible range where the eye is less sensitive.
 * @param {number} nm the wavelength in nm
 * @returns {string | null} a CSS rgb() colour, or null outside 380–750 nm
 */
export function wavelengthToRgb(nm) {
	if (!(nm >= 380 && nm <= 750)) return null;
	/** @type {[number, number, number]} */
	const [r, g, b] =
		nm < 440 ? [(440 - nm) / 60, 0, 1]
		: nm < 490 ? [0, (nm - 440) / 50, 1]
		: nm < 510 ? [0, 1, (510 - nm) / 20]
		: nm < 580 ? [(nm - 510) / 70, 1, 0]
		: nm < 645 ? [1, (645 - nm) / 65, 0]
		: [1, 0, 0];
	const edge = nm < 420 ? 0.3 + (0.7 * (nm - 380)) / 40 : nm > 700 ? 0.3 + (0.7 * (750 - nm)) / 50 : 1;
	const ch = (/** @type {number} */ c) => Math.round(255 * Math.pow(c * edge, 0.8));
	return `rgb(${ch(r)}, ${ch(g)}, ${ch(b)})`;
}

/**
 * A hydrogen energy level, Eₙ = −13.6 eV / n².
 * @param {number} n the principal quantum number, 1 or more
 * @returns {number} the energy in eV
 */
export function hydrogenLevel(n) {
	return -RYDBERG_EV / (n * n);
}

const SERIES = Object.freeze(['Lyman', 'Balmer', 'Paschen', 'Brackett', 'Pfund', 'Humphreys']);

/**
 * The photon given off when hydrogen's electron drops between levels.
 * @param {number} upper the level it starts on
 * @param {number} lower the level it ends on (below upper)
 * @returns {{ energyEv: number, wavelengthNm: number, series: string }} photon energy in eV, wavelength 1240 eV·nm / ΔE, and the series named by the lower level
 */
export function hydrogenTransition(upper, lower) {
	const energyEv = hydrogenLevel(upper) - hydrogenLevel(lower);
	return { energyEv, wavelengthNm: HC_EV_NM / energyEv, series: SERIES[lower - 1] ?? `n = ${lower}` };
}

/**
 * Solve Kepler's equation M = E − e·sinE for the eccentric anomaly E (Newton's method).
 * @param {number} meanAnomaly M in radians (grows uniformly with time)
 * @param {number} e the eccentricity, 0 to below 1
 * @returns {number} E in radians
 */
export function solveKepler(meanAnomaly, e) {
	// Work with M in [0, 2π); starting from π converges for every e below 1.
	const turns = Math.floor(meanAnomaly / (2 * Math.PI));
	const M = meanAnomaly - turns * 2 * Math.PI;
	let E = e < 0.8 ? M : Math.PI;
	for (let i = 0; i < 50; i++) {
		const f = E - e * Math.sin(E) - M;
		const step = f / (1 - e * Math.cos(E));
		E -= step;
		if (Math.abs(step) < 1e-12) break;
	}
	return E + turns * 2 * Math.PI;
}

/**
 * Where a body is on its elliptical orbit at a given fraction of its period,
 * measured from the focus the star sits at. Perihelion is at phase 0, on +x.
 * @param {number} phase the fraction of the period since perihelion (any real; wraps)
 * @param {number} e the eccentricity, 0 to below 1
 * @param {number} a the semi-major axis (any length unit)
 * @returns {{ x: number, y: number, r: number, E: number }} position relative to the star, distance from it, and the eccentric anomaly
 */
export function orbitPosition(phase, e, a) {
	const M = 2 * Math.PI * (phase - Math.floor(phase));
	const E = solveKepler(M, e);
	const b = a * Math.sqrt(1 - e * e);
	return { x: a * (Math.cos(E) - e), y: b * Math.sin(E), r: a * (1 - e * Math.cos(E)), E };
}

/**
 * Rough main-sequence relations for a star of a given mass.
 * These are textbook approximations, not stellar models.
 * @param {number} mass the star's mass in solar masses
 * @returns {{ luminosity: number, temperature: number, lifetimeGyr: number }}
 *   luminosity in suns (M^3.5), surface temperature in K (5772·M^0.505), and main-sequence lifetime in billions of years (10·M^−2.5)
 */
export function mainSequence(mass) {
	return {
		luminosity: Math.pow(mass, 3.5),
		temperature: 5772 * Math.pow(mass, 0.505),
		lifetimeGyr: 10 * Math.pow(mass, -2.5)
	};
}

/**
 * The approximate colour of a star (a blackbody) at a temperature,
 * after Tanner Helland's fit.
 * @param {number} kelvin the surface temperature in K
 * @returns {string} a CSS rgb() colour
 */
export function temperatureToRgb(kelvin) {
	const t = Math.min(40000, Math.max(1000, kelvin)) / 100;
	const cl = (/** @type {number} */ v) => Math.round(Math.min(255, Math.max(0, v)));
	const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
	const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
	const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
	return `rgb(${cl(r)}, ${cl(g)}, ${cl(b)})`;
}

/**
 * The spectral class (O B A F G K M) of a star at a surface temperature.
 * @param {number} kelvin the surface temperature in K
 * @returns {string} the class letter
 */
export function spectralClass(kelvin) {
	return kelvin >= 30000 ? 'O' : kelvin >= 10000 ? 'B' : kelvin >= 7500 ? 'A' : kelvin >= 6000 ? 'F' : kelvin >= 5200 ? 'G' : kelvin >= 3700 ? 'K' : 'M';
}
