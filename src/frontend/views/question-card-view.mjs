export function createQuestionCardView({
  el,
  domains,
  numberInExam,
  isNewQuestion,
  answerOf,
  showFeedback = () => true,
  submit,
  announce
}) {
  function buildCard(q) {
    const need = q.ok.length;
    const multi = need > 1;
    const name = `opt-${q.id}`;

    const inputs = [];
    const labels = q.options.map((text) => {
      const input = el('input', { type: multi ? 'checkbox' : 'radio', name, value: text });
      inputs.push(input);
      const mark = el('span', { class: 'opt-mark', 'aria-hidden': 'true' });
      const sr = el('span', { class: 'sr-only' });
      const label = el('label', { class: 'opt' }, input, el('span', { class: 'opt-text' }, text, sr), mark);
      label._mark = mark; label._sr = sr; label._input = input; label._text = text;
      return label;
    });

    const badge = el('span', { class: 'q-badge', hidden: true });
    const hint = el('p', { class: 'q-hint', text: multi ? `Selecione ${need} respostas e confirme.` : 'Selecione uma resposta.' });
    const confirm = multi
      ? el('button', { type: 'button', class: 'btn btn-primary', disabled: true, text: 'Confirmar resposta' })
      : null;
    const why = el('div', { class: 'q-why', hidden: true, role: 'status' });

    const d = domains[q.domain];
    const card = el('li', { class: 'q-card', id: `q-${q.id}`, tabindex: '-1', 'data-state': 'idle' },
      el('div', { class: 'q-meta' },
        el('span', { class: 'q-num', text: `Questão ${numberInExam[q.id]}` }),
        el('span', { text: `D${q.domain} · ${d.nome}` }),
        isNewQuestion(q.id) && el('span', { class: 'badge-new', text: 'Nova' }),
        badge),
      el('fieldset', {},
        el('legend', { class: 'q-text', text: q.q }),
        hint,
        el('div', { class: 'opts' }, labels),
        confirm && el('div', { class: 'q-actions' }, confirm)),
      why);

    const picked = () => inputs.filter((i) => i.checked).map((i) => i.value);

    inputs.forEach((input) => {
      input.addEventListener('change', () => {
        if (answerOf(q)) return;
        if (!multi) { submit(q, [input.value]); return; }
        const now = picked();
        if (now.length > need) {
          input.checked = false;
          announce(`Você já selecionou ${need} respostas. Desmarque uma para trocar.`);
          return;
        }
        confirm.disabled = now.length !== need;
      });
    });
    if (confirm) confirm.addEventListener('click', () => submit(q, picked()));

    card._refs = { labels, inputs, badge, confirm, why, hint, q };
    paint(card);
    return card;
  }

  function paint(card) {
    const { labels, inputs, badge, confirm, why, hint, q } = card._refs;
    const ans = answerOf(q);

    if (!ans) {
      card.dataset.state = 'idle';
      card.classList.remove('locked');
      inputs.forEach((i) => { i.disabled = false; i.checked = false; });
      labels.forEach((l) => {
        l.classList.remove('is-correct', 'is-wrong', 'is-missed');
        l._mark.textContent = ''; l._sr.textContent = '';
      });
      badge.hidden = true; why.hidden = true; hint.hidden = false;
      if (confirm) { confirm.hidden = false; confirm.disabled = true; }
      return;
    }

    const right = new Set(q.ok);
    const chosen = new Set(ans.picked);
    const feedbackEnabled = showFeedback(q);
    card.dataset.state = feedbackEnabled ? (ans.correct ? 'correct' : 'wrong') : 'answered';
    card.classList.add('locked');
    hint.hidden = true;
    if (confirm) confirm.hidden = true;

    labels.forEach((l) => {
      const isRight = right.has(l._text);
      const isChosen = chosen.has(l._text);
      l._input.disabled = true;
      l._input.checked = isChosen;
      if (!feedbackEnabled) {
        l.classList.remove('is-correct', 'is-wrong', 'is-missed');
        l._mark.textContent = '';
        l._sr.textContent = '';
        return;
      }
      l.classList.toggle('is-correct', isRight && isChosen);
      l.classList.toggle('is-wrong', !isRight && isChosen);
      l.classList.toggle('is-missed', isRight && !isChosen);
      if (isRight && isChosen) { l._mark.textContent = '✓'; l._sr.textContent = ' (sua resposta, correta)'; }
      else if (!isRight && isChosen) { l._mark.textContent = '✗'; l._sr.textContent = ' (sua resposta, incorreta)'; }
      else if (isRight) { l._mark.textContent = '✓'; l._sr.textContent = ' (resposta correta)'; }
      else { l._mark.textContent = ''; l._sr.textContent = ''; }
    });

    if (!feedbackEnabled) {
      badge.hidden = true;
      why.hidden = true;
      return;
    }

    badge.hidden = false;
    badge.textContent = ans.correct ? '✓ Correta' : '✗ Incorreta';
    why.hidden = false;
    why.replaceChildren(
      el('strong', { text: ans.correct ? 'Resposta correta.' : 'Resposta incorreta.' }),
      document.createTextNode(q.why || ''));
  }

  return { buildCard, paint };
}
