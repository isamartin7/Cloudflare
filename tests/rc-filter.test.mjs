import assert from 'node:assert/strict';
import { test } from 'node:test';

import { calculateRcFilter } from '../public/assets/js/v1/rc-filter.js';

const example = { resistance: 10, resistanceUnit: 'kohm', capacitance: 100, capacitanceUnit: 'nF' };

function close(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.abs(expected), `${actual} ≈ ${expected}`);
}

test('10 kΩ and 100 nF give a 159.15 Hz cutoff and a 1 ms time constant', () => {
  // 10,000 Ω × 0.0000001 F = 0.001 s and 1/(2π × 0.001 s) ≈ 159.154943 Hz.
  const result = calculateRcFilter(example);
  close(result.cutoffHz, 159.15494309189535);
  close(result.timeConstantSeconds, 0.001);
});

test('1 kΩ and 159.155 nF give approximately 1 kHz', () => {
  // 1/(2π × 1000 Ω × 0.000000159155 F) ≈ 1000 Hz.
  const result = calculateRcFilter({ ...example, resistance: 1, capacitance: 159.155 });
  close(result.cutoffHz, 1000, 1e-6);
});

test('design capacitance for 1 kΩ and a 1 kHz cutoff', () => {
  // 1/(2π × 1000 Hz × 1000 Ω) = 1/(2π × 10⁶) F ≈ 159.155 nF.
  const result = calculateRcFilter({
    solve: 'capacitance', cutoff: 1, cutoffUnit: 'kHz', resistance: 1, resistanceUnit: 'kohm',
  });
  close(result.capacitanceFarads, 159.15494309189535e-9);
  close(result.timeConstantSeconds, 159.15494309189535e-6);
});

test('a 1 kHz high-pass design has the worked response at 100 Hz', () => {
  // C = 1/(2π × 10⁶) F and f/fc = 0.1, so |H| = 1/√101 and φ = atan(10).
  const result = calculateRcFilter({
    solve: 'capacitance', topology: 'high-pass', resistance: 1, resistanceUnit: 'kohm',
    cutoff: 1, cutoffUnit: 'kHz', frequency: 100,
  });
  close(result.capacitanceFarads, 159.15494309189535e-9);
  close(result.gainDb, -20.043213737826427);
  close(result.phaseDegrees, 84.28940686250037);
});

test('design resistance for 100 nF and a 100 Hz cutoff', () => {
  // 1/(2π × 100 Hz × 100 nF) = 1/(2π × 10⁻⁵) Ω ≈ 15.915 kΩ.
  const result = calculateRcFilter({ ...example, solve: 'resistance', cutoff: 100 });
  close(result.resistanceOhms, 15915.494309189535);
  assert.equal(result.cutoffHz, 100);
});

test('low-pass cutoff yields −3.0103 dB and −45°', () => {
  // At f/fc = 1, |H| = 1/√2, so 20 log10(|H|) = −10 log10(2) and φ = −atan(1).
  const result = calculateRcFilter({ ...example, frequency: 159.15494309189535 });
  close(result.gainDb, -3.010299956639812);
  close(result.phaseDegrees, -45);
});

test('high-pass cutoff yields −3.0103 dB and +45°', () => {
  // At f/fc = 1, |H| = 1/√2 and φ = 90° − 45°.
  const result = calculateRcFilter({ ...example, topology: 'high-pass', frequency: 159.15494309189535 });
  close(result.gainDb, -3.010299956639812);
  close(result.phaseDegrees, 45);
});

test('low-pass loses approximately 20.043 dB one decade above cutoff', () => {
  // At f/fc = 10, 20 log10(1/√101) = −10 log10(101) and φ = −atan(10).
  const result = calculateRcFilter({ ...example, frequency: 1.5915494309189535, frequencyUnit: 'kHz' });
  close(result.gainDb, -20.043213737826427);
  close(result.phaseDegrees, -84.28940686250037);
});

test('high-pass has the reciprocal stopband response one decade below cutoff', () => {
  // At f/fc = 0.1, |H| = 0.1/√1.01 = 1/√101, and φ = atan(10).
  const result = calculateRcFilter({ ...example, topology: 'high-pass', frequency: 15.915494309189535 });
  close(result.gainDb, -20.043213737826427);
  close(result.phaseDegrees, 84.28940686250037);
});

test('low-pass near the passband has a finite small negative response', () => {
  // At f/fc = 0.1, gain = −10 log10(1.01) dB and phase = −atan(0.1).
  const result = calculateRcFilter({ ...example, frequency: 15.915494309189535 });
  close(result.gainDb, -0.0432137378264258);
  close(result.phaseDegrees, -5.710593137499643);
});

test('high-pass phase stays positive well above cutoff', () => {
  // At fc = 1 Hz and f = 1 GHz, atan(10⁻⁹) radians ≈ 5.72958 × 10⁻⁸°.
  const result = calculateRcFilter({ ...example, cutoff: 1, solve: 'capacitance',
    topology: 'high-pass', frequency: 1, frequencyUnit: 'GHz' });
  close(result.phaseDegrees, 5.729577951308232e-8);
});

test('low-pass at DC leaves the input unchanged', () => {
  // H(0) = 1, hence 20 log10(1) = 0 dB and arg(1) = 0°.
  const result = calculateRcFilter({ ...example, frequency: 0 });
  assert.equal(result.gainDb, 0);
  assert.equal(result.phaseDegrees, 0);
});

