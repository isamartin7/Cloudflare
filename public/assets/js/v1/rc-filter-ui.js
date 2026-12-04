import { calculateRcFilter } from './rc-filter.js';
import { mountTool } from './tool-ui.js';

const labels = {
  es: {
    cutoff: 'Frecuencia de corte',
    resistance: 'Resistencia calculada',
    capacitance: 'Capacidad calculada',
    time: 'Constante de tiempo',
    gain: 'Ganancia de tensión',
    phase: 'Fase',
    undefinedPhase: 'Indefinida',
    dc: 'A 0 Hz la salida del paso alto es nula. Su fase tiende a +90° al acercarse a 0 Hz desde frecuencias positivas.',
  },
  en: {
    cutoff: 'Cutoff frequency',
    resistance: 'Required resistance',
    capacitance: 'Required capacitance',
    time: 'Time constant',
    gain: 'Voltage gain',
    phase: 'Phase',
    undefinedPhase: 'Undefined',
    dc: 'At DC the high-pass output is zero. Its phase approaches +90° as frequency approaches zero from above.',
  },
};

const frequencyUnits = [[1e9, 'GHz'], [1e6, 'MHz'], [1e3, 'kHz'], [1, 'Hz']];
const resistanceUnits = [[1e6, 'MΩ'], [1e3, 'kΩ'], [1, 'Ω']];
const capacitanceUnits = [[1, 'F'], [1e-3, 'mF'], [1e-6, 'µF'], [1e-9, 'nF'], [1e-12, 'pF']];
const timeUnits = [[1, 's'], [1e-3, 'ms'], [1e-6, 'µs'], [1e-9, 'ns'], [1e-12, 'ps']];

function scaledMetric(label, value, units) {
  const [factor, unit] = units.find(([scale]) => value >= scale) ?? units.at(-1);
  return { label, value: value / factor, unit };
}

mountTool({
  calculate(values, mode, locale) {
    const text = labels[locale];
    const { cutoffHz, resistanceOhms, capacitanceFarads, timeConstantSeconds, gainDb, phaseDegrees } =
      calculateRcFilter({ ...values, solve: mode });
    let calculated;
    if (mode === 'resistance') {
      calculated = scaledMetric(text.resistance, resistanceOhms, resistanceUnits);
    } else if (mode === 'capacitance') {
      calculated = scaledMetric(text.capacitance, capacitanceFarads, capacitanceUnits);
    } else {
      calculated = scaledMetric(text.cutoff, cutoffHz, frequencyUnits);
    }
    const metrics = [calculated, scaledMetric(text.time, timeConstantSeconds, timeUnits)];
    if (gainDb !== null) {
      metrics.push({ label: text.gain, value: gainDb, unit: 'dB' });
      metrics.push(phaseDegrees === null
        ? { label: text.phase, value: text.undefinedPhase }
        : { label: text.phase, value: phaseDegrees, unit: '°' });
    }
    return { metrics, note: gainDb === -Infinity ? text.dc : undefined };
  },
  examples: {
    first: {
      mode: 'cutoff', topology: 'low-pass', resistance: 10, resistanceUnit: 'kohm',
      capacitance: 100, capacitanceUnit: 'nF', frequency: 159.15494309189535, frequencyUnit: 'Hz',
    },
    second: {
      mode: 'capacitance', topology: 'high-pass', resistance: 1, resistanceUnit: 'kohm',
      cutoff: 1, cutoffUnit: 'kHz', frequency: 100, frequencyUnit: 'Hz',
    },
  },
  errors: {
    es: { 'negative-frequency': 'Introduce una frecuencia mayor o igual que cero.' },
    en: { 'negative-frequency': 'Enter a frequency of zero or greater.' },
  },
});
