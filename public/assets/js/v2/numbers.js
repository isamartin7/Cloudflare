const decimal = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i;

export function fail(code) {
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

export function requireFinite(value) {
  if (!Number.isFinite(value)) {
    fail('non-finite');
  }
  return value;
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
