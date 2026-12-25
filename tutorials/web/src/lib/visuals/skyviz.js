// Pure astronomy helpers for the sky visuals (StarMap, MoonPhases, Seasons,
// Parallax). Every function takes its inputs as parameters, returns new values
// and never mutates what it was given, so each can be tested on its own.

const RAD = Math.PI / 180;

/** Tilt of Earth's axis to its orbit (the obliquity of the ecliptic), in degrees. */
export const OBLIQUITY = 23.44;
/** Days from one new moon to the next (the synodic month). */
export const SYNODIC_MONTH = 29.53;
/** Light-years in one parsec. */
export const LY_PER_PC = 3.26;

/**
 * Right ascension written as hours, minutes and seconds, as a decimal number of hours.
 * @param {number} h hours
 * @param {number} m minutes
 * @param {number} s seconds
 * @returns {number} hours
 */
const hms = (h, m, s) => h + m / 60 + s / 3600;

/**
 * Declination written as a sign and degrees, arcminutes and arcseconds, as decimal degrees.
 * The sign is separate so that −0° 17′ (Mintaka) keeps its minus.
 * @param {1 | -1} sign +1 north of the celestial equator, −1 south
 * @param {number} d degrees
 * @param {number} m arcminutes
 * @param {number} s arcseconds
 * @returns {number} degrees
 */
const dms = (sign, d, m, s) => sign * (d + m / 60 + s / 3600);

/**
 * @typedef {{ id: string, name: string, ra: number, dec: number, mag: number, temp: number }} Star
 * ra in hours (J2000), dec in degrees (J2000), mag = apparent visual magnitude, temp = surface temperature in K (for colour)
 */

