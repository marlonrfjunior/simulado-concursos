'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createFakeElement } = require('../../helpers/fake-dom');

test('form field utility renders required select labels and preserves selected option', async () => {
  const { createFormField } = await import('../../../src/frontend/shared/utils/dom-utils.mjs');
  const field = createFormField(createFakeElement, 'Dificuldade', 'difficulty', {
    tag: 'select',
    required: true,
    selectPlaceholder: 'Selecione…',
    options: [['easy', 'Fácil'], ['hard', 'Difícil']],
    value: 'hard'
  });

  assert.equal(field.children[0].textContent, 'Dificuldade');
  assert.deepEqual(field.children[1].children.map((option) => option.props.value), ['', 'easy', 'hard']);
  assert.equal(field.children[1].children[2].props.selected, true);
});
