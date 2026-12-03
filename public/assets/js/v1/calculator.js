import { convertPower, convertRatio, formatNumber, parseNumber } from './power.js';

const locale = document.documentElement.lang === 'en' ? 'en' : 'es';
const messages = {
  es: {
    ratio: 'Relación de potencia (×)',
    sourceHint: 'Admite punto o coma decimal y notación científica (1e-3).',
    empty: 'Introduce un valor para calcular la conversión.',
    invalid: 'Introduce un número, por ejemplo 2,5 o 1e-3.',
    'non-finite': 'Introduce un número finito.',
    'non-positive': 'Usa un valor no negativo en escala lineal y un valor mayor que cero para calcular su nivel logarítmico.',
    range: 'El número o el resultado está fuera del rango que admite la calculadora. Prueba otra unidad.',
    unit: 'Selecciona unidades válidas para este tipo de conversión.',
    precision: 'Selecciona entre 3 y 10 cifras significativas.',
    copySuccess: 'Resultado copiado.',
    shareSuccess: 'Enlace copiado.',
    copyFallback: 'Copia el resultado del campo seleccionado.',
    shareFallback: 'Copia el enlace del campo seleccionado.',
    copyLabel: 'Resultado para copiar',
    shareLabel: 'Enlace para copiar',
  },
  en: {
    ratio: 'Power ratio (×)',
    sourceHint: 'Accepts a decimal point or comma and scientific notation (1e-3).',
    empty: 'Enter a value to calculate the conversion.',
    invalid: 'Enter a number such as 2.5 or 1e-3.',
    'non-finite': 'Enter a finite number.',
    'non-positive': 'Use a nonnegative value on a linear scale and a value greater than zero to calculate its logarithmic level.',
    range: 'The number or result is outside the calculator’s range. Try another unit.',
    unit: 'Select valid units for this conversion type.',
    precision: 'Select between 3 and 10 significant digits.',
    copySuccess: 'Result copied.',
    shareSuccess: 'Link copied.',
    copyFallback: 'Copy the result from the selected field.',
    shareFallback: 'Copy the link from the selected field.',
    copyLabel: 'Result to copy',
    shareLabel: 'Link to copy',
  },
}[locale];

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

let mode;
let result;
let copyRevision = 0;
const drafts = {
  power: { ...examples.transmitter, value: '30' },
  ratio: { ...examples.attenuation, value: inputText(0.25) },
};

function inputText(value) {
  const text = String(value);
  return locale === 'es' ? text.replace('.', ',') : text;
}

function unitText(unit) {
  if (unit === 'ratio') return '×';
  return unit === 'uW' ? 'µW' : unit;
}

function fillUnits(select, units) {
  select.replaceChildren(...units.map((unit) => new Option(
    unit === 'ratio' ? messages.ratio : unitText(unit), unit,
  )));
}

function resetCopyFeedback() {
  copyRevision += 1;
  status.textContent = '';
  fallback.hidden = true;
  fallbackInput.value = '';
}

function updateResult() {
  resetCopyFeedback();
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
    languageLink.href = result ? shareURL(languageDestination) : languageDestination;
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

function shareURL(destination) {
  const url = new URL(destination, window.location.href);
  url.search = '';
  url.hash = new URLSearchParams(result.state).toString();
  return url.href;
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

async function copyText(content, kind) {
  resetCopyFeedback();
  const revision = copyRevision;
  let copied = false;
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(content);
      copied = true;
    }
  } catch {
    // Keep a keyboard-accessible fallback when clipboard permission is unavailable.
  }
  if (revision !== copyRevision) return;

  if (copied) {
    status.textContent = messages[`${kind}Success`];
    return;
  }
  fallbackLabel.textContent = messages[`${kind}Label`];
  fallbackInput.value = content;
  fallback.hidden = false;
  fallbackInput.focus();
  fallbackInput.select();
  status.textContent = messages[`${kind}Fallback`];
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
  if (result) copyText(`${result.value} ${result.unit}`, 'copy');
});
shareButton.addEventListener('click', () => {
  if (result) copyText(shareURL(window.location.href), 'share');
});
window.addEventListener('hashchange', restoreSharedState);
