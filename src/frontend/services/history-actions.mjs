'use strict';

export function createHistoryActions({
  appId,
  createElement,
  getState,
  getSnapshot,
  mergeIncoming,
  reconcile,
  repaintAll,
  commit,
  removeAnswer,
  renderHistory,
  setMessage,
  confirmAction,
  download
}) {
  function exportHistory() {
    const date = new Date().toISOString().slice(0, 10);
    const safeId = appId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'simulado';
    download(`historico-${safeId}-${date}.json`, JSON.stringify(getSnapshot(), null, 2));
    setMessage('Histórico exportado. Guarde o arquivo e use "Importar" para restaurar em outro navegador ou aparelho.');
    renderHistory();
  }

  function importHistory(replace) {
    if (replace && !confirmAction('Substituir todo o histórico atual pelo conteúdo do arquivo?')) return;
    const input = createElement('input', { type: 'file', accept: '.json,application/json' });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;

      try {
        const data = JSON.parse(await file.text());
        if (!data || data.app !== appId) throw new Error('Este arquivo não é um histórico deste simulado.');
        const result = mergeIncoming(data, { replace });
        reconcile();
        repaintAll();
        await commit();
        setMessage(replace
          ? `Histórico substituído: ${result.added} respostas carregadas.`
          : `Importação concluída: ${result.added} novas, ${result.updated} atualizadas, ${result.skipped} ignoradas por terem sido zeradas depois.`);
      } catch (error) {
        setMessage(`Não foi possível importar: ${error.message || error}`);
      }
      renderHistory();
    });
    input.click();
  }

  function discardUnusable() {
    const state = getState();
    const ids = Object.entries(state.answers)
      .filter(([, answer]) => answer.status !== 'ok')
      .map(([id]) => id);
    if (!ids.length) return;
    if (!confirmAction(`Descartar ${ids.length} respostas que não se aplicam mais ao banco atual?`)) return;

    ids.forEach(removeAnswer);
    commit();
    setMessage(`${ids.length} respostas descartadas.`);
    repaintAll();
    renderHistory();
  }

  async function clearExamAnswers(examNumber) {
    if (!Number.isInteger(examNumber) || examNumber < 1) {
      throw new Error('Selecione um simulado válido.');
    }

    const state = getState();
    const ids = Object.entries(state.answers)
      .filter(([, answer]) => Number(answer.exam) === examNumber)
      .map(([id]) => id);
    if (!ids.length) {
      setMessage(`O Simulado ${examNumber} não possui respostas para limpar.`);
      renderHistory();
      return 0;
    }

    const previousState = structuredClone(state);
    ids.forEach(removeAnswer);
    try {
      await commit();
    } catch (error) {
      Object.keys(state).forEach((key) => { delete state[key]; });
      Object.assign(state, previousState);
      reconcile();
      repaintAll();
      throw error;
    }

    reconcile();
    setMessage(`${ids.length} ${ids.length === 1 ? 'resposta' : 'respostas'} do Simulado ${examNumber} apagadas.`);
    repaintAll();
    return ids.length;
  }

  return { clearExamAnswers, exportHistory, importHistory, discardUnusable };
}
