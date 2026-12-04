import assert from 'node:assert/strict';
import test from 'node:test';
import { designDivider, resistorSeries, voltageDivider } from '../public/assets/js/v1/divider.js';

const basic = { vin: 5, r1: 10_000, r2: 10_000 };
const design = { vin: 5, target: 2.5, series: 'E24' };

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) <= Math.abs(expected) * 1e-12,
    `Expected ${expected}, received ${actual}`);
}

test('equal resistors divide 5 V in half', () => {
  // 5 × 10 kΩ / 20 kΩ = 2.5 V.
  assert.equal(voltageDivider(basic).vout, 2.5);
});

test('10 kΩ and 3.3 kΩ divide 12 V to approximately 2.977 V', () => {
  // 12 × 33 / 133 = 396/133 V.
  close(voltageDivider({ vin: 12, r1: 10_000, r2: 3300 }).vout, 396 / 133);
});

test('equal 10 kΩ load shunts the lower resistor to 5 kΩ', () => {
  const result = voltageDivider({ ...basic, vin: 10, load: 10_000 });
  // 10 kΩ || 10 kΩ = 5 kΩ, and 10 × 5 / 15 = 10/3 V.
  assert.equal(result.equivalentBottom, 5000);
  close(result.vout, 10 / 3);
  assert.equal(result.unloadedVout, 5);
});

test('current and dissipation agree with Ohm’s law', () => {
  const result = voltageDivider(basic);
  // 5 V / 20000 Ω = 250 µA, and 2.5 V × 250 µA = 0.625 mW.
  assert.equal(result.current, 0.00025);
  assert.equal(result.power1, 0.000625);
  assert.equal(result.power2, 0.000625);
});

test('loaded current and resistor dissipation use separate branch currents', () => {
  const result = voltageDivider({ ...basic, vin: 10, load: 10_000 });
  // Source: 10/15000 A. R1: (20/3)V × (1/1500)A. R2: (10/3)V² / 10000 Ω.
  close(result.current, 1 / 1500);
  close(result.power1, 1 / 225);
  close(result.power2, 1 / 900);
});

test('5% component tolerance has opposite extrema at the two ratio corners', () => {
  const result = voltageDivider({ ...basic, tolerance: 5 });
  // 5 × 9500 / 20000 = 2.375 V and 5 × 10500 / 20000 = 2.625 V.
  assert.equal(result.minVout, 2.375);
  assert.equal(result.maxVout, 2.625);
});

test('1% component tolerance narrows the worst-case output range', () => {
  const result = voltageDivider({ ...basic, tolerance: 1 });
  // 5 × 9900 / 20000 = 2.475 V, then swap 9900 and 10100.
  assert.equal(result.minVout, 2.475);
  assert.equal(result.maxVout, 2.525);
});

test('loaded tolerance treats the load as fixed and recalculates both corners', () => {
  const result = voltageDivider({ ...basic, vin: 10, load: 10_000, tolerance: 5 });
  // Low corner: R2||RL = (19/39) × 10 kΩ and R1 = (21/20) × 10 kΩ.
  close(result.minVout, 3800 / 1199);
  // High corner: R2||RL = (21/41) × 10 kΩ and R1 = (19/20) × 10 kΩ.
  close(result.maxVout, 4200 / 1199);
});

test('negative supply preserves polarity and the tolerance range stays ordered', () => {
  const result = voltageDivider({ ...basic, vin: -5, tolerance: '5' });
  assert.equal(result.vout, -2.5);
  assert.equal(result.minVout, -2.625);
  assert.equal(result.maxVout, -2.375);
  assert.equal(result.power1, 0.000625);
});

test('no source voltage yields zero output, current and dissipated power', () => {
  const result = voltageDivider({ ...basic, vin: 0 });
  for (const key of ['vout', 'current', 'power1', 'power2']) assert.equal(result[key], 0);
});

test('very large and very small resistors can have the same valid output ratio', () => {
  close(voltageDivider({ vin: 1, r1: 1e300, r2: 1e300 }).vout, 0.5);
  close(voltageDivider({ vin: 1, r1: 1e-300, r2: 1e-300 }).vout, 0.5);
});

test('unrepresentable total resistance fails instead of producing a false zero', () => {
  assert.throws(() => voltageDivider({ ...basic, r1: 1e308, r2: 1e308 }), { code: 'range', field: 'r1' });
});

test('dissipation outside the finite numeric range is rejected', () => {
  assert.throws(() => voltageDivider({ vin: 1e160, r1: 1, r2: 1 }), { code: 'range', field: 'vin' });
});

test('positive resistance is required for R1, R2 and a connected load', () => {
  for (const field of ['r1', 'r2', 'load']) {
    assert.throws(() => voltageDivider({ ...basic, [field]: '0' }), { code: 'positive', field });
    assert.throws(() => voltageDivider({ ...basic, [field]: '-1' }), { code: 'positive', field });
  }
});

