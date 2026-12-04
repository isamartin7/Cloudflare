import { designDivider, voltageDivider } from './divider.js';
import { parseNumber } from '../v2/numbers.js';
import { mountTool } from './tool-ui.js';

const resistanceUnits = { ohm: 1, kohm: 1000, Mohm: 1e6 };
const currentUnits = { A: 1, mA: 1e-3, uA: 1e-6 };
const text = {
  es: {
    output: 'Tensión de salida', unloaded: 'Salida sin carga', bottom: 'R₂ en paralelo con Rₗ',
    current: 'Corriente de entrada', minimum: 'Tensión mínima', maximum: 'Tensión máxima',
    magnitude: 'Magnitud', option: 'Opción', ranking: 'Parejas ordenadas por error absoluto', first: 'Primera opción',
    noMatch: 'Ninguna pareja de la serie cumple estas restricciones en el intervalo de búsqueda.',
  },
  en: {
    output: 'Output voltage', unloaded: 'Unloaded output', bottom: 'R₂ in parallel with Rₗ',
    current: 'Input current', minimum: 'Minimum voltage', maximum: 'Maximum voltage',
    magnitude: 'Quantity', option: 'Option', ranking: 'Pairs ranked by absolute error', first: 'Highest-ranked pair',
    noMatch: 'No pair in the selected series meets these limits within the search range.',
  },
};

function scaled(values, field, units, optional = false) {
  const input = values[field];
  if (optional && (input === undefined || input.trim() === '')) return undefined;
  try {
    const value = parseNumber(input);
    const unit = values[`${field}Unit`];
    if (!Object.hasOwn(units, unit)) throw Object.assign(new RangeError('unit'), { code: 'unit' });
    const result = value * units[unit];
    if (!Number.isFinite(result) || (value !== 0 && result === 0)) {
      throw Object.assign(new RangeError('range'), { code: 'range' });
    }
    return result;
  } catch (error) {
    if (error instanceof RangeError) error.field = field;
    throw error;
  }
}

function resistance(value) {
  if (value >= 1e6) return { value: value / 1e6, unit: 'MΩ' };
  if (value >= 1000) return { value: value / 1000, unit: 'kΩ' };
  return { value, unit: 'Ω' };
}

function compact(value, unit) {
  const magnitude = Math.abs(value);
  if (magnitude === 0 || magnitude >= 1) return { value, unit };
  if (magnitude >= 1e-3) return { value: value * 1000, unit: `m${unit}` };
  if (magnitude >= 1e-6) return { value: value * 1e6, unit: `µ${unit}` };
  return { value: value * 1e9, unit: `n${unit}` };
}

function designResult(values, labels) {
  const solutions = designDivider({
    vin: values.vin, target: values.target, series: values.series, tolerance: values.tolerance,
    minTotal: scaled(values, 'minTotal', resistanceUnits, true),
    maxTotal: scaled(values, 'maxTotal', resistanceUnits, true),
    maxCurrent: scaled(values, 'maxCurrent', currentUnits, true),
  });
  if (!solutions.length) return { metrics: [], note: labels.noMatch };

  const rows = [
    ['R₁', (item) => resistance(item.r1)],
    ['R₂', (item) => resistance(item.r2)],
    ['R₁ + R₂', (item) => resistance(item.totalResistance)],
    [labels.output, (item) => ({ value: item.vout, unit: 'V' })],
    ['Error', (item) => ({ value: item.errorPercent, unit: '%' })],
    [labels.current, (item) => compact(item.current, 'A')],
    ['P₁', (item) => compact(item.power1, 'W')],
    ['P₂', (item) => compact(item.power2, 'W')],
  ];
  if (solutions[0].minVout !== undefined) {
    rows.push(
      [labels.minimum, (item) => ({ value: item.minVout, unit: 'V' })],
      [labels.maximum, (item) => ({ value: item.maxVout, unit: 'V' })],
    );
  }
  return {
    metrics: [
      { label: `${labels.first} · R₁`, ...resistance(solutions[0].r1) },
      { label: `${labels.first} · R₂`, ...resistance(solutions[0].r2) },
      { label: labels.output, value: solutions[0].vout, unit: 'V' },
    ],
    table: {
      caption: labels.ranking,
      headers: [labels.magnitude, ...solutions.map((_, index) => `${labels.option} ${index + 1}`)],
      rows: rows.map(([label, cell]) => [label, ...solutions.map(cell)]),
      rowHeaders: true,
    },
  };
}

function calculate(values, mode, locale) {
  const labels = text[locale];
  if (mode === 'design') return designResult(values, labels);
  const loaded = mode === 'loaded';
  const result = voltageDivider({
    vin: values.vin,
    r1: scaled(values, 'r1', resistanceUnits),
    r2: scaled(values, 'r2', resistanceUnits),
    load: loaded ? scaled(values, 'load', resistanceUnits) : undefined,
    tolerance: values.tolerance,
  });

  const metrics = [{ label: labels.output, value: result.vout, unit: 'V' }];
  if (loaded) metrics.push(
    { label: labels.unloaded, value: result.unloadedVout, unit: 'V' },
    { label: labels.bottom, ...resistance(result.equivalentBottom) },
  );
  metrics.push(
    { label: labels.current, ...compact(result.current, 'A') },
    { label: 'P₁', ...compact(result.power1, 'W') },
    { label: 'P₂', ...compact(result.power2, 'W') },
  );
  if (result.minVout !== undefined) metrics.push(
    { label: labels.minimum, value: result.minVout, unit: 'V' },
    { label: labels.maximum, value: result.maxVout, unit: 'V' },
  );
  return { metrics };
}

mountTool({
  calculate,
  examples: {
    first: { mode: 'basic', vin: '12', r1: '10', r1Unit: 'kohm', r2: '3.3', r2Unit: 'kohm', tolerance: '0' },
    second: { mode: 'loaded', vin: '10', r1: '10', r1Unit: 'kohm', r2: '10', r2Unit: 'kohm', load: '10', loadUnit: 'kohm', tolerance: '0' },
  },
  errors: {
    es: {
      positive: 'Introduce un valor mayor que cero.',
      nonzero: 'Para diseñar el divisor, la tensión de entrada debe ser distinta de cero.',
      target: 'Usa una tensión objetivo con el mismo signo que la entrada y de menor magnitud.',
      bounds: 'El máximo de resistencia total debe ser igual o mayor que el mínimo.',
      tolerance: 'Elige una de las tolerancias disponibles.',
    },
    en: {
      positive: 'Enter a value greater than zero.',
      nonzero: 'A divider design requires a nonzero input voltage.',
      target: 'Use a target with the same polarity and lower magnitude than the input voltage.',
      bounds: 'The maximum total resistance must be at least as large as the minimum.',
      tolerance: 'Choose one of the available tolerances.',
    },
  },
});
