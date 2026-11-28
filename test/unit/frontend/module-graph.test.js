'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');

test('all frontend modules load and expose the expected view factories', async () => {
  const [courseModel, courseCreation, examAddition, domUtils] = await Promise.all([
    import('../../../src/frontend/models/course-model.mjs'),
    import('../../../src/frontend/views/course-creation-view.mjs'),
    import('../../../src/frontend/views/exam-addition-view.mjs'),
    import('../../../src/frontend/shared/utils/dom-utils.mjs')
  ]);
  assert.equal(typeof courseModel.buildCoursePrompt, 'function');
  assert.equal(typeof courseCreation.createCourseCreator({ el: () => null }).buildCourseCreator, 'function');
  assert.equal(typeof examAddition.createExamAdditionFormBuilder({ el: () => null }).buildExamAdditionForm, 'function');
  assert.equal(typeof domUtils.createFormField, 'function');
  assert.equal(typeof domUtils.createPromptDestinationControl, 'function');
});

test('all relative frontend imports resolve to modules inside the frontend tree', async () => {
  const frontendRoot = path.resolve(__dirname, '../../../src/frontend');

  async function visit(directory) {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const location = path.join(directory, entry.name);
      if (entry.isDirectory()) files.push(...await visit(location));
      else if (entry.name.endsWith('.mjs')) files.push(location);
    }
    return files;
  }

  for (const modulePath of await visit(frontendRoot)) {
    const source = await fs.readFile(modulePath, 'utf8');
    for (const [, specifier] of source.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
      if (!specifier.startsWith('.')) continue;
      const importedPath = path.resolve(path.dirname(modulePath), specifier);
      assert.equal(
        await fs.access(importedPath).then(() => true, () => false),
        true,
        `${modulePath} imports missing module ${specifier}`
      );
      assert.ok(importedPath.startsWith(`${frontendRoot}${path.sep}`), `${modulePath} imports outside frontend`);
    }
  }
});
