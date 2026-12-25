// Pure helpers for the optics, waves, pendulum, magnetism, thermodynamics and
// antenna visuals. Every function takes its inputs as parameters, returns new
// values and never mutates what it was given, so each can be tested alone.

import { C_LIGHT } from './physviz.js';

export { C_LIGHT };

/** Permeability of free space μ₀ = 4π×10⁻⁷ in T·m/A. */
export const MU0 = 4 * Math.PI * 1e-7;
/** Heat-capacity ratio γ for a diatomic ideal gas such as air. */
export const GAMMA_AIR = 1.4;
/** Gas constant R in J/(mol·K); with P in kPa and V in L, P·V is in J. */
export const R_GAS = 8.314;

const RAD = Math.PI / 180;

// ── Lenses and mirrors ────────────────────────────────────────────────

/**
 * @typedef {{ di: number, m: number, real: boolean, atInfinity: boolean }} Image
 */

/**
 * Where a thin lens or a mirror puts the image, from 1/f = 1/do + 1/di.
 * Sign convention: real is positive. f > 0 for a converging lens or concave
 * mirror, f < 0 for a diverging lens or convex mirror; di > 0 is a real image
 * (beyond a lens, in front of a mirror), di < 0 a virtual one.
 * @param {number} f the focal length (any length unit)
 * @param {number} dObj the object's distance from the lens or mirror, positive
 * @returns {Image} image distance di, magnification m = −di/do, whether the image is real, and whether it is at infinity (object at F)
 */
export function imageOf(f, dObj) {
	if (Math.abs(dObj - f) < 1e-12 * Math.max(1, Math.abs(f))) {
		return { di: Infinity, m: Infinity, real: false, atInfinity: true };
	}
	const di = (f * dObj) / (dObj - f);
	return { di, m: -di / dObj, real: di > 0, atInfinity: false };
}

/**
 * The focal length of a spherical mirror, f = R/2 (paraxial rays).
 * @param {number} radius the radius of curvature, signed like f
 * @returns {number} the focal length
 */
export function mirrorFocal(radius) {
	return radius / 2;
}

/**
 * @typedef {[number, number]} Pt
 * @typedef {{ name: string, from: Pt, hit: Pt, dir: Pt, guide: [Pt, Pt] | null }} Ray
 */

/**
 * The three principal rays from the top of an object, in the optic's own
 * coordinates: the lens or mirror is the line x = 0, the object stands at
 * x = −do with its top at height h, and y is up. For a mirror the image
 * point is at x = −di (in front when real).
 * Lens: parallel → through F′, through the centre (undeviated), through F → parallel.
 * Mirror: parallel → through F, through C → back on itself (to the vertex when
 * the object sits at C), through F → parallel.
 * @param {'lens' | 'mirror'} optic which kind of element
 * @param {number} f the signed focal length (see imageOf)
 * @param {number} dObj the object distance, positive
 * @param {number} h the object height
 * @returns {Ray[]} each ray's start, where it meets the element, its outgoing direction, and an optional faint guide line (from the focal point it is aimed at or comes from) when that point is not on the drawn path
 */
export function principalRays(optic, f, dObj, h) {
	/** @type {Pt} */
	const top = [-dObj, h];
	const sf = Math.sign(f);
	const out = optic === 'lens' ? 1 : -1; // light leaves to the right through a lens, back left off a mirror
	/** @type {Ray[]} */
	const rays = [];
	// 1. Parallel to the axis, then through (or as if from) the focal point on the far side of the path.
	rays.push({
		name: optic === 'lens' ? 'parallel → F′' : 'parallel → F',
		from: top,
		hit: [0, h],
		dir: [out * Math.abs(f), -h * sf],
		// Diverging lens and convex mirror: the ray leaves as if it came from a focal point it never reaches.
		guide: f < 0 ? [[optic === 'lens' ? f : -f, 0], [0, h]] : null
	});
	// 2. Lens: through the centre, undeviated. Mirror: along a line through C, straight back; to the vertex when the object is at C.
	if (optic === 'lens') {
		rays.push({ name: 'through centre', from: top, hit: [0, 0], dir: [dObj, -h], guide: null });
	} else {
		const yc = Math.abs(dObj - 2 * f) > 1e-9 ? (-2 * f * h) / (dObj - 2 * f) : Infinity;
		if (Number.isFinite(yc) && Math.abs(yc) <= 4 * Math.abs(h)) {
			rays.push({ name: 'through C → back', from: top, hit: [0, yc], dir: [-dObj, h - yc], guide: f < 0 ? [[0, yc], [-2 * f, 0]] : null });
		} else {
			rays.push({ name: 'to vertex', from: top, hit: [0, 0], dir: [-dObj, -h], guide: null });
		}
	}
	// 3. Along the line through the near-side focal point F (x = −f), then parallel to the axis.
	const yl = (-h * f) / (dObj - f);
	if (Number.isFinite(yl)) {
		/** @type {[Pt, Pt] | null} */
		const guide = f > 0 ? (dObj < f ? [[-f, 0], top] : null) : [[0, yl], [-f, 0]];
		rays.push({ name: 'through F → parallel', from: top, hit: [0, yl], dir: [out, 0], guide });
	}
	return rays;
}