/** About 60 bright stars with J2000 positions: every star the constellation figures use, plus the brightest others. @type {readonly Star[]} */
export const STARS = Object.freeze(
	/** @type {[string, string, number, number, number, number][]} */ ([
		['polaris', 'Polaris', hms(2, 31, 49.1), dms(1, 89, 15, 51), 1.98, 6000],
		['sirius', 'Sirius', hms(6, 45, 8.9), dms(-1, 16, 42, 58), -1.46, 9900],
		['canopus', 'Canopus', hms(6, 23, 57.1), dms(-1, 52, 41, 45), -0.74, 7400],
		['rigilkent', 'Alpha Centauri', hms(14, 39, 36.5), dms(-1, 60, 50, 2), -0.27, 5800],
		['arcturus', 'Arcturus', hms(14, 15, 39.7), dms(1, 19, 10, 57), -0.05, 4300],
		['vega', 'Vega', hms(18, 36, 56.3), dms(1, 38, 47, 1), 0.03, 9600],
		['capella', 'Capella', hms(5, 16, 41.4), dms(1, 45, 59, 53), 0.08, 5000],
		['rigel', 'Rigel', hms(5, 14, 32.3), dms(-1, 8, 12, 6), 0.13, 12100],
		['procyon', 'Procyon', hms(7, 39, 18.1), dms(1, 5, 13, 30), 0.34, 6530],
		['achernar', 'Achernar', hms(1, 37, 42.8), dms(-1, 57, 14, 12), 0.46, 15000],
		['betelgeuse', 'Betelgeuse', hms(5, 55, 10.3), dms(1, 7, 24, 25), 0.5, 3600],
		['hadar', 'Hadar', hms(14, 3, 49.4), dms(-1, 60, 22, 23), 0.61, 25000],
		['altair', 'Altair', hms(19, 50, 47.0), dms(1, 8, 52, 6), 0.76, 7700],
		['acrux', 'Acrux', hms(12, 26, 35.9), dms(-1, 63, 5, 57), 0.76, 24000],
		['aldebaran', 'Aldebaran', hms(4, 35, 55.2), dms(1, 16, 30, 33), 0.86, 3900],
		['antares', 'Antares', hms(16, 29, 24.4), dms(-1, 26, 25, 55), 0.96, 3400],
		['spica', 'Spica', hms(13, 25, 11.6), dms(-1, 11, 9, 41), 0.97, 22000],
		['pollux', 'Pollux', hms(7, 45, 18.9), dms(1, 28, 1, 34), 1.14, 4600],
		['fomalhaut', 'Fomalhaut', hms(22, 57, 39.0), dms(-1, 29, 37, 20), 1.16, 8600],
		['deneb', 'Deneb', hms(20, 41, 25.9), dms(1, 45, 16, 49), 1.25, 8500],
		['mimosa', 'Mimosa', hms(12, 47, 43.3), dms(-1, 59, 41, 19), 1.25, 27000],
		['regulus', 'Regulus', hms(10, 8, 22.3), dms(1, 11, 58, 2), 1.4, 12000],
		['castor', 'Castor', hms(7, 34, 35.9), dms(1, 31, 53, 18), 1.58, 10000],
		['gacrux', 'Gacrux', hms(12, 31, 10.0), dms(-1, 57, 6, 48), 1.64, 3600],
		['imai', 'δ Crucis', hms(12, 15, 8.7), dms(-1, 58, 44, 56), 2.79, 22000],
		// Big Dipper (part of Ursa Major)
		['dubhe', 'Dubhe', hms(11, 3, 43.7), dms(1, 61, 45, 3), 1.79, 4660],
		['merak', 'Merak', hms(11, 1, 50.5), dms(1, 56, 22, 57), 2.37, 9400],
		['phecda', 'Phecda', hms(11, 53, 49.8), dms(1, 53, 41, 41), 2.44, 9350],
		['megrez', 'Megrez', hms(12, 15, 25.6), dms(1, 57, 1, 57), 3.31, 9480],
		['alioth', 'Alioth', hms(12, 54, 1.7), dms(1, 55, 57, 35), 1.77, 9020],
		['mizar', 'Mizar', hms(13, 23, 55.5), dms(1, 54, 55, 31), 2.23, 9000],
		['alkaid', 'Alkaid', hms(13, 47, 32.4), dms(1, 49, 18, 48), 1.86, 15500],
		// Cassiopeia
		['caph', 'Caph', hms(0, 9, 10.7), dms(1, 59, 8, 59), 2.28, 6700],
		['schedar', 'Schedar', hms(0, 40, 30.4), dms(1, 56, 32, 14), 2.24, 4530],
		['navi', 'γ Cassiopeiae', hms(0, 56, 42.5), dms(1, 60, 43, 0), 2.47, 25000],
		['ruchbah', 'Ruchbah', hms(1, 25, 49.0), dms(1, 60, 14, 7), 2.68, 8400],
		['segin', 'Segin', hms(1, 54, 23.7), dms(1, 63, 40, 12), 3.38, 15000],
		// Orion
		['bellatrix', 'Bellatrix', hms(5, 25, 7.9), dms(1, 6, 20, 59), 1.64, 22000],
		['saiph', 'Saiph', hms(5, 47, 45.4), dms(-1, 9, 40, 11), 2.09, 26000],
		['mintaka', 'Mintaka', hms(5, 32, 0.4), dms(-1, 0, 17, 57), 2.23, 30000],
		['alnilam', 'Alnilam', hms(5, 36, 12.8), dms(-1, 1, 12, 7), 1.69, 27000],
		['alnitak', 'Alnitak', hms(5, 40, 45.5), dms(-1, 1, 56, 34), 1.77, 29000],
		// Cygnus (the Northern Cross)
		['sadr', 'Sadr', hms(20, 22, 13.7), dms(1, 40, 15, 24), 2.23, 5800],
		['albireo', 'Albireo', hms(19, 30, 43.3), dms(1, 27, 57, 35), 3.05, 4400],
		['gienah', 'Gienah (ε Cygni)', hms(20, 46, 12.7), dms(1, 33, 58, 13), 2.48, 4700],
		['fawaris', 'δ Cygni', hms(19, 44, 58.5), dms(1, 45, 7, 51), 2.87, 10000],
		// Scorpius
		['acrab', 'Acrab', hms(16, 5, 26.2), dms(-1, 19, 48, 19), 2.62, 26000],
		['dschubba', 'Dschubba', hms(16, 0, 20.0), dms(-1, 22, 37, 18), 2.29, 28000],
		['pisco', 'π Scorpii', hms(15, 58, 51.1), dms(-1, 26, 6, 51), 2.89, 25000],
		['tausco', 'τ Scorpii', hms(16, 35, 53.0), dms(-1, 28, 12, 58), 2.82, 30000],
		['larawag', 'Larawag (ε Scorpii)', hms(16, 50, 9.8), dms(-1, 34, 17, 36), 2.29, 4500],
		['musco', 'μ¹ Scorpii', hms(16, 51, 52.2), dms(-1, 38, 2, 51), 3.0, 24000],
		['etasco', 'η Scorpii', hms(17, 12, 9.2), dms(-1, 43, 14, 21), 3.33, 6800],
		['sargas', 'Sargas', hms(17, 37, 19.1), dms(-1, 42, 59, 52), 1.86, 7300],
		['shaula', 'Shaula', hms(17, 33, 36.5), dms(-1, 37, 6, 14), 1.62, 25000],
		// Leo
		['etaleo', 'η Leonis', hms(10, 7, 19.95), dms(1, 16, 45, 45), 3.48, 10000],
		['algieba', 'Algieba', hms(10, 19, 58.4), dms(1, 19, 50, 29), 2.08, 4470],
		['adhafera', 'Adhafera', hms(10, 16, 41.4), dms(1, 23, 25, 2), 3.44, 7000],
		['zosma', 'Zosma', hms(11, 14, 6.5), dms(1, 20, 31, 25), 2.56, 8300],
		['chertan', 'Chertan', hms(11, 14, 14.4), dms(1, 15, 25, 46), 3.33, 9300],
		['denebola', 'Denebola', hms(11, 49, 3.6), dms(1, 14, 34, 19), 2.13, 8500]
	]).map(([id, name, ra, dec, mag, temp]) => Object.freeze({ id, name, ra, dec, mag, temp }))
);

