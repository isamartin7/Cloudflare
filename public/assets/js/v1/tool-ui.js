import { formatNumber, parseNumber } from '../v2/numbers.js';
import { createClipboard, inputText, linkWithState, numberMessages, pageLocale } from '../v2/tool-support.js';

const locale = pageLocale;
const messages = {
  es: {
    invalid: 'Introduce un número, por ejemplo 2,5 o 1e-3.',
    empty: 'Introduce un valor.',
    positive: 'Introduce un valor mayor que cero.',
    'non-positive': 'Introduce un valor mayor que cero.',
    'non-negative': 'Introduce un valor mayor o igual que cero.',
    negative: 'Introduce un valor mayor o igual que cero.',
    unit: 'Selecciona una unidad válida.',
    invalidConfiguration: 'Revisa los valores y las unidades.',
    results: 'Resultados',
    design: 'Combinaciones',
  },
  en: {
    empty: 'Enter a value.',
    positive: 'Enter a value greater than zero.',
    'non-positive': 'Enter a value greater than zero.',
    'non-negative': 'Enter a value greater than or equal to zero.',
    negative: 'Enter a value greater than or equal to zero.',
    unit: 'Select a valid unit.',
    invalidConfiguration: 'Check the values and units.',
    results: 'Results',
    design: 'Combinations',
  },
}[locale];