// ── Refraction ────────────────────────────────────────────────────────

/**
 * The critical angle for light going from index n1 into a lower index n2.
 * @param {number} n1 the index of the medium the light is in
 * @param {number} n2 the index of the medium beyond the boundary
 * @returns {number | null} asin(n2/n1) in degrees, or null when n1 ≤ n2 (no total internal reflection)
 */
export function criticalAngle(n1, n2) {
	return n1 > n2 ? Math.asin(n2 / n1) / RAD : null;
}

/**
 * Snell's law, n1 sin θ1 = n2 sin θ2.
 * @param {number} n1 the index of the incoming side
 * @param {number} n2 the index of the far side
 * @param {number} theta1Deg the angle of incidence from the normal, in degrees
 * @returns {{ theta2Deg: number | null, tir: boolean }} the refraction angle in degrees (null under total internal reflection) and whether all the light reflects
 */
export function snell(n1, n2, theta1Deg) {
	const s = (n1 / n2) * Math.sin(theta1Deg * RAD);
	if (s > 1) return { theta2Deg: null, tir: true };
	return { theta2Deg: Math.asin(s) / RAD, tir: false };
}

/**
 * The fraction of unpolarised light reflected at a boundary (Fresnel equations).
 * @param {number} n1 the index of the incoming side
 * @param {number} n2 the index of the far side
 * @param {number} theta1Deg the angle of incidence in degrees
 * @returns {number} the reflectance, 0 to 1 (1 under total internal reflection)
 */
export function reflectance(n1, n2, theta1Deg) {
	const r = snell(n1, n2, theta1Deg);
	if (r.tir || r.theta2Deg === null) return 1;
	const c1 = Math.cos(theta1Deg * RAD);
	const c2 = Math.cos(r.theta2Deg * RAD);
	const rs = (n1 * c1 - n2 * c2) / (n1 * c1 + n2 * c2);
	const rp = (n1 * c2 - n2 * c1) / (n1 * c2 + n2 * c1);
	return (rs * rs + rp * rp) / 2;
}

// ── Interference ──────────────────────────────────────────────────────

/**
 * Path difference r1 − r2 from two sources at (0, +d/2) and (0, −d/2).
 * @param {number} d the source separation
 * @param {number} x the point's distance along the axis
 * @param {number} y the point's height (y up)
 * @returns {number} r1 − r2 in the same unit
 */
export function pathDifference(d, x, y) {
	return Math.hypot(x, y - d / 2) - Math.hypot(x, y + d / 2);
}

/**
 * Time-averaged intensity of two equal in-phase sources, relative to the brightest.
 * @param {number} d the source separation
 * @param {number} lambda the wavelength, same unit
 * @param {number} x the point's distance along the axis
 * @param {number} y the point's height
 * @returns {number} cos²(π Δr / λ), 1 where crests always meet crests, 0 where crests meet troughs
 */
export function twoSourceIntensity(d, lambda, x, y) {
	const c = Math.cos((Math.PI * pathDifference(d, x, y)) / lambda);
	return c * c;
}

/**
 * The curve where the path difference r1 − r2 is a fixed amount: a
 * hyperbola with the sources as foci. Bright lines have Δ = mλ, dark lines Δ = (m + ½)λ.
 * @param {number} d the source separation
 * @param {number} delta the path difference r1 − r2, with |delta| < d
 * @param {number} x the distance along the axis
 * @returns {number} the height y on that curve at x (NaN if |delta| ≥ d)
 */
