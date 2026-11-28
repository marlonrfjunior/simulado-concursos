import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from '../../../src/frontend/shared/utils/dom-utils.mjs';

test('security: treats attacker-controlled markup as text, never as HTML', () => {
  const createdNodes = [];
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement(tag) {
        const node = {
          tagName: tag,
          children: [],
          attributes: {},
          setAttribute(name, value) { this.attributes[name] = value; },
          addEventListener() {},
          append(child) { this.children.push(child); }
        };
        Object.defineProperty(node, 'innerHTML', {
          set() { throw new Error('Untrusted content must not be assigned to innerHTML.'); }
        });
        createdNodes.push(node);
        return node;
      },
      createTextNode(text) { return { nodeType: 3, textContent: text }; }
    }
  });
  const payload = '<img src=x onerror="globalThis.pwned=true"><script>alert(1)</script>';

  try {
    const byProperty = createElement('p', { text: payload });
    const byChild = createElement('div', {}, payload);
    assert.equal(byProperty.textContent, payload);
    assert.equal(byChild.children[0].textContent, payload);
    assert.deepEqual(createdNodes.map((node) => node.tagName), ['p', 'div']);
    assert.equal(Object.hasOwn(globalThis, 'pwned'), false);
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else delete globalThis.document;
  }
});