/** @typedef {{ name: string, lines: readonly (readonly [string, string])[] }} Constellation */

/** Stick figures, as pairs of star ids from STARS. @type {readonly Constellation[]} */
export const CONSTELLATIONS = Object.freeze([
	{ name: 'Big Dipper', lines: [['dubhe', 'merak'], ['merak', 'phecda'], ['phecda', 'megrez'], ['megrez', 'dubhe'], ['megrez', 'alioth'], ['alioth', 'mizar'], ['mizar', 'alkaid']] },
	{ name: 'Cassiopeia', lines: [['caph', 'schedar'], ['schedar', 'navi'], ['navi', 'ruchbah'], ['ruchbah', 'segin']] },
	{
		name: 'Orion',
		lines: [['betelgeuse', 'bellatrix'], ['betelgeuse', 'alnitak'], ['bellatrix', 'mintaka'], ['mintaka', 'alnilam'], ['alnilam', 'alnitak'], ['alnitak', 'saiph'], ['mintaka', 'rigel']]
	},
	{ name: 'Cygnus', lines: [['deneb', 'sadr'], ['sadr', 'albireo'], ['gienah', 'sadr'], ['sadr', 'fawaris']] },
	{
		name: 'Scorpius',
		lines: [['acrab', 'dschubba'], ['pisco', 'dschubba'], ['dschubba', 'antares'], ['antares', 'tausco'], ['tausco', 'larawag'], ['larawag', 'musco'], ['musco', 'etasco'], ['etasco', 'sargas'], ['sargas', 'shaula']]
	},
	{ name: 'Leo', lines: [['regulus', 'etaleo'], ['etaleo', 'algieba'], ['algieba', 'adhafera'], ['algieba', 'zosma'], ['zosma', 'denebola'], ['denebola', 'chertan'], ['chertan', 'regulus']] },
	{ name: 'Southern Cross', lines: [['acrux', 'gacrux'], ['mimosa', 'imai']] }
]);

