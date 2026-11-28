'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createFakeElement } = require('../../helpers/fake-dom');

test('navigation controller renders requested tab and tracks active state', async () => {
  const { createNavigationController } = await import('../../../src/frontend/controllers/navigation-controller.mjs');
  const tablist = createFakeElement('div');
  const panels = {
    simulados: createFakeElement('section'),
    resumo: createFakeElement('section'),
    historico: createFakeElement('section')
  };
  const rendered = [];
  const previousWindow = global.window;
  global.window = { scrollTo() {} };
  try {
    const navigation = createNavigationController({
      createElement: createFakeElement,
      tablist,
      panels,
      questions: [{ id: 'q1' }, { id: 'q2' }],
      examNumbers: [1],
      examStats: () => ({ ok: 1, bad: 0 }),
      examPanels: {},
      renderSimulados: () => rendered.push('simulados'),
      renderSummary: () => rendered.push('resumo'),
      renderHistory: () => rendered.push('historico'),
      openExam() {}
    });

    navigation.buildTabs();
    assert.equal(tablist.children.length, 3);
    navigation.select('resumo');
    assert.equal(navigation.getActiveKey(), 'resumo');
    assert.equal(panels.resumo.hidden, false);
    assert.equal(panels.simulados.hidden, true);
    navigation.select('historico');
    assert.equal(panels.historico.hidden, false);
    assert.deepEqual(rendered, ['resumo', 'historico']);
  } finally {
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
  }
});