test('high-pass at DC reports zero output and an undefined phase', () => {
  // H(0) = 0, so its limiting level is −∞ dB and arg(0) is undefined.
  const result = calculateRcFilter({ ...example, topology: 'high-pass', frequency: 0 });
  assert.equal(result.gainDb, -Infinity);
  assert.equal(result.phaseDegrees, null);
});

test('the response frequency may be omitted or empty while sizing the filter', () => {
  for (const frequency of [undefined, '', '  ']) {
    const result = calculateRcFilter({ ...example, frequency });
    close(result.cutoffHz, 159.15494309189535);
    assert.equal(result.gainDb, null);
    assert.equal(result.phaseDegrees, null);
  }
});

test('megaohms and picofarads keep their SI scale', () => {
  // 10⁶ Ω × 10⁻¹² F = 10⁻⁶ s, so fc = 1 MHz/(2π) ≈ 159.15 kHz.
  const result = calculateRcFilter({ resistance: 1, resistanceUnit: 'Mohm', capacitance: 1, capacitanceUnit: 'pF' });
  close(result.timeConstantSeconds, 1e-6);
  close(result.cutoffHz, 159154.94309189535);
});

test('decimal comma and signed scientific notation reach the same reference circuit', () => {
  // 1,0e+1 kΩ × 1.0e2 nF = 10 kΩ × 100 nF = 1 ms.
  const result = calculateRcFilter({ ...example, resistance: '1,0e+1', capacitance: '1.0e2' });
  close(result.timeConstantSeconds, 0.001);
});

test('a very large time constant can still yield a representable cutoff', () => {
  // τ = 10³⁰⁸ Ω × 1 F = 10³⁰⁸ s. Divide by τ after taking 1/(2π).
  const result = calculateRcFilter({ resistance: 1e308, capacitance: 1 });
  assert.equal(result.timeConstantSeconds, 1e308);
  close(result.cutoffHz, 1.5915494309189535e-309);
});

test('an unrepresentably small high-pass frequency ratio has a finite dB result', () => {
  // At f = 10⁻³⁰⁰ Hz and fc = 10³⁰⁰ Hz, stopband level tends to 20 log10(10⁻⁶⁰⁰).
  const result = calculateRcFilter({ ...example, solve: 'capacitance', cutoff: 1e300,
    topology: 'high-pass', frequency: 1e-300 });
  close(result.gainDb, -12000);
  assert.equal(result.phaseDegrees, 90);
});

test('an unrepresentably large low-pass frequency ratio has a finite dB result', () => {
  // At f = 10³⁰⁰ Hz and fc = 10⁻³⁰⁰ Hz, stopband level tends to 20 log10(10⁻⁶⁰⁰).
  const result = calculateRcFilter({ ...example, solve: 'resistance', cutoff: 1e-300, frequency: 1e300 });
  close(result.gainDb, -12000);
  assert.equal(result.phaseDegrees, -90);
});

test('only fields needed for the selected unknown are evaluated', () => {
  const result = calculateRcFilter({ ...example, cutoff: 'invalid' });
  close(result.cutoffHz, 159.15494309189535);
});

test('zero or negative resistance and capacitance are rejected', () => {
  for (const field of ['resistance', 'capacitance']) {
    for (const value of [0, -1]) {
      assert.throws(() => calculateRcFilter({ ...example, [field]: value }), { code: 'non-positive', field });
    }
  }
});

test('zero and negative cutoff frequencies are rejected when solving for a component', () => {
  for (const cutoff of [0, -1]) {
    assert.throws(() => calculateRcFilter({ ...example, solve: 'capacitance', cutoff }),
      { code: 'non-positive', field: 'cutoff' });
  }
});

test('a negative evaluation frequency is rejected separately from DC', () => {
  assert.throws(() => calculateRcFilter({ ...example, frequency: -1 }),
    { code: 'negative-frequency', field: 'frequency' });
});

test('empty, nonnumeric and infinite input receive identifiable errors', () => {
  for (const [resistance, code] of [['', 'empty'], ['no value', 'invalid'], [Infinity, 'non-finite'], ['∞', 'non-finite']]) {
    assert.throws(() => calculateRcFilter({ ...example, resistance }), { code, field: 'resistance' });
  }
});

test('scaling detects overflow or underflow before using an invalid SI value', () => {
  assert.throws(() => calculateRcFilter({ ...example, resistance: 1e308 }), { code: 'range', field: 'resistance' });
  assert.throws(() => calculateRcFilter({ ...example, capacitance: 1e-320 }), { code: 'range', field: 'capacitance' });
});

test('cutoffs, components and time constants outside the representable range are rejected', () => {
  assert.throws(() => calculateRcFilter({ resistance: 1e-160, capacitance: 1e-160 }), { code: 'range' });
  assert.throws(() => calculateRcFilter({ resistance: 1e160, capacitance: 1e160 }), { code: 'range' });
  assert.throws(() => calculateRcFilter({ solve: 'capacitance', cutoff: 1e300, resistance: 1e300 }), { code: 'range' });
});

test('unknown units, topology and solve modes are rejected', () => {
  assert.throws(() => calculateRcFilter({ ...example, capacitanceUnit: 'uH' }), { code: 'unit', field: 'capacitanceUnit' });
  assert.throws(() => calculateRcFilter({ ...example, topology: 'band-pass' }), { code: 'topology', field: 'topology' });
  assert.throws(() => calculateRcFilter({ ...example, solve: 'phase' }), { code: 'mode' });
});