/**
 * @typedef {{ alt: number, az: number }} AltAz
 * alt = altitude above the horizon in degrees (−90 to 90); az = azimuth in degrees from north through east (0 to 360)
 */

/**
 * Where a star stands in an observer's sky: equatorial (RA, Dec) to horizontal (altitude, azimuth).
 * Uses the hour angle H = LST − RA, then sin alt = sin δ sin φ + cos δ cos φ cos H.
 * @param {number} raHours the star's right ascension in hours (0–24)
 * @param {number} decDeg the star's declination in degrees
 * @param {number} latDeg the observer's latitude in degrees (north positive)
 * @param {number} lstHours the local sidereal time in hours (the RA now on the meridian)
 * @returns {AltAz} altitude and azimuth in degrees
 */
export function equatorialToHorizontal(raHours, decDeg, latDeg, lstHours) {
	const H = (lstHours - raHours) * 15 * RAD;
	const d = decDeg * RAD;
	const p = latDeg * RAD;
	const sinAlt = Math.sin(d) * Math.sin(p) + Math.cos(d) * Math.cos(p) * Math.cos(H);
	const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt))) / RAD;
	const y = -Math.cos(d) * Math.sin(H);
	const x = Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.sin(p) * Math.cos(H);
	const az = ((Math.atan2(y, x) / RAD) % 360 + 360) % 360;
	return { alt, az };
}

/**
 * A point on the sky dome drawn as a star chart held overhead: zenith at the centre,
 * horizon on the rim, north up and east on the LEFT (azimuthal equidistant: distance
 * from the centre is proportional to the zenith angle 90° − alt).
 * @param {number} alt altitude in degrees
 * @param {number} az azimuth in degrees from north through east
 * @param {number} radius the drawn horizon radius in px
 * @returns {{ x: number, y: number }} offset from the dome's centre in px (SVG y grows downward)
 */
export function domeXY(alt, az, radius) {
	const r = (radius * (90 - alt)) / 90;
	return { x: -r * Math.sin(az * RAD), y: -r * Math.cos(az * RAD) };
}

/**
 * A point on the ecliptic (the Sun's yearly path) in equatorial coordinates.
 * @param {number} lonDeg ecliptic longitude in degrees (0 = March equinox point)
 * @param {number} [obliquityDeg] tilt between ecliptic and celestial equator in degrees
 * @returns {{ ra: number, dec: number }} right ascension in hours (0–24) and declination in degrees
 */
export function eclipticToEquatorial(lonDeg, obliquityDeg = OBLIQUITY) {
	const l = lonDeg * RAD;
	const e = obliquityDeg * RAD;
	const ra = ((Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD / 15) % 24 + 24) % 24;
	const dec = Math.asin(Math.sin(e) * Math.sin(l)) / RAD;
	return { ra, dec };
}

/**
 * Split a sampled sky curve into the runs that are above the horizon, adding the exact
 * horizon crossing at each end of a run so the curve meets the rim cleanly.
 * @param {readonly AltAz[]} points the curve, sampled in order
 * @returns {AltAz[][]} the visible runs, each with at least two points
 */
export function clipToHorizon(points) {
	/** @param {AltAz} a @param {AltAz} b @returns {AltAz} */
	const crossing = (a, b) => {
		const t = a.alt / (a.alt - b.alt);
		const dAz = ((b.az - a.az + 540) % 360) - 180;
		return { alt: 0, az: (a.az + t * dAz + 360) % 360 };
	};
	const runs = points.reduce(
		(/** @type {AltAz[][]} */ acc, p, i) => {
			const prev = i > 0 ? points[i - 1] : null;
			const up = p.alt >= 0;
			const wasUp = prev !== null && prev.alt >= 0;
			if (up && prev && !wasUp) return [...acc, [crossing(prev, p), p]];
			if (up && i === 0) return [...acc, [p]];
			if (up) return [...acc.slice(0, -1), [...acc[acc.length - 1], p]];
			if (prev && wasUp) return [...acc.slice(0, -1), [...acc[acc.length - 1], crossing(prev, p)]];
			return acc;
		},
		[]
	);
	return runs.filter((r) => r.length >= 2);
}

