'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

function element(tag, props, ...children) {
  return {
    tag,
    props,
    children: children.flat().filter((child) => child != null && child !== false),
    replaceChildren(...nextChildren) { this.children = nextChildren; }
  };
}

test('notices view shows new-question count and exposes dismissal action', async () => {
  const { createNoticesView } = await import('../../../src/frontend/views/notices-view.mjs');
  let dismissed = false;
  const view = createNoticesView({
    createElement: element,
    examNumbers: [1],
    byExam: { 1: [{ id: 'q-1' }] },
    issues: [],
    getNewIds: () => new Set(['q-1']),
    getSaveInfo: () => ({ error: null }),
    onDismissNew: () => { dismissed = true; },
    onViewDiagnostics() {}
  });

  view.render();
  const [notice] = view.element.children;
  assert.match(notice.children[0].children[0].props.text, /1 questão nova/);
  notice.children[1].children[0].props.onclick();
  assert.equal(dismissed, true);
});