function element(name, value, className) {
  const node = document.createElement(name);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function display(value, digits, unit = '') {
  let text = value ?? '—';
  if (typeof value === 'number') {
    if (Number.isFinite(value)) text = formatNumber(value, digits, locale);
    else text = value === -Infinity ? '−∞' : value === Infinity ? '∞' : '—';
  }
  return value == null || !unit ? String(text) : `${text} ${unit}`;
}

function tableCell(value, digits) {
  if (value && typeof value === 'object') return display(value.value, digits, value.unit);
  return display(value, digits);
}

function resultsView(result, digits) {
  const content = document.createDocumentFragment();
  const copy = [];
  if (result.metrics?.length) {
    const list = element('dl', undefined, 'result-metrics');
    for (const { label, value, unit } of result.metrics) {
      const row = element('div');
      const text = display(value, digits, unit);
      row.append(element('dt', label), element('dd', text));
      list.append(row);
      copy.push(`${label}: ${text}`);
    }
    content.append(list);
  }
  const announcement = [...copy];
  if (result.table?.rows.length) {
    const { caption = messages.design, headers, rows, rowHeaders } = result.table;
    const wrapper = element('div', undefined, 'results-table');
    wrapper.tabIndex = 0;
    wrapper.setAttribute('role', 'region');
    wrapper.setAttribute('aria-label', caption);
    const table = element('table');
    table.createCaption().textContent = caption;
    const heading = table.createTHead().insertRow();
    for (const label of headers) {
      const cell = element('th', label);
      cell.scope = 'col';
      heading.append(cell);
    }
    const body = table.createTBody();
    copy.push(caption, headers.join('\t'));
    for (const row of rows) {
      const cells = row.map((value) => tableCell(value, digits));
      const tableRow = body.insertRow();
      if (rowHeaders) {
        const title = element('th', cells[0]);
        title.scope = 'row';
        tableRow.append(title);
      }
      for (const text of rowHeaders ? cells.slice(1) : cells) tableRow.insertCell().textContent = text;
      copy.push(cells.join('\t'));
    }
    wrapper.append(table);
    content.append(wrapper);
    announcement.push(`${caption}: ${rows.length}`);
  }
  if (result.note) {
    content.append(element('p', result.note, 'result-note'));
    copy.push(result.note);
    announcement.push(result.note);
  }
  return { content, copy: copy.join('\n'), announcement: announcement.join('. ') };
}

export function mountTool({ calculate, examples, errors }) {
  const panel = document.querySelector('[data-engineering-tool]');
  const fields = new Map([...panel.querySelectorAll('[data-field]')]
    .map((field) => [field.dataset.field, field]));
  const groups = [...panel.querySelectorAll('[data-for]')];
  const modeSelect = panel.querySelector('[data-mode]');
  const precision = panel.querySelector('[data-precision]');
  const resultNode = panel.querySelector('[data-result]');
  const errorNode = panel.querySelector('[data-error]');
  const live = panel.querySelector('[data-announcement]');
  const copyButton = panel.querySelector('[data-copy]');
  const shareButton = panel.querySelector('[data-share]');
  const feedback = panel.querySelector('[data-feedback]');
  const fallback = panel.querySelector('[data-fallback]');
  const fallbackInput = panel.querySelector('[data-copy-text]');
  const label = fallback.querySelector('label');
  const clipboard = createClipboard({ status: feedback, fallback, input: fallbackInput, label });
  const languageLink = document.querySelector('#language-link');
  const languageDestination = languageLink.getAttribute('href');
  let shareState;
  let copyText;

  errorNode.id ||= 'tool-input-error';
  function applies(group, mode) {
    return !group || group.dataset.for.split(/\s+/).includes(mode);
  }

  function activeFields(mode) {
    return [...fields].filter(([, field]) => applies(field.closest('[data-for]'), mode));
  }

  function digitsValue(raw) {
    return /^(?:[3-9]|10)$/.test(raw) ? Number(raw) : 6;
  }

  function validateShareValue(field, raw) {
    if (field instanceof HTMLSelectElement) {
      return Array.from(field.options).some((option) => option.value === raw) ? raw : undefined;
    }
    if (raw.trim() === '') return '';
    return String(parseNumber(raw));
  }

  function showError(error) {
    let message = '';
    if (error) {
      const text = errors?.[locale]?.[error.code] ?? messages[error.code]
        ?? numberMessages[error.code] ?? messages.invalidConfiguration;
      const field = fields.get(error.field);
      const fieldLabel = field?.labels?.[0]?.textContent.trim();
      message = fieldLabel ? `${fieldLabel}. ${text}` : text;
    }
    for (const [key, field] of fields) {
      const hasError = error?.field === key;
      if (hasError) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
      const description = new Set((field.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean));
      description.delete(errorNode.id);
      if (hasError) description.add(errorNode.id);
      if (description.size) field.setAttribute('aria-describedby', [...description].join(' '));
      else field.removeAttribute('aria-describedby');
    }
    errorNode.textContent = message;
    errorNode.hidden = !message;
    return message;
  }

  function refresh() {
    clipboard.reset();
    shareState = undefined;
    copyText = undefined;
    const mode = modeSelect?.value ?? 'default';
    const digits = digitsValue(precision?.value);
    for (const group of groups) group.hidden = !applies(group, mode);
    const active = activeFields(mode);
    const values = Object.fromEntries(active.map(([key, field]) => [key, field.value]));
    try {
      const view = resultsView(calculate(values, mode, locale), digits);
      const normalized = active.map(([key, field]) => [key, validateShareValue(field, values[key])]);
      shareState = { mode, digits, ...Object.fromEntries(normalized) };
      copyText = view.copy;
      resultNode.replaceChildren(view.content);
      showError();
      live.textContent = view.announcement ? `${messages.results}. ${view.announcement}` : '';
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      resultNode.replaceChildren();
      live.textContent = showError(error);
    }
    copyButton.disabled = !copyText;
    shareButton.disabled = !shareState;
    languageLink.href = shareState ? linkWithState(languageDestination, shareState) : languageDestination;
  }

  function restoreState() {
    const params = new URLSearchParams(location.hash.slice(1));
    const mode = params.get('mode');
    const digits = params.get('digits');
    if (!/^(?:[3-9]|10)$/.test(digits)) return;
    if (modeSelect ? !Array.from(modeSelect.options).some(({ value }) => value === mode) : mode !== 'default') return;
    const active = activeFields(mode);
    if (params.size !== active.length + 2 || active.some(([key]) => !params.has(key))) return;
    try {
      const values = Object.fromEntries(active.map(([key, field]) => [key, validateShareValue(field, params.get(key))]));
      if (Object.values(values).includes(undefined)) return;
      calculate(values, mode, locale);
      if (modeSelect) modeSelect.value = mode;
      if (precision) precision.value = digits;
      for (const [key, field] of active) {
        field.value = field instanceof HTMLSelectElement ? values[key] : inputText(values[key]);
      }
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }

  panel.addEventListener('input', (event) => {
    if (event.target.matches('input[data-field]')) refresh();
  });
  panel.addEventListener('change', (event) => {
    if (event.target.matches('select[data-field], [data-mode], [data-precision]')) refresh();
  });
  panel.addEventListener('click', (event) => {
    const button = event.target.closest('[data-example]');
    const example = button && examples?.[button.dataset.example];
    if (!example) return;
    if (modeSelect && example.mode) modeSelect.value = example.mode;
    for (const [key, field] of fields) {
      if (Object.hasOwn(example, key)) {
        field.value = field instanceof HTMLSelectElement ? example[key] : inputText(example[key]);
      }
    }
    refresh();
  });
  copyButton.addEventListener('click', () => {
    if (copyText) clipboard.copy(copyText, 'copy');
  });
  shareButton.addEventListener('click', () => {
    if (shareState) clipboard.copy(linkWithState(location.href, shareState), 'share');
  });
  window.addEventListener('hashchange', () => {
    restoreState();
    refresh();
  });
  restoreState();
  refresh();
}
