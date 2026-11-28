'use strict';

export function createNoticesView({
  createElement,
  examNumbers,
  byExam,
  issues,
  getNewIds,
  getSaveInfo,
  onDismissNew,
  onViewDiagnostics
}) {
  const element = createElement('div', { class: 'notices' });

  function render() {
    const newIds = getNewIds();
    const saveInfo = getSaveInfo();
    const items = [];

    if (newIds.size) {
      const perExam = examNumbers
        .map((number) => [number, byExam[number].filter((question) => newIds.has(question.id)).length])
        .filter(([, count]) => count > 0)
        .map(([number, count]) => `Simulado ${number}: +${count}`)
        .join(' · ');
      items.push(createElement('div', { class: 'notice notice-new', role: 'status' },
        createElement('p', {},
          createElement('strong', {
            text: `${newIds.size} ${newIds.size === 1 ? 'questão nova' : 'questões novas'}`
          }),
          ` desde a última vez que você abriu o simulado (${perExam}). Elas aparecem marcadas com "Nova".`),
        createElement('div', { class: 'notice-actions' },
          createElement('button', {
            type: 'button',
            class: 'btn',
            text: 'Marcar como vistas',
            onclick: onDismissNew
          }))));
    }

    if (issues.length) {
      items.push(createElement('div', { class: 'notice notice-bad', role: 'alert' },
        createElement('p', {},
          createElement('strong', {
            text: `${issues.length} ${issues.length === 1 ? 'questão ignorada' : 'questões ignoradas'}`
          }),
          ' por erro de formato no questions.json.'),
        createElement('div', { class: 'notice-actions' },
          createElement('button', {
            type: 'button',
            class: 'btn',
            text: 'Ver detalhes',
            onclick: onViewDiagnostics
          }))));
    }

    if (saveInfo.error) {
      items.push(createElement('div', { class: 'notice notice-bad', role: 'alert' },
        createElement('p', {},
          `Não foi possível salvar em answers.json: ${saveInfo.error}. Confira se o servidor local ainda está ativo.`)));
    }

    element.replaceChildren(...items);
  }

  return { element, render };
}
