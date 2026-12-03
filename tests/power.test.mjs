import assert from 'node:assert/strict';
import test from 'node:test';
import { convertPower, convertRatio, formatNumber, parseNumber } from '../public/assets/js/v2/power.js';

test('one milliwatt is the dBm reference', () => {
  // 10 log10(1 mW / 1 mW) = 10 log10(1) = 0.
  assert.equal(convertPower(1, 'mW', 'dBm'), 0);
});

test('one watt is the dBW reference', () => {
  // 10 log10(1 W / 1 W) = 0.
  assert.equal(convertPower(1, 'W', 'dBW'), 0);
});

test('one watt equals 30 dBm', () => {
  // 1 W / 1 mW = 1000 = 10³, so 10 × 3 = 30.
  assert.equal(convertPower(1, 'W', 'dBm'), 30);
});

test('one milliwatt equals −30 dBW', () => {
  // 1 mW / 1 W = 10⁻³, so 10 × (−3) = −30.
  assert.equal(convertPower(1, 'mW', 'dBW'), -30);
});

test('zero dBm equals one milliwatt', () => {
  // 1 mW × 10^(0/10) = 1 mW.
  assert.equal(convertPower(0, 'dBm', 'mW'), 1);
});

test('zero dBW equals one thousand milliwatts', () => {
  // 1 W × 10^(0/10) = 1 W = 1000 mW.
  assert.equal(convertPower(0, 'dBW', 'mW'), 1000);
});

test('negative dBm produces positive power below one milliwatt', () => {
  // 1 mW × 10^(−20/10) = 0.01 mW = 10 µW.
  assert.equal(convertPower(-20, 'dBm', 'uW'), 10);
});

test('ten microwatts maps to −20 dBm', () => {
  // 10 µW / 1 mW = 10⁻², so 10 × (−2) = −20.
  assert.equal(convertPower(10, 'µW', 'dBm'), -20);
});

test('greek mu is accepted in the microwatt unit', () => {
  // 0.5 mW = 0.5 × 10³ µW = 500 µW.
  assert.equal(convertPower(0.5, 'mW', 'μW'), 500);
});

test('negative dBW produces positive power below one watt', () => {
  // 1 W × 10^(−10/10) = 0.1 W = 100 mW.
  assert.equal(convertPower(-10, 'dBW', 'mW'), 100);
});

test('direct dBm to dBW subtracts 30', () => {
  // 43 dBm + 10 log10(1 mW / 1 W) = 43 − 30 = 13 dBW.
  assert.equal(convertPower(43, 'dBm', 'dBW'), 13);
});

test('direct dBW to dBm adds 30', () => {
  // −50 dBW + 10 log10(1 W / 1 mW) = −50 + 30 = −20 dBm.
  assert.equal(convertPower(-50, 'dBW', 'dBm'), -20);
});

test('a kilowatt scales across twelve powers of ten to nanowatts', () => {
  // 1 kW = 10³ W and 1 W = 10⁹ nW, giving 10¹² nW.
  assert.equal(convertPower(1, 'kW', 'nW'), 1e12);
});

test('a nanowatt scales back across twelve powers of ten', () => {
  // 1 nW = 10⁻⁹ W and 1 kW = 10³ W, giving 10⁻¹² kW.
  assert.equal(convertPower(1, 'nW', 'kW'), 1e-12);
});

test('a decimal power value converts directly across SI units', () => {
  // 2500 W / 1000 W per kW = 2.5 kW.
  assert.equal(convertPower(2500, 'W', 'kW'), 2.5);
});

test('a finite total can exceed the range in an intermediate power unit', () => {
  // 3090 dBW = 10³⁰⁹ W = 10³⁰⁶ kW.
  assert.equal(convertPower(3090, 'dBW', 'kW'), 1e306);
});

test('subnormal watt values remain valid as nanowatts', () => {
  // −3240 dBm = 10⁻³²⁴ mW = 10⁻³¹⁸ nW, using 10⁶ nW per mW.
  assert.equal(convertPower(-3240, 'dBm', 'nW'), 1e-318);
});

test('finite logarithmic conversion avoids an overflowing intermediate quotient', () => {
  // 10³⁰⁸ W / 1 mW = 10³¹¹, so 10 × 311 = 3110 dBm.
  assert.equal(convertPower(1e308, 'W', 'dBm'), 3110);
});

test('a level very close to the reference retains its sign', () => {
  // The next binary64 value above 1000 differs by 2⁻⁴³. For the tiny
  // relative difference x = 2⁻⁴³ / 1000, 10 log10(1 + x) ≈ 4.94 × 10⁻¹⁶.
  const level = convertPower(1000 + 2 ** -43, 'uW', 'dBm');
  assert.ok(level > 4.9e-16 && level < 5e-16);
});

test('unity power ratio converts to zero dB', () => {
  // 10 log10(1) = 0.
  assert.equal(convertRatio(1, 'ratio', 'dB'), 0);
});

test('zero dB converts to unity power ratio', () => {
  // 10^(0/10) = 1.
  assert.equal(convertRatio(0, 'dB', 'ratio'), 1);
});

