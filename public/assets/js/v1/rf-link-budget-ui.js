import { calculateLinkBudget } from './rf-link-budget.js';
import { mountTool } from './tool-ui.js';

const labels = {
  es: {
    eirp: 'PIRE (EIRP)',
    fspl: 'Pérdida en espacio libre (FSPL)',
    receivedPower: 'Potencia recibida',
    margin: 'Margen del enlace',
    maxDistanceKm: 'Distancia máxima teórica',
    noTarget: 'Introduce un margen objetivo para obtener la distancia máxima.',
  },
  en: {
    eirp: 'EIRP',
    fspl: 'Free-space path loss (FSPL)',
    receivedPower: 'Received power',
    margin: 'Link margin',
    maxDistanceKm: 'Theoretical maximum distance',
    noTarget: 'Set a target margin to calculate the maximum distance.',
  },
};

mountTool({
  calculate(values, _mode, locale) {
    const result = calculateLinkBudget(values);
    const copy = labels[locale];
    const metrics = [
      { label: copy.eirp, value: result.eirp, unit: 'dBm' },
      { label: copy.fspl, value: result.fspl, unit: 'dB' },
      { label: copy.receivedPower, value: result.receivedPower, unit: 'dBm' },
      { label: copy.margin, value: result.margin, unit: 'dB' },
    ];
    if (result.maxDistanceKm === null) return { metrics, note: copy.noTarget };
    metrics.push({ label: copy.maxDistanceKm, value: result.maxDistanceKm, unit: 'km' });
    return { metrics };
  },
  examples: {
    first: {
      txPower: 20, txPowerUnit: 'dBm', txGain: 5, txLoss: 1,
      frequency: 2.4, frequencyUnit: 'GHz', distance: 1, distanceUnit: 'km',
      rxGain: 5, rxLoss: 1, sensitivity: -90, targetMargin: 10,
    },
    second: {
      txPower: 1, txPowerUnit: 'W', txGain: 0, txLoss: 0,
      frequency: 1000, frequencyUnit: 'MHz', distance: 1000, distanceUnit: 'm',
      rxGain: 0, rxLoss: 0, sensitivity: -80, targetMargin: 10,
    },
  },
  errors: {
    es: { 'non-negative': 'Introduce cero o un valor positivo.' },
    en: { 'non-negative': 'Enter zero or a positive number.' },
  },
});
