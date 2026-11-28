import assert from 'node:assert/strict';
import test from 'node:test';
import {
  copyText,
  createPromptDestinationControl
} from '../../../src/frontend/shared/utils/dom-utils.mjs';
import { createFakeElement } from '../../helpers/fake-dom.js';

test('remembers an allowlisted AI destination and keeps prompt text out of external links', () => {
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map([['simulado-ai-destination', 'claude']]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) || null,
      setItem: (key, value) => values.set(key, value)
    }
  });

  try {
    const control = createPromptDestinationControl(createFakeElement);
    const link = control.createOpenLink();
    assert.equal(control.select.value, 'claude');
    assert.equal(link.props.href, 'https://claude.ai/new');
    assert.equal(link.props.target, '_blank');
    assert.equal(link.props.rel, 'noopener noreferrer');

    control.select.value = 'gemini';
    control.select.listeners.change();
    assert.equal(values.get('simulado-ai-destination'), 'gemini');
    assert.equal(link.props.href, 'https://gemini.google.com/app');

    control.select.value = 'copy-only';
    control.select.listeners.change();
    assert.equal(link.hidden, true);
    assert.equal(link.props.href, '#');
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  }
});

test('reports when the preferred AI destination cannot be saved', () => {
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const failure = new Error('Storage unavailable');
  let reported;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => null,
      setItem() { throw failure; }
    }
  });

  try {
    const control = createPromptDestinationControl(createFakeElement, {
      onStorageError: (error) => { reported = error; }
    });
    const link = control.createOpenLink();
    control.select.value = 'chatgpt';
    control.select.listeners.change();

    assert.equal(reported, failure);
    assert.equal(link.props.href, 'https://chatgpt.com/');
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
  }
});

test('copies through an invisible temporary buffer when clipboard access is unavailable', async () => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  let appended;
  let removed = false;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async () => { throw new Error('Permission denied'); } } }
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({
        style: {},
        setAttribute() {},
        select() {},
        remove() { removed = true; }
      }),
      body: { append(buffer) { appended = buffer; } },
      execCommand: (command) => command === 'copy'
    }
  });

  try {
    await copyText('prompt privado');
    assert.equal(appended.value, 'prompt privado');
    assert.equal(appended.style.opacity, '0');
    assert.equal(appended.style.pointerEvents, 'none');
    assert.equal(removed, true);
  } finally {
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else delete globalThis.navigator;
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else delete globalThis.document;
  }
});