test('a 100:1 power ratio converts to 20 dB', () => {
  // 100 = 10², so the level difference is 10 × 2 = 20 dB.
  assert.equal(convertRatio(100, 'ratio', 'dB'), 20);
});

test('one hundredth of the reference power converts to −20 dB', () => {
  // 0.01 = 10⁻², so the level difference is 10 × (−2) = −20 dB.
  assert.equal(convertRatio(0.01, 'ratio', 'dB'), -20);
});

test('−30 dB converts to one thousandth of the reference power', () => {
  // 10^(−30/10) = 10⁻³ = 0.001.
  assert.equal(convertRatio(-30, 'dB', 'ratio'), 0.001);
});

test('power doubling is approximately 3.0103 dB', () => {
  // log10(2) ≈ 0.30103, so 10 × 0.30103 ≈ 3.0103.
  assert.ok(Math.abs(convertRatio(2, 'ratio', 'dB') - 3.0103) < 1e-6);
});

test('zero power converts to zero in other linear power units', () => {
  // 0 W × 1000 mW/W = 0 mW.
  assert.equal(convertPower(0, 'W', 'mW'), 0);
});

test('zero linear power has no finite logarithmic level', () => {
  assert.throws(() => convertPower(0, 'W', 'dBm'), { code: 'non-positive' });
});

test('negative linear power is outside the domain', () => {
  assert.throws(() => convertPower(-1, 'mW', 'W'), { code: 'non-positive' });
});

test('a zero power ratio remains zero on a linear scale', () => {
  // The numerator 0 W divided by any positive reference power equals 0.
  assert.equal(convertRatio(0, 'ratio', 'ratio'), 0);
});

test('zero has no finite logarithmic ratio and negative ratios are outside the domain', () => {
  assert.throws(() => convertRatio(0, 'ratio', 'dB'), { code: 'non-positive' });
  assert.throws(() => convertRatio(-2, 'ratio', 'ratio'), { code: 'non-positive' });
});

test('a conversion too large for JavaScript numbers raises a range error', () => {
  // 3100 dBW becomes 10³¹⁰ W, above the largest finite binary64 value.
  assert.throws(() => convertPower(3100, 'dBW', 'W'), { code: 'range' });
  assert.throws(() => convertRatio(3100, 'dB', 'ratio'), { code: 'range' });
  assert.throws(() => convertPower(1e308, 'kW', 'nW'), { code: 'range' });
});

test('underflow never silently reports zero power or a zero ratio', () => {
  // 10⁻³³⁰ is below the positive binary64 range.
  assert.throws(() => convertPower(-3300, 'dBW', 'W'), { code: 'range' });
  assert.throws(() => convertRatio(-3300, 'dB', 'ratio'), { code: 'range' });
  assert.throws(() => convertPower(1e-320, 'nW', 'kW'), { code: 'range' });
});

test('ratios and absolute levels require separate units', () => {
  assert.throws(() => convertPower(1, 'dB', 'dBm'), { code: 'unit' });
  assert.throws(() => convertRatio(1, 'dBm', 'ratio'), { code: 'unit' });
});

test('decimal comma and signed scientific notation parse without grouping', () => {
  // 1.25 × 10³ mW = 1250 mW = 1.25 W.
  assert.equal(convertPower(' 1,25e+3 ', 'mW', 'W'), 1.25);
  assert.equal(parseNumber('−,5e−1'), -0.05);
});

test('empty input and non-numeric text raise separate errors', () => {
  assert.throws(() => convertPower('  ', 'W', 'mW'), { code: 'empty' });
  assert.throws(() => convertRatio('1 dB', 'dB', 'ratio'), { code: 'invalid' });
  assert.throws(() => parseNumber('0x10'), { code: 'invalid' });
  assert.throws(() => parseNumber('1,234.50'), { code: 'invalid' });
});

test('non-finite inputs fail explicitly', () => {
  for (const input of [Infinity, -Infinity, NaN, 'Infinity', '∞', 'NaN', '1e1000']) {
    assert.throws(() => parseNumber(input), { code: 'non-finite' });
  }
});

test('underflow in scientific input is distinguished from exact zero', () => {
  assert.throws(() => parseNumber('1e-1000'), { code: 'range' });
  assert.equal(parseNumber('0e-1000'), 0);
});

test('display precision rounds significant digits using the selected locale', () => {
  assert.equal(formatNumber(12.345, 3, 'es'), '12,3');
  assert.equal(formatNumber(12.345, 4, 'en'), '12.35');
  assert.equal(formatNumber(-0, 4, 'en'), '0');
});

test('extreme display values use localized scientific notation', () => {
  assert.equal(formatNumber(0.000012345, 3, 'es'), '1,23E-5');
  assert.equal(formatNumber(123456789, 3, 'en'), '1.23E8');
});

test('display precision outside the supported integer range is rejected', () => {
  assert.throws(() => formatNumber(1, 0), { code: 'precision' });
  assert.throws(() => formatNumber(1, 16), { code: 'precision' });
  assert.throws(() => formatNumber(1, 3.5), { code: 'precision' });
});
