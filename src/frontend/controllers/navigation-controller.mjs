'use strict';

export function createNavigationController({
  createElement,
  tablist,
  panels,
  questions,
  examNumbers,
  examStats,
  examPanels,
  renderSimulados,
  renderSummary,
  renderHistory,
  openExam
}) {
  const tabs = [];
  let activeKey = null;

  function buildTabs() {
    [['simulados', 'Simulados'], ['resumo', 'Consolidado'], ['historico', 'Configuração']]
      .forEach(([key, label]) => {
        const tab = createElement('button', {
          type: 'button',
          role: 'tab',
          class: 'tab',
          id: `tab-${key}`,
          'aria-controls': `panel-${key}`,
          'aria-selected': 'false',
          tabindex: '-1'
        }, label);
        tab._key = key;
        if (key === 'simulados') {
          tab.append(createElement('span', { class: 'tab-count' }));
          tab._count = tab.lastElementChild;
        }
        tabs.push(tab);
      });

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => select(tab._key, { hash: true }));
      tablist.append(tab);
    });
    refreshTabCounts();
    tablist.addEventListener('keydown', handleTabKeydown);
  }

  function handleTabKeydown(event) {
    const currentIndex = tabs.indexOf(document.activeElement);
    if (currentIndex < 0) return;

    let nextIndex = null;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex == null) return;

    event.preventDefault();
    tabs[nextIndex].focus();
    select(tabs[nextIndex]._key, { hash: true });
  }

  function refreshTabCounts() {
    const simulatedTab = tabs.find((tab) => tab._key === 'simulados');
    if (!simulatedTab) return;

    const answered = examNumbers.reduce((total, examNumber) => {
      const { ok, bad } = examStats(examNumber);
      return total + ok + bad;
    }, 0);
    simulatedTab._count.textContent = `${answered}/${questions.length}`;
  }

  function select(key, { hash: updateHash = false } = {}) {
    const validKeys = tabs.map((tab) => tab._key);
    if (!validKeys.includes(key)) key = validKeys[0];
    activeKey = key;

    tabs.forEach((tab) => {
      const selected = tab._key === key;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) tab.scrollIntoView({ inline: 'center', block: 'nearest' });
    });
    Object.entries(panels).forEach(([panelKey, panel]) => {
      panel.hidden = panelKey !== key;
    });

    if (key === 'simulados') renderSimulados();
    else if (key === 'resumo') renderSummary();
    else if (key === 'historico') renderHistory();

    if (updateHash && location.hash !== `#${key}`) {
      history.replaceState(null, '', `#${key}`);
    }
    window.scrollTo({ top: 0 });
  }

  function navigateFromHash() {
    const examMatch = location.hash.match(/^#simulado-(\d+)$/);
    if (examMatch && examPanels[Number(examMatch[1])]) {
      openExam(Number(examMatch[1]), { updateHash: false });
      return;
    }

    const key = location.hash.slice(1);
    select(['simulados', 'resumo', 'historico'].includes(key) ? key : 'simulados');
  }

  return {
    buildTabs,
    refreshTabCounts,
    select,
    navigateFromHash,
    getActiveKey: () => activeKey
  };
}
