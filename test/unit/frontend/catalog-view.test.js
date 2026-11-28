'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createFakeElement, getTreeText } = require('../../helpers/fake-dom');

test('catalog renders available courses and links to the selected course', async () => {
  const { createCatalogView } = await import('../../../src/frontend/views/catalog-view.mjs');
  const app = createFakeElement('main');
  const headers = [];
  const view = createCatalogView({
    createElement: createFakeElement,
    getJson: async () => ({
      courses: [{
        id: 'course-a',
        titulo: 'Curso A',
        descricao: 'Descrição do curso',
        totalQuestoes: 20,
        totalSimulados: 2,
        respondidas: 5
      }],
      errors: []
    }),
    app,
    tabbar: createFakeElement('nav'),
    statusElement: createFakeElement('p'),
    backToCatalog: createFakeElement('a'),
    updateHeader: (...args) => headers.push(args),
    scrollToTop() {}
  });

  await view.renderCatalog();
  assert.match(getTreeText(app), /Curso A/);
  const courseLink = app.querySelector('a');
  assert.equal(courseLink.props.href, '/?course=course-a#simulados');
  assert.match(courseLink.props.class, /course-card-link/);
  assert.match(courseLink.children[1].props.class, /course-description/);
  assert.equal(courseLink.children.some((child) => child.tag === 'a'), false);
  assert.deepEqual(headers[0], ['Simulados disponíveis', 'Cursos e simulados de preparação independentes.']);
});
