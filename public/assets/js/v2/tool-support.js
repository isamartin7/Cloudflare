export const pageLocale = document.documentElement.lang === 'en' ? 'en' : 'es';

export const numberMessages = {
  es: {
    empty: 'Introduce un valor para calcular la conversión.',
    invalid: 'Introduce un número, por ejemplo 2,5 o 1e-3.',
    'non-finite': 'Introduce un número finito.',
    range: 'El número o el resultado está fuera del rango que admite la calculadora. Prueba otra unidad.',
  },
  en: {
    empty: 'Enter a value to calculate the conversion.',
    invalid: 'Enter a number such as 2.5 or 1e-3.',
    'non-finite': 'Enter a finite number.',
    range: 'The number or result is outside the calculator’s range. Try another unit.',
  },
}[pageLocale];

const clipboardMessages = {
  es: {
    copySuccess: 'Resultado copiado.',
    shareSuccess: 'Enlace copiado.',
    copyFallback: 'Copia el resultado del campo seleccionado.',
    shareFallback: 'Copia el enlace del campo seleccionado.',
    copyLabel: 'Resultado para copiar',
    shareLabel: 'Enlace para copiar',
  },
  en: {
    copySuccess: 'Result copied.',
    shareSuccess: 'Link copied.',
    copyFallback: 'Copy the result from the selected field.',
    shareFallback: 'Copy the link from the selected field.',
    copyLabel: 'Result to copy',
    shareLabel: 'Link to copy',
  },
}[pageLocale];

export function inputText(value) {
  const text = String(value);
  return pageLocale === 'es' ? text.replace('.', ',') : text;
}

export function linkWithState(destination, state) {
  const url = new URL(destination, window.location.href);
  url.search = '';
  url.hash = new URLSearchParams(state).toString();
  return url.href;
}

export function createClipboard({ status, fallback, input, label }) {
  let revision = 0;

  function reset() {
    revision += 1;
    status.textContent = '';
    fallback.hidden = true;
    input.value = '';
  }

  async function copy(content, kind) {
    reset();
    const pending = revision;
    let copied = false;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(content);
        copied = true;
      }
    } catch {
      // Keep a keyboard-accessible fallback when clipboard permission is unavailable.
    }
    if (pending !== revision) return;

    if (copied) {
      status.textContent = clipboardMessages[`${kind}Success`];
      return;
    }
    label.textContent = clipboardMessages[`${kind}Label`];
    input.value = content;
    fallback.hidden = false;
    input.focus();
    input.select();
    status.textContent = clipboardMessages[`${kind}Fallback`];
  }

  return { copy, reset };
}
