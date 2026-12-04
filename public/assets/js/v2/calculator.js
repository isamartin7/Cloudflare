import { convertPower, convertRatio } from './power.js';
import { formatNumber, parseNumber } from './numbers.js';
import { createClipboard, inputText, linkWithState, numberMessages, pageLocale as locale } from './tool-support.js';
const messages = {
  es: {
    ratio: 'Relación de potencia (×)',
    sourceHint: 'Admite punto o coma decimal y notación científica (1e-3).',
    'non-positive': 'Usa un valor no negativo en escala lineal y un valor mayor que cero para calcular su nivel logarítmico.',
    unit: 'Selecciona unidades válidas para este tipo de conversión.',
    precision: 'Selecciona entre 3 y 10 cifras significativas.',
  },
  en: {
    ratio: 'Power ratio (×)',
    sourceHint: 'Accepts a decimal point or comma and scientific notation (1e-3).',
    'non-positive': 'Use a nonnegative value on a linear scale and a value greater than zero to calculate its logarithmic level.',
    unit: 'Select valid units for this conversion type.',
    precision: 'Select between 3 and 10 significant digits.',
  },
}[locale];
Object.assign(messages, numberMessages);

const modes = {
  power: {
    units: ['dBm', 'dBW', 'W', 'mW', 'uW', 'nW', 'kW'],
    convert: convertPower,
  },
  ratio: {
    units: ['ratio', 'dB'],
    convert: convertRatio,
  },
};
const examples = {
  transmitter: { mode: 'power', value: 30, from: 'dBm', to: 'W' },
  attenuation: { mode: 'ratio', value: 0.25, from: 'ratio', to: 'dB' },
  reference: { mode: 'power', value: 1, from: 'W', to: 'dBW' },
};
const fragmentKeys = ['mode', 'value', 'from', 'to', 'digits'];

const calculator = document.querySelector('#calculator');
const sourceValue = calculator.querySelector('#source-value');
const sourceUnit = calculator.querySelector('#source-unit');
const targetUnit = calculator.querySelector('#target-unit');
const precision = calculator.querySelector('#precision');
const inputHint = calculator.querySelector('#input-hint');
const inputError = calculator.querySelector('#input-error');
const errorAnnouncer = calculator.querySelector('#error-announcer');
const output = calculator.querySelector('#conversion-result');
const resultValue = output.querySelector('#result-value');
const resultUnit = output.querySelector('#result-unit');
const resultDetail = calculator.querySelector('#result-detail');
const status = calculator.querySelector('#tool-status');
const copyButton = calculator.querySelector('#copy-result');
const shareButton = calculator.querySelector('#share-link');
const fallback = calculator.querySelector('#share-fallback');
const fallbackInput = fallback.querySelector('#share-url');
const fallbackLabel = fallback.querySelector('label[for="share-url"]');
const languageLink = document.querySelector('#language-link');
const languageDestination = languageLink?.getAttribute('href');
const modeButtons = [...calculator.querySelectorAll('[data-mode]')];
const clipboard = createClipboard({ status, fallback, input: fallbackInput, label: fallbackLabel });

let mode;
let result;
const drafts = {
  power: { ...examples.transmitter, value: '30' },
  ratio: { ...examples.attenuation, value: inputText(0.25) },
};

function unitText(unit) {
  if (unit === 'ratio') return '×';
  return unit === 'uW' ? 'µW' : unit;
}

function fillUnits(select, units) {
  select.replaceChildren(...units.map((unit) => new Option(
    unit === 'ratio' ? messages.ratio : unitText(unit), unit,
  )));
}

function updateResult() {
  clipboard.reset();
  const state = {
    mode,
    value: sourceValue.value,
    from: sourceUnit.value,
    to: targetUnit.value,
    digits: Number(precision.value),
  };
  drafts[mode] = state;
  let errorMessage = '';
  try {
    const value = parseNumber(state.value);
    const converted = modes[mode].convert(value, state.from, state.to);
    result = {
      state: { ...state, value },
      value: formatNumber(converted, state.digits, locale),
      unit: unitText(state.to),
    };
  } catch (error) {
    if (!(error instanceof RangeError) || !Object.hasOwn(messages, error.code)) throw error;
    result = undefined;
    errorMessage = messages[error.code];
  }

  inputError.textContent = errorMessage;
  inputError.hidden = !errorMessage;
  if (errorAnnouncer && errorAnnouncer.textContent !== errorMessage) {
    errorAnnouncer.textContent = errorMessage;
  }
  sourceValue.setAttribute('aria-invalid', String(Boolean(errorMessage)));
  resultValue.textContent = result?.value ?? '—';
  resultUnit.textContent = result?.unit ?? '';
  if (resultDetail) {
    resultDetail.textContent = result
      ? `${state.value.trim()} ${unitText(state.from)} → ${result.unit}`
      : '';
  }
  copyButton.disabled = !result;
  shareButton.disabled = !result;

  if (languageDestination) {
    languageLink.href = result ? linkWithState(languageDestination, result.state) : languageDestination;
  }
}

function showDraft(draft) {
  if (mode !== draft.mode) {
    mode = draft.mode;
    const { units } = modes[mode];
    fillUnits(sourceUnit, units);
    fillUnits(targetUnit, units);
    for (const button of modeButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    }
  }
  sourceValue.value = draft.value;
  sourceUnit.value = draft.from;
  targetUnit.value = draft.to;
  updateResult();
}

function readFragment() {
  const entries = [...new URLSearchParams(window.location.hash.slice(1))];
  if (entries.length !== fragmentKeys.length) return undefined;

  const state = Object.fromEntries(entries);
  if (!fragmentKeys.every((key) => Object.hasOwn(state, key))) return undefined;
  if (!Object.hasOwn(modes, state.mode)) return undefined;

  const { units, convert } = modes[state.mode];
  if (!units.includes(state.from) || !units.includes(state.to)) return undefined;
  if (!/^(?:[3-9]|10)$/.test(state.digits)) return undefined;

  try {
    const value = parseNumber(state.value);
    convert(value, state.from, state.to);
    return { ...state, value: inputText(value) };
  } catch (error) {
    if (!(error instanceof RangeError) || !Object.hasOwn(messages, error.code)) throw error;
    return undefined;
  }
}

function restoreSharedState() {
  const shared = readFragment();
  if (!shared) return false;
  precision.value = shared.digits;
  showDraft(shared);
  return true;
}

inputHint.textContent = messages.sourceHint;
output.setAttribute('aria-atomic', 'true');
if (!restoreSharedState()) showDraft(drafts.power);

sourceValue.addEventListener('input', updateResult);
for (const select of [sourceUnit, targetUnit, precision]) {
  select.addEventListener('change', updateResult);
}
for (const button of modeButtons) {
  const nextMode = button.dataset.mode;
  button.addEventListener('click', () => {
    if (mode !== nextMode) showDraft(drafts[nextMode]);
  });
}
for (const button of calculator.querySelectorAll('[data-example]')) {
  const example = examples[button.dataset.example];
  button.addEventListener('click', () => showDraft({ ...example, value: inputText(example.value) }));
}
copyButton.addEventListener('click', () => {
  if (result) clipboard.copy(`${result.value} ${result.unit}`, 'copy');
});
shareButton.addEventListener('click', () => {
  if (result) clipboard.copy(linkWithState(window.location.href, result.state), 'share');
});
window.addEventListener('hashchange', restoreSharedState);