export function hyperbolaY(d, delta, x) {
	const a = Math.abs(delta) / 2;
	const c = d / 2;
	if (!(a < c)) return NaN;
	if (a === 0) return 0;
	const b2 = c * c - a * a;
	// r1 − r2 > 0 means farther from the top source, so the curve lies below the axis.
	return -Math.sign(delta) * a * Math.sqrt(1 + (x * x) / b2);
}

/**
 * Double-slit fringe spacing in the small-angle limit, y = λL/d.
 * @param {number} lambda the wavelength in m
 * @param {number} screen the slit-to-screen distance L in m
 * @param {number} d the slit separation in m
 * @returns {number} the distance between neighbouring bright fringes in m
 */
export function fringeSpacing(lambda, screen, d) {
	return (lambda * screen) / d;
}

/**
 * Double-slit intensity on the screen (small angles), relative to the centre.
 * @param {number} y the height on the screen in m
 * @param {number} lambda the wavelength in m
 * @param {number} screen the slit-to-screen distance L in m
 * @param {number} d the slit separation in m
 * @param {number} [width] the slit width a in m; when given, the single-slit envelope sinc²(πay/(λL)) is applied
 * @returns {number} cos²(πdy/(λL)), times the envelope if a width is given; 0 to 1
 */
export function doubleSlitIntensity(y, lambda, screen, d, width = 0) {
	const c = Math.cos((Math.PI * d * y) / (lambda * screen));
	if (!(width > 0)) return c * c;
	const beta = (Math.PI * width * y) / (lambda * screen);
	const s = beta === 0 ? 1 : Math.sin(beta) / beta;
	return c * c * s * s;
}

// ── Pendulum ──────────────────────────────────────────────────────────

/**
 * @typedef {{ t: number, theta: number, omega: number }} Swing
 */

/**
 * One fixed RK4 step of the full pendulum equation θ″ = −(g/L) sin θ.
 * @param {Swing} s the current time, angle (rad) and angular speed (rad/s)
 * @param {number} dt the time step in s
 * @param {number} length the pendulum length L in m
 * @param {number} g the gravitational acceleration in m/s²
 * @returns {Swing} the state dt later
 */
export function pendulumStep(s, dt, length, g) {
	const k = g / length;
	/** @param {number} th */
	const acc = (th) => -k * Math.sin(th);
	const k1t = s.omega;
	const k1w = acc(s.theta);
	const k2t = s.omega + (dt / 2) * k1w;
	const k2w = acc(s.theta + (dt / 2) * k1t);
	const k3t = s.omega + (dt / 2) * k2w;
	const k3w = acc(s.theta + (dt / 2) * k2t);
	const k4t = s.omega + dt * k3w;
	const k4w = acc(s.theta + dt * k3t);
	return {
		t: s.t + dt,
		theta: s.theta + (dt / 6) * (k1t + 2 * k2t + 2 * k3t + k4t),
		omega: s.omega + (dt / 6) * (k1w + 2 * k2w + 2 * k3w + k4w)
	};
}

/**
 * Swing a pendulum released from rest and record every step.
 * @param {number} length the length L in m
 * @param {number} g the gravitational acceleration in m/s²
 * @param {number} theta0 the release angle in rad
 * @param {number} tMax how long to simulate, in s
 * @param {number} dt the fixed step in s
 * @returns {Swing[]} the states from t = 0 to tMax
 */
export function simulatePendulum(length, g, theta0, tMax, dt) {
	const n = Math.ceil(tMax / dt);
	/** @type {Swing[]} */
	const out = [{ t: 0, theta: theta0, omega: 0 }];
	for (let i = 0; i < n; i++) out.push(pendulumStep(out[i], dt, length, g));
	return out;
}

/**
 * Measure the period of a simulated swing from its first two downward
 * crossings of θ = 0 (linear interpolation between steps).
 * @param {Swing[]} samples the states, released from rest at a positive angle
 * @returns {number} the period in s, or NaN if fewer than two crossings were recorded
 */
