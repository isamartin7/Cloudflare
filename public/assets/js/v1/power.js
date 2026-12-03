// NIST Metric (SI) Prefixes defines these linear scale exponents relative to watts.
const linearExponents = new Map([
  ['kW', 3], ['W', 0], ['mW', -3], ['uW', -6], ['nW', -9],
]);

// Recommendation ITU-R V.574-5, § 6.1 and § 8, defines these references in watts.
const referenceExponents = new Map([['dBW', 0], ['dBm', -3]]);

const decimal = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i;

function fail(code) {
  throw Object.assign(new RangeError(code), { code });
}

export function parseNumber(input) {
  if (typeof input === 'number') {
    return requireFinite(input);
  }
  if (typeof input !== 'string') {
    fail('invalid');
  }

  const text = input.trim().replaceAll('−', '-');
  if (text === '') {
    fail('empty');
  }
  if (/^[+-]?(?:Infinity|NaN|∞)$/i.test(text)) {
    fail('non-finite');
  }
  if (!decimal.test(text)) {
    fail('invalid');
  }

  const value = requireFinite(Number(text.replace(',', '.')));
  const significand = text.split(/e/i, 1)[0];
  if (value === 0 && /[1-9]/.test(significand)) {
    fail('range');
  }
  return value;
}

function requireFinite(value) {
  if (!Number.isFinite(value)) {
    fail('non-finite');
  }
  return value;
}

function requirePositive(value) {
  if (value <= 0) {
    fail('non-positive');
  }
}

function checkLinearResult(value) {
  if (!Number.isFinite(value) || value === 0) {
    fail('range');
  }
  return value;
}

function powerUnit(unit) {
  return unit === 'µW' || unit === 'μW' ? 'uW' : unit;
}

export function convertPower(input, fromUnit, toUnit) {
  const from = powerUnit(fromUnit);
  const to = powerUnit(toUnit);
  const fromLinear = linearExponents.has(from);
  const toLinear = linearExponents.has(to);
  const fromExponent = (fromLinear ? linearExponents : referenceExponents).get(from);
  const toExponent = (toLinear ? linearExponents : referenceExponents).get(to);
  if (fromExponent === undefined || toExponent === undefined) {
    fail('unit');
  }

  const value = parseNumber(input);
  if (fromLinear) {
    if (value === 0 && toLinear) return 0;
    requirePositive(value);
  }
  if (from === to) {
    return value;
  }

  const exponentDifference = fromExponent - toExponent;
  if (fromLinear && toLinear) {
    // NIST Metric (SI) Prefixes: apply the ratio of the two decimal scale factors.
    const scaled = exponentDifference < 0
      ? value / 10 ** -exponentDifference
      : value * 10 ** exponentDifference;
    return checkLinearResult(scaled);
  }
  if (fromLinear) {
    // ITU-R V.574-5, § 6.1: L = 10 log10(P / P_ref).
    const reference = 10 ** -exponentDifference;
    const relativeDifference = (value - reference) / reference;
    if (Math.abs(relativeDifference) < 0.5) {
      // Preserve very small level differences when the power is close to its reference.
      return 10 * Math.LOG10E * Math.log1p(relativeDifference);
    }
    // At other magnitudes, log the scale separately to avoid an out-of-range quotient.
    return 10 * (Math.log10(value) + exponentDifference);
  }
  if (toLinear) {
    // ITU-R V.574-5, § 6.1, inverted: P = P_ref × 10^(L / 10).
    // Include the unit change in the exponent so an intermediate watt value is unnecessary.
    return checkLinearResult(10 ** (value / 10 + exponentDifference));
  }
  // ITU-R V.574-5, § 6.1: changing reference adds 10 log10(P_ref_from / P_ref_to).
  return value + 10 * exponentDifference;
}

export function convertRatio(input, from, to) {
  if ((from !== 'ratio' && from !== 'dB') || (to !== 'ratio' && to !== 'dB')) {
    fail('unit');
  }

  const value = parseNumber(input);
  if (from === 'ratio') {
    if (value === 0 && to === 'ratio') return 0;
    requirePositive(value);
  }
  if (from === to) {
    return value;
  }
  // ITU-R V.574-5, Annex 1, § 1.2 and § 6.2: L = 10 log10(R), so R = 10^(L / 10).
  return from === 'ratio' ? 10 * Math.log10(value) : checkLinearResult(10 ** (value / 10));
}

export function formatNumber(value, significantDigits = 4, locale = 'es') {
  requireFinite(value);
  if (!Number.isInteger(significantDigits) || significantDigits < 1 || significantDigits > 15) {
    fail('precision');
  }

  const magnitude = Math.abs(value);
  const scientific = magnitude !== 0 && (magnitude < 0.0001 || magnitude >= 10_000_000);
  return new Intl.NumberFormat(locale, {
    maximumSignificantDigits: significantDigits,
    notation: scientific ? 'scientific' : 'standard',
    useGrouping: false,
  }).format(value === 0 ? 0 : value);
}
