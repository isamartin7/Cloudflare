import { parseNumber } from '../v2/numbers.js';
import { convertPower } from '../v2/power.js';

// ITU-R P.525-5 §2.3, equations (5)–(6). The requested constant 32.44
// truncates 20 log10(4π × 10⁹ / c) ≈ 32.44778 for km and MHz.
const freeSpaceConstant = 32.44;

// NIST Metric (SI) Prefixes and Handbook 133, Appendix E (1 mi = 1.609344 km).
const frequencyScales = new Map([['Hz', -6], ['kHz', -3], ['MHz', 0], ['GHz', 3]]);
const distanceScales = new Map([['m', -3], ['km', 0], ['mi', Math.log10(1.609344)]]);

function fail(code, field) {
  throw Object.assign(new RangeError(code), { code, field });
}

function readNumber(value, field) {
  try {
    return parseNumber(value ?? '');
  } catch (error) {
    if (error instanceof RangeError) error.field = field;
    throw error;
  }
}

function nonnegative(value, field) {
  const parsed = readNumber(value, field);
  if (parsed < 0) fail('non-negative', field);
  return parsed;
}

function logInReferenceUnit(value, unit, scales, field) {
  const scale = scales.get(unit);
  if (scale === undefined) fail('unit', `${field}Unit`);
  const parsed = readNumber(value, field);
  if (parsed <= 0) fail('non-positive', field);
  // Use log10(value × scaleFactor) = log10(value) + log10(scaleFactor)
  // so even unit conversions beyond the linear binary64 range remain usable.
  return Math.log10(parsed) + scale;
}

function freeSpaceLossFromLogs(logDistanceKm, logFrequencyMHz) {
  // ITU-R P.525-5 §2.3, equations (5)–(6): FSPL ≈ 32.44 + 20 log10(d_km) + 20 log10(f_MHz).
  return freeSpaceConstant + 20 * (logDistanceKm + logFrequencyMHz);
}

export function freeSpaceLoss(distance, distanceUnit, frequency, frequencyUnit) {
  return freeSpaceLossFromLogs(
    logInReferenceUnit(distance, distanceUnit, distanceScales, 'distance'),
    logInReferenceUnit(frequency, frequencyUnit, frequencyScales, 'frequency'),
  );
}

export function calculateLinkBudget(values) {
  const txPower = readNumber(values.txPower, 'txPower');
  const { txPowerUnit } = values;
  if (txPowerUnit !== 'W' && txPowerUnit !== 'dBm') fail('unit', 'txPowerUnit');
  if (txPowerUnit === 'W' && txPower <= 0) fail('non-positive', 'txPower');
  // Recommendation ITU-R V.574-5 Annex 1 §6.1 (dBm relative to 1 mW).
  const txPowerDbm = convertPower(txPower, txPowerUnit, 'dBm');
  const txGain = readNumber(values.txGain, 'txGain');
  const txLoss = nonnegative(values.txLoss, 'txLoss');
  const logFrequencyMHz = logInReferenceUnit(values.frequency, values.frequencyUnit, frequencyScales, 'frequency');
  const logDistanceKm = logInReferenceUnit(values.distance, values.distanceUnit, distanceScales, 'distance');
  const rxGain = readNumber(values.rxGain, 'rxGain');
  const rxLoss = nonnegative(values.rxLoss, 'rxLoss');
  const sensitivity = readNumber(values.sensitivity, 'sensitivity');

  // ITU-R M.1225 Table 6 (EIRP and maximum path loss) and ITU-R P.525-5
  // §2.3 (received power for point-to-point links in free space).
  const eirp = txPowerDbm + txGain - txLoss;
  const fspl = freeSpaceLossFromLogs(logDistanceKm, logFrequencyMHz);
  const receivedPower = eirp - fspl + rxGain - rxLoss;
  const margin = receivedPower - sensitivity;
  if (![eirp, receivedPower, margin].every(Number.isFinite)) fail('range');

  let maxDistanceKm = null;
  if (String(values.targetMargin ?? '').trim() !== '') {
    const targetMargin = nonnegative(values.targetMargin, 'targetMargin');
    // ITU-R M.1225 Table 6: subtract the requested margin from the maximum
    // path loss. Invert ITU-R P.525-5 equation (6) to find the corresponding distance.
    const allowedPathLoss = eirp + rxGain - rxLoss - sensitivity - targetMargin;
    maxDistanceKm = 10 ** ((allowedPathLoss - freeSpaceConstant) / 20 - logFrequencyMHz);
    if (!Number.isFinite(maxDistanceKm) || maxDistanceKm === 0) fail('range', 'targetMargin');
  }

  return { eirp, fspl, receivedPower, margin, maxDistanceKm };
}
