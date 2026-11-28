'use strict';

import { createCourseCreator } from './course-creation-view.mjs';

export function createCatalogView({
  createElement,
  getJson,
  app,
  tabbar,
  statusElement,
  backToCatalog,
  updateHeader,
  scrollToTop
}) {
  const courseCreator = createCourseCreator({ el: createElement });
  let courseIds = [];

  function renderNewCourse() {
    tabbar.hidden = true;
    statusElement.hidden = true;
    backToCatalog.hidden = false;
    backToCatalog.setAttribute('aria-label', 'Voltar à página inicial');
    updateHeader('Adicionar curso', 'Informe o órgão responsável, revise os dados e gere o primeiro simulado com IA.');
    app.replaceChildren(
      createElement('section', { class: 'new-course-page' },
        createElement('div', { class: 'catalog-heading' },
          createElement('h2', { text: 'Adicionar um novo curso' }),
          createElement('p', {
            class: 'section-note',
            text: 'Informe o curso e o órgão responsável, revise o consolidado da IA e gere o primeiro simulado.'
          })),
        courseCreator.buildCourseCreator(courseIds))
    );
    scrollToTop();
  }

  async function renderCatalog() {
    tabbar.hidden = true;
    statusElement.hidden = true;
    backToCatalog.hidden = true;
    updateHeader('Simulados disponíveis', 'Cursos e simulados de preparação independentes.');
    app.replaceChildren(createElement('section', { class: 'catalog-page' },
      createElement('div', { class: 'catalog-heading' },
        createElement('h2', { text: 'Cursos disponíveis' }),
        createElement('p', {
          class: 'section-note',
          text: 'Escolha um curso para continuar seus estudos ou adicione um novo concurso.'
        })),
      createElement('div', { class: 'course-grid', id: 'course-grid' })));

    try {
      const { courses, errors = [] } = await getJson('/api/courses');
      courseIds = courses.map(({ id }) => id);
      if (errors.length) {
        app.append(createElement('div', { class: 'msg msg-bad', role: 'alert' },
          createElement('strong', { text: 'Alguns simulados não puderam ser carregados:' }),
          createElement('ul', { class: 'hist-list' }, errors.map((item) =>
            createElement('li', { text: `${item.id}: ${item.mensagem}` })))));
      }

      const grid = app.querySelector('#course-grid');
      courses.forEach((course) => {
        const progress = course.totalQuestoes
          ? Math.min(100, course.respondidas / course.totalQuestoes * 100)
          : 0;
        grid.append(createElement('a', {
          class: 'course-card course-card-link',
          href: `/?course=${encodeURIComponent(course.id)}#simulados`,
          'aria-label': `Abrir curso ${course.titulo}`
        },
          createElement('h3', { text: course.titulo }),
          course.descricao && createElement('p', { class: 'section-note course-description', text: course.descricao }),
          createElement('p', {
            class: 'course-card-meta',
            text: `${course.totalSimulados} ${course.totalSimulados === 1 ? 'simulado' : 'simulados'} · ${course.totalQuestoes} questões · ${course.respondidas} respondidas`
          }),
          createElement('div', {
            class: 'meter',
            role: 'img',
            'aria-label': `${Math.round(progress)}% das questões respondidas`
          }, createElement('span', { class: 'm-ok', style: `width:${progress}%` })),
          createElement('span', { class: 'btn btn-primary', text: 'Abrir simulado' })));
      });

      if (!courses.length && !errors.length) {
        grid.append(createElement('p', { class: 'empty', text: 'Ainda não há cursos. Adicione um novo para começar.' }));
      }
      grid.append(createElement('button', {
        type: 'button',
        class: 'course-card course-add-card',
        'aria-label': 'Adicionar um novo curso',
        onclick: renderNewCourse
      },
      createElement('span', { class: 'course-add-icon', 'aria-hidden': 'true', text: '+' }),
      createElement('span', { class: 'course-add-title', text: 'Adicionar novo curso' }),
      createElement('span', { class: 'course-card-meta', text: 'Consolide as informações e gere o primeiro simulado.' })));
    } catch (error) {
      app.append(createElement('p', {
        class: 'msg msg-bad',
        role: 'alert',
        text: `Não foi possível carregar a lista de simulados: ${error.message}`
      }),
      createElement('button', {
        type: 'button',
        class: 'btn',
        text: 'Tentar novamente',
        onclick: renderCatalog
      }));
    }
  }

  return { renderCatalog, renderNewCourse };
}
