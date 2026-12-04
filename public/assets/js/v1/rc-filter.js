import { parseNumber } from '../v2/numbers.js';

// BIPM, The International System of Units (SI), § 3, defines these prefix factors.
const resistanceFactors = { ohm: 1, kohm: 1e3, Mohm: 1e6 };
const capacitanceFactors = { F: 1, mF: 1e-3, uF: 1e-6, nF: 1e-9, pF: 1e-12 };
const frequencyFactors = { Hz: 1, kHz: 1e3, MHz: 1e6, GHz: 1e9 };

const reciprocalTwoPi = 1 / (2 * Math.PI);
const degreesPerRadian = 180 / Math.PI;
const minNormal = 2 ** -1022;

function fail(code, field) {
  throw Object.assign(new RangeError(code), { code, field });
}

function quantity(input, unit, factors, field, allowsZero = false) {
  if (!Object.hasOwn(factors, unit)) fail('unit', `${field}Unit`);

  let value;
  try {
    value = parseNumber(input ?? '');
  } catch (error) {
    if (error instanceof RangeError) error.field = field;
    throw error;
  }
  if (value < 0 && allowsZero) fail('negative-frequency', field);
  if (value <= 0 && !allowsZero) fail('non-positive', field);

  const scaled = value * factors[unit];
  if (!Number.isFinite(scaled) || (value !== 0 && scaled === 0)) fail('range', field);
  return scaled;
}

function positiveResult(value) {
  if (value <= 0 || !Number.isFinite(value)) fail('range');
  return value;
}

function frequencyResponse(topology, frequencyHz, cutoffHz) {
  const highPass = topology === 'high-pass';
  if (frequencyHz === 0) {
    // MIT RES.6-007, Lecture 12, H(0) = 0 for high-pass, so its phase is undefined at DC.
    return highPass ? { gainDb: -Infinity, phaseDegrees: null } : { gainDb: 0, phaseDegrees: 0 };
  }

  // Analog Devices, Basic Linear Design, Fig. 8.66: at x = f/fc, the low-pass magnitude
  // is 1/sqrt(1 + x²) and the high-pass magnitude is x/sqrt(1 + x²).
  // NIST SP 811 § 8.7 defines amplitude level as 20 log10 of the amplitude ratio.
  // Work in dB with a ratio <= 1 to avoid squaring or dividing by a huge frequency ratio.
  const smaller = Math.min(frequencyHz, cutoffHz);
  const larger = Math.max(frequencyHz, cutoffHz);
  const ratio = smaller / larger;
  const correctionDb = (10 / Math.LN10) * Math.log1p(ratio ** 2);
  const inStopband = highPass ? frequencyHz < cutoffHz : frequencyHz > cutoffHz;
  const slopeDb = inStopband ? 20 * (ratio < minNormal
    ? Math.log10(larger) - Math.log10(smaller)
    : -Math.log10(ratio)) : 0;

  // Analog Devices, Basic Linear Design, Eqs. 8-21 and 8-23: -atan(x) for low-pass
  // and pi/2 - atan(x) for high-pass. The latter is atan(fc/f) at f > 0.
  const phase = highPass ? Math.atan2(cutoffHz, frequencyHz) : -Math.atan2(frequencyHz, cutoffHz);
  return { gainDb: -(correctionDb + slopeDb) || 0, phaseDegrees: phase * degreesPerRadian || 0 };
}

export function calculateRcFilter({
  topology = 'low-pass', solve = 'cutoff',
  resistance, resistanceUnit = 'ohm', capacitance, capacitanceUnit = 'F',
  cutoff, cutoffUnit = 'Hz', frequency, frequencyUnit = 'Hz',
}) {
  if (topology !== 'low-pass' && topology !== 'high-pass') fail('topology', 'topology');
  if (!['cutoff', 'resistance', 'capacitance'].includes(solve)) fail('mode');

  let resistanceOhms = solve !== 'resistance'
    ? quantity(resistance, resistanceUnit, resistanceFactors, 'resistance') : undefined;
  let capacitanceFarads = solve !== 'capacitance'
    ? quantity(capacitance, capacitanceUnit, capacitanceFactors, 'capacitance') : undefined;

  let cutoffHz;
  let timeConstantSeconds;
  // Analog Devices, Basic Linear Design, Fig. 8.66, and MIT RES.6-007, Lecture 12:
  // τ = R C, fc = 1/(2π τ), C = 1/(2π fc R), and R = 1/(2π fc C).
  if (solve === 'cutoff') {
    timeConstantSeconds = positiveResult(resistanceOhms * capacitanceFarads);
    cutoffHz = positiveResult(reciprocalTwoPi / timeConstantSeconds);
  } else {
    cutoffHz = quantity(cutoff, cutoffUnit, frequencyFactors, 'cutoff');
    timeConstantSeconds = positiveResult(reciprocalTwoPi / cutoffHz);
    if (solve === 'capacitance') {
      capacitanceFarads = positiveResult(timeConstantSeconds / resistanceOhms);
    } else {
      resistanceOhms = positiveResult(timeConstantSeconds / capacitanceFarads);
    }
  }

  const frequencyIsBlank = frequency === undefined || (typeof frequency === 'string' && !frequency.trim());
  const response = frequencyIsBlank ? { gainDb: null, phaseDegrees: null } : frequencyResponse(
    topology, quantity(frequency, frequencyUnit, frequencyFactors, 'frequency', true), cutoffHz,
  );
  return { cutoffHz, resistanceOhms, capacitanceFarads, timeConstantSeconds, ...response };
}
