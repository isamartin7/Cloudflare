import { parseNumber } from '../v2/numbers.js';

// IEC 60063:2015, Tables 1 and 2, checked against Vishay's E-Series Values table (28372).
// Keep the tabulated mantissas rather than rounding a mathematical progression.
const e24 = Object.freeze([
  10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30,
  33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91,
].map((value) => value * 10));

export const resistorSeries = Object.freeze({
  E12: Object.freeze(e24.filter((_, index) => index % 2 === 0)),
  E24: e24,
  E96: Object.freeze([
    100, 102, 105, 107, 110, 113, 115, 118, 121, 124, 127, 130,
    133, 137, 140, 143, 147, 150, 154, 158, 162, 165, 169, 174,
    178, 182, 187, 191, 196, 200, 205, 210, 215, 221, 226, 232,
    237, 243, 249, 255, 261, 267, 274, 280, 287, 294, 301, 309,
    316, 324, 332, 340, 348, 357, 365, 374, 383, 392, 402, 412,
    422, 432, 442, 453, 464, 475, 487, 499, 511, 523, 536, 549,
    562, 576, 590, 604, 619, 634, 649, 665, 681, 698, 715, 732,
    750, 768, 787, 806, 825, 845, 866, 887, 909, 931, 953, 976,
  ]),
});

const designDecades = 8;
const milliohmsPerOhm = 1000;
const referenceTotal = 10_000 * milliohmsPerOhm;

function fail(code, field) {
  throw Object.assign(new RangeError(code), { code, field });
}

function number(value, field) {
  try {
    return parseNumber(value);
  } catch (error) {
    if (error instanceof RangeError) error.field = field;
    throw error;
  }
}

function positive(value, field) {
  const numeric = number(value, field);
  if (numeric <= 0) fail('positive', field);
  return numeric;
}

function omitted(value) {
  return value === undefined || (typeof value === 'string' && value.trim() === '');
}

function optionalPositive(value, field) {
  return omitted(value) ? undefined : positive(value, field);
}

function toleranceFraction(tolerance) {
  if (omitted(tolerance) || tolerance === 0 || tolerance === '0') return 0;
  const percent = number(tolerance, 'tolerance');
  if (percent !== 1 && percent !== 5) fail('tolerance', 'tolerance');
  return percent / 100;
}

function checked(value, field) {
  if (!Number.isFinite(value)) fail('range', field);
  return value;
}

// OpenStax University Physics Vol. 2, §10.2: 1 / R_parallel = 1 / R2 + 1 / RL.
function effectiveBottom(r2, load) {
  if (load === undefined) return r2;
  const smaller = Math.min(r2, load);
  return smaller / (1 + smaller / Math.max(r2, load));
}

function dividerVoltage(vin, r1, bottom) {
  // OpenStax University Physics Vol. 2, §10.2: Ohm's law and series resistances give Vout = Vin × Rbottom / (R1 + Rbottom).
  const total = checked(r1 + bottom, 'r1');
  return vin * (bottom / total);
}

export function voltageDivider({ vin, r1, r2, load, tolerance }) {
  const supply = number(vin, 'vin');
  const top = positive(r1, 'r1');
  const bottom = positive(r2, 'r2');
  const loadOhms = optionalPositive(load, 'load');
  const fraction = toleranceFraction(tolerance);
  const equivalentBottom = effectiveBottom(bottom, loadOhms);
  const totalResistance = checked(top + equivalentBottom, 'r1');
  const vout = dividerVoltage(supply, top, equivalentBottom);
  const unloadedVout = dividerVoltage(supply, top, bottom);

  // OpenStax University Physics Vol. 2, §10.2: I = V / R and P = V × I for each branch.
  const current = checked(supply / totalResistance, 'vin');
  const r1Drop = supply * (top / totalResistance);
  const power1 = checked(r1Drop * current, 'vin');
  const power2 = checked(vout * (vout / bottom), 'vin');
  if (supply !== 0 && (vout === 0 || unloadedVout === 0 || current === 0)) fail('range', 'vin');

  const result = { vout, unloadedVout, equivalentBottom, totalResistance, current, power1, power2 };
  if (fraction) {
    // At fixed Vin and RL, the §10.2 divider and parallel formulas are monotone in R2 and R1.
    // Opposite tolerance corners therefore bound Vout for either supply polarity.
    const corners = [
      dividerVoltage(supply, top * (1 + fraction), effectiveBottom(bottom * (1 - fraction), loadOhms)),
      dividerVoltage(supply, top * (1 - fraction), effectiveBottom(bottom * (1 + fraction), loadOhms)),
    ];
    result.minVout = Math.min(...corners);
    result.maxVout = Math.max(...corners);
  }
  return result;
}

function preferredMilliohms(series) {
  if (!Object.hasOwn(resistorSeries, series)) fail('unit', 'series');
  // IEC 60063:2015, §4: each decade is a factor of 10. The search spans 0.1 Ω to below 10 MΩ.
  return Array.from({ length: designDecades }, (_, decade) =>
    resistorSeries[series].map((mantissa) => mantissa * 10 ** decade)).flat();
}

function compare(a, b) {
  return a.error - b.error || a.distanceFromReference - b.distanceFromReference ||
    a.r1 - b.r1 || a.r2 - b.r2;
}

export function designDivider({ vin, target, series, minTotal, maxTotal, maxCurrent, tolerance }) {
  const supply = number(vin, 'vin');
  if (supply === 0) fail('nonzero', 'vin');
  const desired = number(target, 'target');
  const ratio = desired / supply;
  if (ratio <= 0 || ratio >= 1) fail('target', 'target');

  const lower = optionalPositive(minTotal, 'minTotal') ?? 0;
  const upper = optionalPositive(maxTotal, 'maxTotal') ?? Infinity;
  const currentLimit = optionalPositive(maxCurrent, 'maxCurrent') ?? Infinity;
  if (lower > upper) fail('bounds', 'maxTotal');
  const fraction = toleranceFraction(tolerance);
  const values = preferredMilliohms(series);
  const best = [];
  for (const r1 of values) {
    for (const r2 of values) {
      const total = r1 + r2;
      const totalOhms = total / milliohmsPerOhm;
      if (totalOhms > upper) break;
      // OpenStax University Physics Vol. 2, §10.2: check nominal source current (|Vin| / Rtotal).
      if (totalOhms < lower || Math.abs(supply) / totalOhms > currentLimit) continue;
      const achieved = r2 / total;
      const error = Math.abs(achieved - ratio);
      if (best.length === 3 && error > best[2].error) continue;

      const candidate = { r1, r2, achieved, error, distanceFromReference: Math.abs(total - referenceTotal) };
      if (best.length === 3 && compare(candidate, best[2]) >= 0) continue;
      best.push(candidate);
      best.sort(compare);
      if (best.length > 3) best.pop();
    }
  }

  return best.map((candidate) => {
    const r1 = candidate.r1 / milliohmsPerOhm;
    const r2 = candidate.r2 / milliohmsPerOhm;
    // The relative error of the voltage ratio equals the relative error of Vout for fixed Vin.
    const errorPercent = checked(100 * ((candidate.achieved - ratio) / ratio), 'target');
    return { r1, r2, errorPercent, ...voltageDivider({ vin: supply, r1, r2, tolerance: fraction * 100 }) };
  });
}
