'use strict';

export function createElement(tag, props = {}, ...children) {
  const node = document.createElement(tag);

  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }

  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(child));
  }
  return node;
}

export function createSectionBox(createElement, title, ...children) {
  return createElement(
    'details',
    { class: 'summary-block summary-disclosure config-section-box' },
    createElement('summary', { class: 'section-title', text: title }),
    createElement('div', { class: 'config-disclosure-content' }, ...children)
  );
}

export function createPromptDelayNotice(createElement) {
  const closeButton = createElement('button', {
    type: 'button',
    class: 'btn btn-primary',
    text: 'Entendi, vou aguardar'
  });
  const dialog = createElement('dialog', {
    class: 'prompt-delay-dialog',
    'aria-labelledby': 'prompt-delay-heading'
  },
  createElement('h2', {
    id: 'prompt-delay-heading',
    text: 'A resposta da IA pode demorar'
  }),
  createElement('p', {
    text: 'Este prompt reúne muitas informações e instruções. Depois de enviá-lo à IA, aguarde a resposta completa e o arquivo JSON antes de tentar novamente.'
  }),
  closeButton);
  closeButton.addEventListener('click', () => dialog.close());
  let shown = false;
  return {
    dialog,
    showOnce() {
      if (shown) return;
      shown = true;
      dialog.showModal();
    }
  };
}

const PROMPT_DESTINATION_STORAGE_KEY = 'simulado-ai-destination';
const PROMPT_DESTINATIONS = [
  { id: 'chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com/' },
  { id: 'gemini', label: 'Gemini', url: 'https://gemini.google.com/app' },
  { id: 'claude', label: 'Claude', url: 'https://claude.ai/new' },
  { id: 'copilot', label: 'Microsoft Copilot', url: 'https://copilot.com/' },
  { id: 'copy-only', label: 'Somente copiar', url: null }
];

export function createPromptDestinationControl(createElement, { onStorageError = () => {} } = {}) {
  const isDestinationId = (id) => PROMPT_DESTINATIONS.some((destination) => destination.id === id);
  let selectedId = 'copy-only';

  function getStorage() {
    try {
      const storage = globalThis.localStorage;
      if (!storage && typeof window !== 'undefined') {
        onStorageError(new Error('O armazenamento local não está disponível.'));
      }
      return storage;
    } catch (error) {
      onStorageError(error);
      return null;
    }
  }

  const storage = getStorage();
  let savedId = null;
  try {
    savedId = storage?.getItem(PROMPT_DESTINATION_STORAGE_KEY);
  } catch (error) {
    onStorageError(error);
  }
  if (isDestinationId(savedId)) selectedId = savedId;

  const select = createElement('select', {
    class: 'form-control',
    'aria-label': 'IA preferida para abrir os prompts'
  }, PROMPT_DESTINATIONS.map(({ id, label }) =>
    createElement('option', { value: id, text: label })));
  select.value = selectedId;
  const openLinks = new Set();
  const destinationField = createElement('label', { class: 'form-field prompt-destination-control' },
    createElement('span', { text: 'Escolha onde abrir a IA' }),
    select);

  function updateOpenLinks() {
    const destination = PROMPT_DESTINATIONS.find(({ id }) => id === selectedId);
    openLinks.forEach(({ link, enabled }) => {
      link.hidden = !destination.url || !enabled;
      link.setAttribute('href', destination.url || '#');
      link.textContent = `Abrir ${destination.label}`;
    });
  }

  select.addEventListener('change', () => {
    selectedId = select.value;
    try {
      storage?.setItem(PROMPT_DESTINATION_STORAGE_KEY, selectedId);
    } catch (error) {
      onStorageError(error);
    }
    updateOpenLinks();
  });

  function createOpenLink({ enabled = true } = {}) {
    const link = createElement('a', {
      class: 'btn',
      target: '_blank',
      rel: 'noopener noreferrer',
      href: '#',
      text: 'Abrir IA'
    });
    openLinks.add({ link, enabled });
    updateOpenLinks();
    return link;
  }

  return { element: destinationField, select, createOpenLink };
}

export function createConfirmationDialog(createElement, {
  id,
  title,
  description,
  confirmText,
  content = [],
  onConfirm
}) {
  const status = createElement('p', {
    class: 'confirmation-dialog-status',
    role: 'status',
    'aria-live': 'polite'
  });
  const cancelButton = createElement('button', {
    type: 'button',
    class: 'btn',
    text: 'Cancelar',
    autofocus: true
  });
  const confirmButton = createElement('button', {
    type: 'button',
    class: 'btn btn-danger',
    text: confirmText
  });
  const dialog = createElement('dialog', {
    id,
    class: 'confirmation-dialog',
    'aria-labelledby': `${id}-title`,
    'aria-describedby': `${id}-description`
  },
  createElement('h2', { id: `${id}-title`, text: title }),
  createElement('p', { id: `${id}-description`, text: description }),
  ...content,
  createElement('div', { class: 'btn-row confirmation-dialog-actions' }, cancelButton, confirmButton),
  status);
  let busy = false;

  cancelButton.addEventListener('click', () => dialog.close('cancel'));
  dialog.addEventListener('cancel', (event) => {
    if (busy) event.preventDefault();
  });
  confirmButton.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    cancelButton.disabled = true;
    confirmButton.disabled = true;
    status.textContent = 'Processando…';
    try {
      await onConfirm();
      dialog.close('confirm');
    } catch (error) {
      status.textContent = `Não foi possível concluir: ${error.message || error}`;
    } finally {
      busy = false;
      cancelButton.disabled = false;
      confirmButton.disabled = false;
    }
  });

  return {
    dialog,
    open() {
      status.textContent = '';
      dialog.showModal();
    }
  };
}

export async function copyText(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Fall back to the legacy copy command when clipboard permissions are unavailable.
    }
  }

  const buffer = document.createElement('textarea');
  buffer.value = text;
  buffer.setAttribute('readonly', '');
  buffer.style.position = 'fixed';
  buffer.style.opacity = '0';
  buffer.style.pointerEvents = 'none';
  document.body.append(buffer);
  buffer.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } finally {
    buffer.remove();
  }
  if (!copied) throw new Error('O navegador não permitiu copiar o texto.');
}

export function createFormField(createElement, label, key, options = {}) {
  const {
    tag = 'input',
    type = 'text',
    required = false,
    placeholder = '',
    min,
    max,
    step,
    options: selectOptions,
    value,
    readonly = false,
    selectPlaceholder
  } = options;
  const control = tag === 'select'
    ? createElement('select', {
      class: 'form-control',
      required: required || null,
      'data-field': key
    },
    selectPlaceholder && createElement('option', { value: '', text: selectPlaceholder }),
    selectOptions.map(([optionValue, optionLabel]) =>
      createElement('option', {
        value: optionValue,
        text: optionLabel,
        selected: optionValue === value
      })))
    : createElement(tag, {
      class: 'form-control',
      type: tag === 'input' ? type : null,
      required: required || null,
      placeholder,
      min,
      max,
      step,
      value,
      readonly: readonly || null,
      rows: tag === 'textarea' ? '3' : null,
      'data-field': key
    });

  return createElement('label', { class: 'form-field' },
    createElement('span', { text: required ? label : `${label} (opcional)` }),
    control);
}

export function formatNumber(value, digits = 1) {
  return value.toLocaleString('pt-BR', {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0
  });
}

export function formatTime(date) {
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function announceLive(region, message) {
  region.textContent = '';
  setTimeout(() => { region.textContent = message; }, 30);
}

export function downloadText(filename, text, mimeType = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = createElement('a', { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
