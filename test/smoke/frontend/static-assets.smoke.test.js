'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createServer } = require('../../../src/backend/server');
const { ensureCourseStore } = require('../../../src/backend/models/course-store');

test('frontend smoke: entrypoint, feature modules and styles are served', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'simulado-frontend-smoke-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const { coursesDir } = await ensureCourseStore(root);
  const server = await createServer(coursesDir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const assets = [
    ['/', 'text/html; charset=utf-8', /src="app\.mjs"/],
    ['/app.mjs', 'text/javascript; charset=utf-8', /controllers\/app-controller\.mjs/],
    ['/controllers/app-controller.mjs', 'text/javascript; charset=utf-8', /createCatalogView/],
    ['/views/catalog-view.mjs', 'text/javascript; charset=utf-8', /createCourseCreator/],
    ['/views/exam-view.mjs', 'text/javascript; charset=utf-8', /question-nav-item/],
    ['/views/summary-view.mjs', 'text/javascript; charset=utf-8', /wrong-questions-block/],
    ['/views/course-creation-view.mjs', 'text/javascript; charset=utf-8', /buildCourseInformationPrompt/],
    ['/views/course-settings-view.mjs', 'text/javascript; charset=utf-8', /Salvar informações do curso/],
    ['/views/history-view.mjs', 'text/javascript; charset=utf-8', /createCourseSettingsView/],
    ['/shared/utils/dom-utils.mjs', 'text/javascript; charset=utf-8', /createFormField/],
    ['/styles.css', 'text/css; charset=utf-8', /@import '\.\/styles\/summary\.css';/],
    ['/styles/foundation.css', 'text/css; charset=utf-8', /--bg:/],
    ['/styles/exam.css', 'text/css; charset=utf-8', /\.q-card/],
    ['/styles/summary.css', 'text/css; charset=utf-8', /\.summary-disclosure > summary::after/],
    ['/styles/course.css', 'text/css; charset=utf-8', /\.course-creator/],
    ['/styles/history.css', 'text/css; charset=utf-8', /\.notices/]
  ];

  for (const [route, contentType, expectedContent] of assets) {
    const response = await fetch(`${baseUrl}${route}`);
    assert.equal(response.status, 200, `${route} should be available`);
    assert.equal(response.headers.get('content-type'), contentType);
    assert.match(await response.text(), expectedContent, `${route} should contain its frontend module`);
  }
});

test('frontend smoke: backend and resources are not exposed as static assets', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'simulado-frontend-private-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const { coursesDir } = await ensureCourseStore(root);
  const server = await createServer(coursesDir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const privateRoutes = ['/resources/courses', '/backend/server.js'];
  for (const route of privateRoutes) {
    assert.equal((await fetch(`${baseUrl}${route}`)).status, 404);
  }
  assert.equal((await fetch(`${baseUrl}/%2e%2e%2fbackend/server.js`)).status, 403);
});
