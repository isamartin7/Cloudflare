import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateLinkBudget, freeSpaceLoss } from '../public/assets/js/v1/rf-link-budget.js';

const link = {
  txPower: 20, txPowerUnit: 'dBm', txGain: 5, txLoss: 1,
  frequency: 2.4, frequencyUnit: 'GHz', distance: 1, distanceUnit: 'km',
  rxGain: 5, rxLoss: 1, sensitivity: -90, targetMargin: 10,
};

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be within ${tolerance} of ${expected}`);
}

test('RF: 1 km at 1 GHz gives 92.44 dB', () => {
  // 32.44 + 20 log10(1) + 20 log10(1000) = 32.44 + 0 + 60.
  near(freeSpaceLoss(1, 'km', 1, 'GHz'), 92.44);
});

test('RF: 1 km at 2.4 GHz gives about 100.04 dB', () => {
  // 32.44 + 0 + 20 log10(2400) ≈ 32.44 + 67.60422483.
  near(freeSpaceLoss(1, 'km', 2.4, 'GHz'), 100.044224834);
});

test('RF: 100 m at 2.4 GHz gives about 80.04 dB', () => {
  // 100 m = 10⁻¹ km, so subtract 20 dB from the 1 km result.
  near(freeSpaceLoss(100, 'm', 2.4, 'GHz'), 80.044224834);
});

test('RF: doubling distance adds about 6.02 dB of path loss', () => {
  // ΔFSPL = 20 log10(2) ≈ 6.020599913.
  near(freeSpaceLoss(2, 'km', 2.4, 'GHz') - freeSpaceLoss(1, 'km', 2.4, 'GHz'), 6.020599913);
});

test('RF: doubling frequency adds about 6.02 dB of path loss', () => {
  // ΔFSPL = 20 log10(2 GHz / 1 GHz) = 20 log10(2).
  near(freeSpaceLoss(1, 'km', 2, 'GHz') - freeSpaceLoss(1, 'km', 1, 'GHz'), 6.020599913);
});

test('RF: all four frequency units agree at 1 GHz', () => {
  // 1 GHz = 10³ MHz = 10⁶ kHz = 10⁹ Hz. At 1 km, FSPL = 32.44 + 60.
  for (const [frequency, unit] of [[1, 'GHz'], [1000, 'MHz'], [1e6, 'kHz'], [1e9, 'Hz']]) {
    near(freeSpaceLoss(1, 'km', frequency, unit), 92.44);
  }
});

test('RF: the international mile is exactly 1609.344 metres', () => {
  // 92.44 + 20 log10(1.609344) ≈ 92.44 + 4.132977704.
  near(freeSpaceLoss(1, 'mi', 1, 'GHz'), 96.572977704);
  near(freeSpaceLoss(1609.344, 'm', 1, 'GHz'), 96.572977704);
});

test('RF: full link at 2.4 GHz and 1 km', () => {
  // EIRP = 20 + 5 − 1 = 24. Prx = 24 − 100.044224834 + 5 − 1 ≈ −72.044224834.
  // Margin = −72.044224834 − (−90) ≈ 17.955775166.
  // For a 10 dB target, d_max = 10^((17.955775166 − 10)/20) × 1 km ≈ 2.499129484 km.
  const result = calculateLinkBudget(link);
  assert.equal(result.eirp, 24);
  near(result.fspl, 100.044224834);
  near(result.receivedPower, -72.044224834);
  near(result.margin, 17.955775166);
  near(result.maxDistanceKm, 2.499129484);
});

test('RF: powers entered in watts convert to dBm before applying gains and losses', () => {
  // 1 W = 30 dBm. At 1 km / 1 GHz with zero gains or losses, Prx = 30 − 92.44.
  // Margin = −62.44 − (−80) = 17.56, so at target 10 dB d_max = 10^(7.56/20) km.
  const result = calculateLinkBudget({
    ...link, txPower: 1, txPowerUnit: 'W', txGain: 0, txLoss: 0,
    rxGain: 0, rxLoss: 0, frequency: 1000, frequencyUnit: 'MHz',
    distance: 1000, distanceUnit: 'm', sensitivity: -80,
  });
  assert.equal(result.eirp, 30);
  near(result.receivedPower, -62.44);
  near(result.margin, 17.56);
  near(result.maxDistanceKm, 2.387811283);
});

test('RF: a blank or omitted target only omits maximum distance', () => {
  // The target does not enter the current-link margin, which stays ≈ 17.955775166 dB.
  for (const targetMargin of ['', '  ', undefined]) {
    const result = calculateLinkBudget({ ...link, targetMargin });
    assert.equal(result.maxDistanceKm, null);
    near(result.margin, 17.955775166);
  }
});

test('RF: zero target margin solves for sensitivity exactly', () => {
  // d_max = 10^(17.955775166/20) km ≈ 7.902941338 km.
  const result = calculateLinkBudget({ ...link, targetMargin: 0 });
  near(result.maxDistanceKm, 7.902941338);
  // At that new separation, the received power equals the entered sensitivity, −90 dBm.
  near(calculateLinkBudget({ ...link, distance: result.maxDistanceKm }).receivedPower, -90);
});

test('RF: a target exceeding the current margin gives a shorter theoretical distance', () => {
  // Raising the target from 0 to 20 dB divides the range by 10.
  near(calculateLinkBudget({ ...link, targetMargin: 20 }).maxDistanceKm, 0.790294134);
});

test('RF: theoretical distance is independent of the evaluated distance', () => {
  // d_max at 10 dB is ≈ 2.499129484 km for both evaluations of the same radio link.
  near(calculateLinkBudget({ ...link, distance: 2000, distanceUnit: 'm' }).maxDistanceKm, 2.499129484);
  near(calculateLinkBudget({ ...link, distance: 1, distanceUnit: 'mi' }).maxDistanceKm, 2.499129484);
});

test('RF: receive power below sensitivity gives a negative margin', () => {
  // Prx ≈ −72.044224834 dBm, sensitivity −70 dBm, difference ≈ −2.044224834 dB.
  near(calculateLinkBudget({ ...link, sensitivity: -70 }).margin, -2.044224834);
});

test('RF: negative gains and levels are valid with zero hardware losses', () => {
  // −10 dBm + (−2 dBi) − 0 = −12 dBm EIRP. Prx = −12 − 92.44 − 3 − 0.
  const result = calculateLinkBudget({
    ...link, txPower: -10, txGain: -2, txLoss: 0, rxGain: -3, rxLoss: 0, frequency: 1,
  });
  near(result.eirp, -12);
  near(result.receivedPower, -107.44);
});

test('RF: zero dBm is valid, zero or negative linear power, frequency and distance are invalid', () => {
  // 0 dBm represents 1 mW, giving 0 + 5 − 1 = 4 dBm EIRP.
  assert.equal(calculateLinkBudget({ ...link, txPower: 0 }).eirp, 4);
  for (const value of [0, -1]) {
    assert.throws(() => calculateLinkBudget({ ...link, txPowerUnit: 'W', txPower: value }), { code: 'non-positive', field: 'txPower' });
    for (const field of ['frequency', 'distance']) {
      assert.throws(() => calculateLinkBudget({ ...link, [field]: value }), { code: 'non-positive', field });
    }
  }
});

test('RF: negative values in subtractive losses and the requested margin are rejected', () => {
  for (const field of ['txLoss', 'rxLoss', 'targetMargin']) {
    assert.throws(() => calculateLinkBudget({ ...link, [field]: -1 }), { code: 'non-negative', field });
  }
});

test('RF: blank numeric fields identify the missing field', () => {
  assert.throws(() => calculateLinkBudget({ ...link, sensitivity: ' ' }), { code: 'empty', field: 'sensitivity' });
  assert.throws(() => calculateLinkBudget({ ...link, frequency: undefined }), { code: 'empty', field: 'frequency' });
});

test('RF: non-numeric fields and invalid units receive distinct errors', () => {
  assert.throws(() => calculateLinkBudget({ ...link, rxGain: 'unknown' }), { code: 'invalid', field: 'rxGain' });
  assert.throws(() => calculateLinkBudget({ ...link, txPowerUnit: 'kW' }), { code: 'unit', field: 'txPowerUnit' });
  assert.throws(() => freeSpaceLoss(1, 'nmi', 1, 'GHz'), { code: 'unit', field: 'distanceUnit' });
  assert.throws(() => freeSpaceLoss(1, 'km', 1, 'THz'), { code: 'unit', field: 'frequencyUnit' });
});

test('RF: non-finite numeric inputs are rejected', () => {
  assert.throws(() => calculateLinkBudget({ ...link, txPower: Infinity }), { code: 'non-finite', field: 'txPower' });
  assert.throws(() => calculateLinkBudget({ ...link, targetMargin: '-Infinity' }), { code: 'non-finite', field: 'targetMargin' });
  assert.throws(() => calculateLinkBudget({ ...link, distance: '1e1000' }), { code: 'non-finite', field: 'distance' });
});

test('RF: localized decimal and scientific notation give the same physical inputs', () => {
  // 2,4 × 10³ MHz = 2.4 GHz, and 1e3 m = 1 km.
  const result = calculateLinkBudget({ ...link, frequency: '2,4e3', frequencyUnit: 'MHz', distance: '1e3', distanceUnit: 'm' });
  near(result.fspl, 100.044224834);
});

test('RF: FSPL can be computed without overflowing linear unit conversion', () => {
  // 10³⁰⁸ GHz = 10³¹¹ MHz, 10⁻³⁰⁸ m = 10⁻³¹¹ km, so the two log terms cancel.
  near(freeSpaceLoss(1e-308, 'm', 1e308, 'GHz'), 32.44);
  assert.throws(() => freeSpaceLoss('1e-1000', 'm', 1, 'GHz'), { code: 'range', field: 'distance' });
});

test('RF: a theoretical distance below binary64 range does not become zero', () => {
  // With a 1e6 dB target, d_max is around 10⁻⁵⁰⁰⁰⁰ km, smaller than the positive binary64 range.
  assert.throws(() => calculateLinkBudget({ ...link, targetMargin: 1e6 }), { code: 'range', field: 'targetMargin' });
});

test('RF: a theoretical distance beyond binary64 range does not become infinite', () => {
  // With −10⁶ dBm sensitivity the exponent of d_max is near +50,000.
  assert.throws(() => calculateLinkBudget({ ...link, sensitivity: -1e6 }), { code: 'range', field: 'targetMargin' });
});

test('RF: overflowing dB arithmetic is reported explicitly', () => {
  // 10³⁰⁸ + 10³⁰⁸ in the EIRP sum is too large for binary64.
  assert.throws(() => calculateLinkBudget({ ...link, txPower: 1e308, txGain: 1e308 }), { code: 'range' });
});