test('required empty, malformed and non-finite numeric values report the field', () => {
  for (const [vin, code] of [['', 'empty'], ['five', 'invalid'], [Infinity, 'non-finite'], ['-∞', 'non-finite']]) {
    assert.throws(() => voltageDivider({ ...basic, vin }), { code, field: 'vin' });
  }
});

test('optional whitespace is treated as an open load, with shared decimal parsing for the voltage', () => {
  assert.equal(voltageDivider({ ...basic, vin: '5,0', load: ' ', tolerance: '' }).vout, 2.5);
});

test('IEC 60063 tables contain the named counts, E12 is a subset of E24, and values are unique', () => {
  assert.equal(resistorSeries.E12.length, 12);
  assert.equal(resistorSeries.E24.length, 24);
  assert.equal(resistorSeries.E96.length, 96);
  assert.ok(resistorSeries.E12.every((n) => resistorSeries.E24.includes(n)));
  for (const values of Object.values(resistorSeries)) assert.equal(new Set(values).size, values.length);
  assert.ok(resistorSeries.E24.includes(820));
  assert.ok(resistorSeries.E96.includes(825));
  assert.equal(resistorSeries.E96.at(-1), 976);
});

test('design returns three exact nominal half-voltage pairs in its deterministic tie order', () => {
  const result = designDivider(design);
  assert.equal(result.length, 3);
  // The target ratio of 1/2 is exact when R1=R2. The closest E24 pair to 10 kΩ total is 5.1 kΩ + 5.1 kΩ.
  assert.equal(result[0].r1, 5100);
  assert.equal(result[0].r2, 5100);
  assert.ok(result.every(({ r1, r2, errorPercent }) => r1 === r2 && errorPercent === 0));
});

test('nominal resistance constraints are inclusive and can leave only one exact pair', () => {
  const [best] = designDivider({ ...design, series: 'E12', minTotal: 20_000, maxTotal: 20_000 });
  assert.equal(best.r1, 10_000);
  assert.equal(best.r2, 10_000);
  assert.equal(best.totalResistance, 20_000);
});

test('design returns signed relative error, current and both resistor powers', () => {
  const [best] = designDivider({
    vin: 12, target: 3, series: 'E24', minTotal: 13_300, maxTotal: 13_300, tolerance: '5',
  });
  assert.equal(best.r1, 10_000);
  assert.equal(best.r2, 3300);
  close(best.vout, 396 / 133);
  // ((396/133 - 3) / 3) × 100 = -100/133 %.
  close(best.errorPercent, -100 / 133);
  close(best.current, 12 / 13_300);
  close(best.power1, (12 / 13_300) ** 2 * 10_000);
  close(best.power2, (12 / 13_300) ** 2 * 3300);
  assert.ok(best.minVout < best.vout && best.maxVout > best.vout);
});

test('absolute source-current limit applies equally to negative supplies', () => {
  const result = designDivider({ ...design, vin: -5, target: -2.5, series: 'E96', maxCurrent: 0.0001 });
  assert.equal(result.length, 3);
  // |Vin| / Imax = 50000 Ω. 2 × 25500 Ω is the nearest permitted total from the E96 list.
  assert.equal(result[0].r1, 25_500);
  assert.equal(result[0].r2, 25_500);
  assert.ok(result.every(({ current }) => Math.abs(current) <= 0.0001));
});

test('the E96 search includes its small stock values to the milliohm', () => {
  const [best] = designDivider({ ...design, series: 'E96', minTotal: 0.204, maxTotal: 0.204 });
  assert.equal(best.r1, 0.102);
  assert.equal(best.r2, 0.102);
});

test('a range below two stock resistors returns no proposals', () => {
  assert.deepEqual(designDivider({ ...design, maxTotal: 0.1 }), []);
});

test('incompatible supply and target, inconsistent bounds and invalid series are rejected', () => {
  for (const settings of [{ target: 0 }, { target: -1 }, { target: 5 }, { target: 6 }]) {
    assert.throws(() => designDivider({ ...design, ...settings }), { code: 'target', field: 'target' });
  }
  assert.throws(() => designDivider({ ...design, vin: 0 }), { code: 'nonzero', field: 'vin' });
  assert.throws(() => designDivider({ ...design, minTotal: 20, maxTotal: 10 }), { code: 'bounds', field: 'maxTotal' });
  assert.throws(() => designDivider({ ...design, series: 'E25' }), { code: 'unit', field: 'series' });
});

test('only the two supported nonzero tolerance percentages are accepted', () => {
  assert.throws(() => voltageDivider({ ...basic, tolerance: 10 }), { code: 'tolerance', field: 'tolerance' });
});