/**
 * Drawn dot radius for a star of a given apparent magnitude (brighter = smaller number = bigger dot).
 * @param {number} mag apparent visual magnitude
 * @returns {number} radius in px, about 1.2 (mag 3.5) to 5.5 (Sirius)
 */
export function starRadius(mag) {
	return Math.max(1.2, Math.min(5.5, 4 - 0.8 * mag));
}

/**
 * Write sidereal time (or any 0–24 h angle) as hours and minutes.
 * @param {number} hours the time in hours; wrapped into 0–24
 * @returns {string} for example "6h 05m"
 */
export function formatHM(hours) {
	const total = Math.round((((hours % 24) + 24) % 24) * 60) % 1440;
	return `${Math.floor(total / 60)}h ${String(total % 60).padStart(2, '0')}m`;
}

/**
 * Write a clock time on the 12-hour clock, rounded to 5 minutes, with noon and midnight named.
 * @param {number} hours the time of day in hours; wrapped into 0–24
 * @returns {string} for example "6:30 pm", "noon" or "midnight"
 */
export function clock12(hours) {
	const total = Math.round((((hours % 24) + 24) % 24) * 12) * 5 % 1440;
	if (total === 0) return 'midnight';
	if (total === 720) return 'noon';
	const h = Math.floor(total / 60);
	const m = total % 60;
	return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/**
 * The name of the Moon's phase. The four main phases (new, first quarter, full,
 * last quarter) are moments; each name here covers about one day either side.
 * @param {number} day days since new moon; wrapped into one synodic month
 * @returns {string} for example "waxing crescent"
 */
export function phaseName(day) {
	const f = ((day % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH / SYNODIC_MONTH;
	const w = 1 / SYNODIC_MONTH;
	if (f < w || f >= 1 - w) return 'new moon';
	if (f < 0.25 - w) return 'waxing crescent';
	if (f < 0.25 + w) return 'first quarter';
	if (f < 0.5 - w) return 'waxing gibbous';
	if (f < 0.5 + w) return 'full moon';
	if (f < 0.75 - w) return 'waning gibbous';
	if (f < 0.75 + w) return 'last quarter';
	return 'waning crescent';
}

/**
 * @typedef {{ age: number, angleDeg: number, fraction: number, name: string, waxing: boolean, riseHour: number, highestHour: number, setHour: number }} MoonPhase
 */

/**
 * The Moon's phase on a day of the synodic month.
 * Rise times are the idealised textbook ones (Moon on the celestial equator, Sun rising at 6 am):
 * the Moon rises about 50 minutes later each day, so a new moon rises with the Sun,
 * a first quarter around noon, a full moon around sunset and a last quarter around midnight.
 * @param {number} day days since new moon; wrapped into one synodic month
 * @returns {MoonPhase} age in days, Sun–Earth–Moon angle in degrees (0 = new), illuminated fraction 0–1,
 *   phase name, whether it is waxing, and the rough local times (hours, 0–24) it rises, stands highest and sets
 */
export function moonPhase(day) {
	const age = ((day % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
	const angleDeg = (360 * age) / SYNODIC_MONTH;
	const lag = (24 * age) / SYNODIC_MONTH;
	return {
		age,
		angleDeg,
		fraction: (1 - Math.cos(angleDeg * RAD)) / 2,
		name: phaseName(age),
		waxing: angleDeg < 180,
		riseHour: (6 + lag) % 24,
		highestHour: (12 + lag) % 24,
		setHour: (18 + lag) % 24
	};
}

/**
 * The Sun's declination (how far north of the celestial equator it is) on a day of the year.
 * A cosine approximation, good to about a degree.
 * @param {number} day the day of the year, 1 = 1 January
 * @returns {number} declination in degrees, −23.44 (December solstice) to +23.44 (June solstice)
 */
export function solarDeclination(day) {
	return -OBLIQUITY * Math.cos((2 * Math.PI * (day + 10)) / 365);
}

/**
 * How high the Sun stands at local noon.
 * @param {number} latDeg the observer's latitude in degrees (north positive)
 * @param {number} decDeg the Sun's declination in degrees
 * @returns {number} the noon altitude 90 − |lat − dec| in degrees; negative means the Sun stays below the horizon all day
 */
export function noonAltitude(latDeg, decDeg) {
	return 90 - Math.abs(latDeg - decDeg);
}

/**
 * Hours of daylight (Sun's centre above the horizon; no refraction), from cos H = −tan φ · tan δ.
 * @param {number} latDeg the observer's latitude in degrees (north positive)
 * @param {number} decDeg the Sun's declination in degrees
 * @returns {number} hours of daylight, 0 (polar night) to 24 (midnight sun)
 */
export function dayLength(latDeg, decDeg) {
	const lat = Math.max(-89.99, Math.min(89.99, latDeg));
	const cosH = -Math.tan(lat * RAD) * Math.tan(decDeg * RAD);
	if (cosH >= 1) return 0;
	if (cosH <= -1) return 24;
	return (2 * Math.acos(cosH)) / RAD / 15;
}

/** Day-of-year of the March equinox, June solstice, September equinox and December solstice (non-leap year). */
export const SEASON_DAYS = Object.freeze({ marchEquinox: 79, juneSolstice: 172, septemberEquinox: 265, decemberSolstice: 355 });

/**
 * The astronomical season (starting at the solstices and equinoxes) in one hemisphere.
 * @param {number} day the day of the year, 1–365
 * @param {boolean} northern true for the northern hemisphere, false for the southern
 * @returns {string} "spring", "summer", "autumn" or "winter"
 */
export function seasonOf(day, northern) {
	const { marchEquinox, juneSolstice, septemberEquinox, decemberSolstice } = SEASON_DAYS;
	const north = day < marchEquinox || day >= decemberSolstice ? 'winter' : day < juneSolstice ? 'spring' : day < septemberEquinox ? 'summer' : 'autumn';
	const flip = /** @type {Record<string, string>} */ ({ winter: 'summer', spring: 'autumn', summer: 'winter', autumn: 'spring' });
	return northern ? north : flip[north];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * The calendar date of a day of the year (non-leap year).
 * @param {number} day the day of the year, 1–365 (rounded, then clamped)
 * @returns {string} for example "Jun 21"
 */
export function dayToDate(day) {
	const d = Math.max(1, Math.min(365, Math.round(day)));
	const found = MONTH_DAYS.reduce(
		(acc, len, i) => (acc.done ? acc : acc.left <= len ? { done: true, month: i, left: acc.left } : { done: false, month: i, left: acc.left - len }),
		{ done: false, month: 0, left: d }
	);
	return `${MONTHS[found.month]} ${found.left}`;
}

/**
 * A star's parallax: the half-shift seen from opposite sides of Earth's orbit.
 * @param {number} distancePc the star's distance in parsecs
 * @returns {{ arcsec: number, mas: number, lightYears: number }} parallax p = 1/d in arcseconds and milliarcseconds, and the distance in light-years
 */
export function parallax(distancePc) {
	const arcsec = 1 / distancePc;
	return { arcsec, mas: 1000 * arcsec, lightYears: distancePc * LY_PER_PC };
}

/** Well-known stars and their distances in parsecs, for parallax examples. */
export const NEARBY_STARS = Object.freeze([
	{ name: 'Proxima Centauri', pc: 1.3 },
	{ name: 'Sirius', pc: 2.64 },
	{ name: 'Procyon', pc: 3.51 },
	{ name: 'Altair', pc: 5.13 },
	{ name: 'Vega', pc: 7.68 },
	{ name: 'Pollux', pc: 10.36 },
	{ name: 'Arcturus', pc: 11.26 },
	{ name: 'Capella', pc: 13.04 },
	{ name: 'Aldebaran', pc: 20.0 },
	{ name: 'Regulus', pc: 24.3 }
]);
