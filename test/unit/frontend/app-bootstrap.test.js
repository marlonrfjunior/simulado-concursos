'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');

test('frontend bootstrap defines header and exam form dependencies before building settings', async () => {
  const entrypoint = await fs.readFile(path.resolve(__dirname, '../../../src/frontend/app.mjs'), 'utf8');
  const controller = await fs.readFile(
    path.resolve(__dirname, '../../../src/frontend/controllers/app-controller.mjs'),
    'utf8'
  );
  const formIndex = controller.indexOf('const examAdditionForm = createExamAdditionFormBuilder(');
  const settingsIndex = controller.indexOf('historyView = createHistoryView(');

  assert.match(entrypoint, /import ['"]\.\/controllers\/app-controller\.mjs['"]/);
  assert.match(controller, /function updateHeader\(title, description\)/);
  assert.ok(formIndex >= 0);
  assert.ok(settingsIndex > formIndex);
  assert.match(controller.slice(settingsIndex), /examAdditionForm,/);
});