export function measurePeriod(samples) {
	/** @type {number[]} */
	const cross = [];
	for (let i = 1; i < samples.length && cross.length < 2; i++) {
		const a = samples[i - 1];
		const b = samples[i];
		if (a.theta > 0 && b.theta <= 0) cross.push(a.t + ((b.t - a.t) * a.theta) / (a.theta - b.theta));
	}
	return cross.length === 2 ? cross[1] - cross[0] : NaN;
}

/**
 * The small-angle period T = 2π√(L/g).
 * @param {number} length the length L in m
 * @param {number} g the gravitational acceleration in m/s²
 * @returns {number} the period in s
 */
export function smallAnglePeriod(length, g) {
	return 2 * Math.PI * Math.sqrt(length / g);
}

/**
 * The exact period at any amplitude, 2π√(L/g) / AGM(1, cos(θ0/2)).
 * @param {number} length the length L in m
 * @param {number} g the gravitational acceleration in m/s²
 * @param {number} theta0 the amplitude in rad, below π
 * @returns {number} the period in s
 */
export function exactPendulumPeriod(length, g, theta0) {
	let a = 1;
	let b = Math.cos(theta0 / 2);
	for (let i = 0; i < 30 && Math.abs(a - b) > 1e-15; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
	return smallAnglePeriod(length, g) / a;
}

// ── Magnetism ─────────────────────────────────────────────────────────

/**
 * The field of a long straight wire, B = μ₀I/(2πr).
 * @param {number} current the current I in A
 * @param {number} r the distance from the wire in m
 * @returns {number} the field strength in T
 */
export function wireField(current, r) {
	return (MU0 * current) / (2 * Math.PI * r);
}

/**
 * The field at the centre of a circular loop, B = μ₀I/(2a).
 * @param {number} current the current I in A
 * @param {number} radius the loop radius a in m
 * @returns {number} the field strength in T
 */
export function loopCentreField(current, radius) {
	return (MU0 * current) / (2 * radius);
}

/**
 * The field inside a long solenoid, B = μ₀nI.
 * @param {number} turnsPerMetre the winding density n in turns/m
 * @param {number} current the current I in A
 * @returns {number} the field strength in T
 */
export function solenoidField(turnsPerMetre, current) {
	return MU0 * turnsPerMetre * current;
}

/**
 * @typedef {{ x0: number, a: number }} Loop a circular loop whose axis is the x-axis, centred at x0 with radius a (m)
 */

/**
 * The field in the plane of the screen (z = 0) from circular loops whose
 * axis lies along x, by summing Biot–Savart over short straight pieces.
 * Positive current comes out of the screen at the top of each loop (y = +a).
 * @param {Loop[]} loops the loops
 * @param {number} current the current I in A, the same in every loop
 * @param {number} x the point's x in m
 * @param {number} y the point's y in m
 * @param {number} [pieces] how many pieces each loop is cut into
 * @returns {{ bx: number, by: number }} the field components in T
 */
export function loopsField(loops, current, x, y, pieces = 48) {
	let bx = 0;
	let by = 0;
	const k = (MU0 * current) / (4 * Math.PI);
	const dphi = (2 * Math.PI) / pieces;
	for (const { x0, a } of loops) {
		for (let i = 0; i < pieces; i++) {
			const phi = (i + 0.5) * dphi;
			const c = Math.cos(phi);
			const s = Math.sin(phi);
			// Piece at (x0, a cos φ, a sin φ), pointing along (0, −sin φ, cos φ).
			const dly = -a * s * dphi;
			const dlz = a * c * dphi;
			const rx = x - x0;
			const ry = y - a * c;
			const rz = -a * s;
			const r3 = Math.pow(rx * rx + ry * ry + rz * rz, 1.5);
			// dl × r, x and y parts (dl has no x part).
			bx += (k * (dly * rz - dlz * ry)) / r3;
			by += (k * (dlz * rx)) / r3;
		}
	}
	return { bx, by };
}

/**
 * Trace one field line through a 2-D field with midpoint steps of fixed
 * length. Stops when it leaves the box, comes near a stop point, closes on
 * itself, or runs out of steps.
 * @param {(x: number, y: number) => { bx: number, by: number }} field the field at a point
 * @param {Pt} seed where the line starts
 * @param {{ step: number, maxSteps: number, box: [number, number, number, number], stops: Pt[], stopRadius: number, backward?: boolean }} opts step length, step limit, box [x0, y0, x1, y1], points to stop near (conductors) and how near, and whether to follow the field backwards
 * @returns {{ points: Pt[], closed: boolean }} the line's points from the seed, and whether it came back to the seed
 */
export function traceFieldLine(field, seed, opts) {
	const sign = opts.backward ? -1 : 1;
	const [x0, y0, x1, y1] = opts.box;
	/** @param {number} x @param {number} y @returns {Pt | null} */
	const unit = (x, y) => {
		const b = field(x, y);
		const m = Math.hypot(b.bx, b.by);
		return m > 0 ? [(sign * b.bx) / m, (sign * b.by) / m] : null;
	};
	/** @type {Pt[]} */
	const points = [seed];
	let [x, y] = seed;
	for (let i = 0; i < opts.maxSteps; i++) {
		const u1 = unit(x, y);
		if (!u1) break;
		const u2 = unit(x + (u1[0] * opts.step) / 2, y + (u1[1] * opts.step) / 2);
		if (!u2) break;
		x += u2[0] * opts.step;
		y += u2[1] * opts.step;
		points.push([x, y]);
		if (i > 8 && Math.hypot(x - seed[0], y - seed[1]) < opts.step * 0.9) return { points: [...points, seed], closed: true };
		if (x < x0 || x > x1 || y < y0 || y > y1) break;
		if (opts.stops.some(([sx, sy]) => Math.hypot(x - sx, y - sy) < opts.stopRadius)) break;
	}
	return { points, closed: false };
}

// ── Ideal gas processes ───────────────────────────────────────────────

/**
 * @typedef {{ P: number, V: number, T: number }} GasState pressure in kPa, volume in L, temperature in K
 * @typedef {'isothermal' | 'adiabatic' | 'isobaric' | 'isochoric'} ProcessKind
 * @typedef {{ kind: ProcessKind, a: GasState, b: GasState }} Process
 */

/**
 * A gas state from its volume and temperature, using PV = nRT.
 * @param {number} nR moles times R, in J/K (P in kPa times V in L gives J)
 * @param {number} V the volume in L
 * @param {number} T the temperature in K
 * @returns {GasState} the full state
 */
export function gasState(nR, V, T) {
	return { P: (nR * T) / V, V, T };
}

/**
 * Pressure along a process at a given volume (or, for isochoric, a given fraction of the way).
 * @param {Process} p the process
 * @param {number} gamma the heat-capacity ratio γ
 * @param {number} n how many points to return, 2 or more
 * @returns {Pt[]} [V, P] points from state a to state b
 */
export function processPoints(p, gamma, n = 40) {
	const { a, b } = p;
	return Array.from({ length: n }, (_, i) => {
		const s = i / (n - 1);
		if (p.kind === 'isochoric') return /** @type {Pt} */ ([a.V, a.P + (b.P - a.P) * s]);
		const V = a.V + (b.V - a.V) * s;
		const P = p.kind === 'isothermal' ? (a.P * a.V) / V : p.kind === 'adiabatic' ? a.P * Math.pow(a.V / V, gamma) : a.P;
		return /** @type {Pt} */ ([V, P]);
	});
}

/**
 * The first law for one process: ΔU = Q − W, with W the work done by the gas.
 * @param {Process} p the process
 * @param {number} gamma the heat-capacity ratio γ (ΔU = Δ(PV)/(γ−1) for an ideal gas)
 * @returns {{ W: number, Q: number, dU: number }} work by the gas, heat into the gas and change in internal energy, all in J
 */
export function processEnergy(p, gamma) {
	const { a, b } = p;
	const dU = (b.P * b.V - a.P * a.V) / (gamma - 1);
	const W =
		p.kind === 'isothermal' ? a.P * a.V * Math.log(b.V / a.V)
		: p.kind === 'adiabatic' ? (a.P * a.V - b.P * b.V) / (gamma - 1)
		: p.kind === 'isobaric' ? a.P * (b.V - a.V)
		: 0;
	return { W, Q: p.kind === 'adiabatic' ? 0 : dU + W, dU };
}

/**
 * One process starting from a given state.
 * @param {ProcessKind} kind which process
 * @param {GasState} start the starting state
 * @param {number} end the final volume in L, or for isochoric the final temperature in K
 * @param {number} nR moles times R in J/K
 * @param {number} gamma the heat-capacity ratio γ
 * @returns {Process} the process with both end states
 */
export function makeProcess(kind, start, end, nR, gamma) {
	const b =
		kind === 'isochoric' ? gasState(nR, start.V, end)
		: kind === 'isothermal' ? gasState(nR, end, start.T)
		: kind === 'adiabatic' ? gasState(nR, end, start.T * Math.pow(start.V / end, gamma - 1))
		: gasState(nR, end, (start.P * end) / nR);
	return { kind, a: start, b };
}

/**
 * A Carnot cycle: isothermal expansion at Th, adiabatic expansion to Tc,
 * isothermal compression at Tc, adiabatic compression back to Th.
 * @param {number} nR moles times R in J/K
 * @param {number} th the hot temperature in K
 * @param {number} tc the cold temperature in K, below th
 * @param {number} v1 the volume at the start of the hot expansion, in L
 * @param {number} v2 the volume at its end, in L, above v1
 * @param {number} gamma the heat-capacity ratio γ
 * @returns {Process[]} the four steps 1→2, 2→3, 3→4, 4→1
 */
export function carnotCycle(nR, th, tc, v1, v2, gamma) {
	const k = Math.pow(th / tc, 1 / (gamma - 1));
	const s1 = gasState(nR, v1, th);
	const s2 = gasState(nR, v2, th);
	const s3 = gasState(nR, v2 * k, tc);
	const s4 = gasState(nR, v1 * k, tc);
	return [
		{ kind: 'isothermal', a: s1, b: s2 },
		{ kind: 'adiabatic', a: s2, b: s3 },
		{ kind: 'isothermal', a: s3, b: s4 },
		{ kind: 'adiabatic', a: s4, b: s1 }
	];
}

/**
 * An Otto cycle (petrol engine): adiabatic compression, heat added at
 * constant volume, adiabatic expansion, heat removed at constant volume.
 * @param {number} nR moles times R in J/K
 * @param {number} ratio the compression ratio r = Vmax/Vmin
 * @param {number} t1 the intake temperature in K
 * @param {number} t3 the peak temperature after burning, in K
 * @param {number} vMax the largest volume, in L
 * @param {number} gamma the heat-capacity ratio γ
 * @returns {Process[]} the four steps 1→2, 2→3, 3→4, 4→1
 */
export function ottoCycle(nR, ratio, t1, t3, vMax, gamma) {
	const vMin = vMax / ratio;
	const s1 = gasState(nR, vMax, t1);
	const s2 = gasState(nR, vMin, t1 * Math.pow(ratio, gamma - 1));
	const s3 = gasState(nR, vMin, t3);
	const s4 = gasState(nR, vMax, t3 * Math.pow(ratio, 1 - gamma));
	return [
		{ kind: 'adiabatic', a: s1, b: s2 },
		{ kind: 'isochoric', a: s2, b: s3 },
		{ kind: 'adiabatic', a: s3, b: s4 },
		{ kind: 'isochoric', a: s4, b: s1 }
	];
}

/**
 * Add up a cycle's heat and work.
 * @param {Process[]} steps the steps of a closed cycle
 * @param {number} gamma the heat-capacity ratio γ
 * @returns {{ qIn: number, qOut: number, wNet: number, efficiency: number }} heat taken in, heat given out (positive), net work by the gas (J) and efficiency W/Qin
 */
export function cycleTotals(steps, gamma) {
	const e = steps.map((s) => processEnergy(s, gamma));
	const qIn = e.reduce((sum, x) => sum + Math.max(0, x.Q), 0);
	const qOut = e.reduce((sum, x) => sum + Math.max(0, -x.Q), 0);
	const wNet = e.reduce((sum, x) => sum + x.W, 0);
	return { qIn, qOut, wNet, efficiency: qIn > 0 ? wNet / qIn : 0 };
}

/**
 * Carnot efficiency, the most any engine between two temperatures can do.
 * @param {number} th the hot temperature in K
 * @param {number} tc the cold temperature in K
 * @returns {number} 1 − Tc/Th
 */
export function carnotEfficiency(th, tc) {
	return 1 - tc / th;
}

/**
 * Otto-cycle efficiency.
 * @param {number} ratio the compression ratio r
 * @param {number} gamma the heat-capacity ratio γ
 * @returns {number} 1 − r^(1−γ)
 */
export function ottoEfficiency(ratio, gamma) {
	return 1 - Math.pow(ratio, 1 - gamma);
}

// ── Antennas ──────────────────────────────────────────────────────────

/**
 * Free-space wavelength, λ = c/f.
 * @param {number} hz the frequency in Hz
 * @returns {number} the wavelength in m
 */
export function wavelengthOf(hz) {
	return C_LIGHT / hz;
}

/**
 * Antenna lengths for a frequency.
 * @param {number} mhz the frequency in MHz
 * @returns {{ lambda: number, half: number, quarter: number, cut: number }} wavelength, half-wave dipole length, quarter-wave length and a practical half-wave cut length (about 5% shorter for end effect), all in m
 */
export function antennaLengths(mhz) {
	const lambda = wavelengthOf(mhz * 1e6);
	return { lambda, half: lambda / 2, quarter: lambda / 4, cut: 0.95 * (lambda / 2) };
}

/**
 * Relative far-field strength of a short or half-wave dipole by direction.
 * A short dipole gives sin θ; a half-wave dipole cos(π/2 · cos θ)/sin θ.
 * Both are 1 broadside (θ = 90°) and 0 along the antenna (θ = 0°).
 * @param {number} thetaRad the angle from the antenna's axis in rad
 * @param {boolean} [halfWave] true for the half-wave shape, false for the short-dipole sin θ
 * @returns {number} the field strength, 0 to 1
 */
export function dipolePattern(thetaRad, halfWave = true) {
	const s = Math.abs(Math.sin(thetaRad));
	if (!halfWave) return s;
	if (s < 1e-9) return 0;
	return Math.abs(Math.cos((Math.PI / 2) * Math.cos(thetaRad)) / s);
}

/**
 * The ITU name of the radio band a frequency is in.
 * @param {number} mhz the frequency in MHz
 * @returns {string} e.g. "VHF (30–300 MHz)"
 */
export function radioBand(mhz) {
	const bands = [
		[0.3, 'LF (30–300 kHz)'],
		[3, 'MF (0.3–3 MHz)'],
		[30, 'HF (3–30 MHz)'],
		[300, 'VHF (30–300 MHz)'],
		[3000, 'UHF (0.3–3 GHz)'],
		[30000, 'SHF (3–30 GHz)']
	];
	const hit = bands.find(([top]) => mhz < Number(top));
	return hit ? String(hit[1]) : 'EHF (above 30 GHz)';
}

/**
 * Dim an rgb() colour, as light of that colour at a lower intensity.
 * @param {string} rgb a colour written "rgb(r, g, b)"
 * @param {number} k the brightness, 0 (black) to 1 (unchanged)
 * @returns {string} the dimmed "rgb(r, g, b)" colour
 */
export function dimRgb(rgb, k) {
	const parts = (rgb.match(/\d+(\.\d+)?/g) ?? ['0', '0', '0']).slice(0, 3).map(Number);
	const f = Math.max(0, Math.min(1, k));
	return `rgb(${parts.map((c) => Math.round(c * f)).join(', ')})`;
}

/**
 * Evenly spaced places along a polyline, with the direction of travel there,
 * for drawing arrowheads on field lines.
 * @param {Pt[]} points the polyline's points in order
 * @param {number} every the distance between marks, in the points' unit
 * @param {number} [offset] how far along the first mark sits
 * @returns {{ x: number, y: number, ux: number, uy: number }[]} each mark's position and unit direction
 */
export function marksAlong(points, every, offset = every / 2) {
	const out = [];
	let next = offset;
	let run = 0;
	for (let i = 1; i < points.length; i++) {
		const [x0, y0] = points[i - 1];
		const [x1, y1] = points[i];
		const seg = Math.hypot(x1 - x0, y1 - y0);
		while (seg > 0 && run + seg >= next) {
			const s = (next - run) / seg;
			out.push({ x: x0 + (x1 - x0) * s, y: y0 + (y1 - y0) * s, ux: (x1 - x0) / seg, uy: (y1 - y0) / seg });
			next += every;
		}
		run += seg;
	}
	return out;
}
