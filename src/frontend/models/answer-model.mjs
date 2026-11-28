'use strict';

export function createEmptyAnswerState() {
  return { answers: {}, removed: {}, knownIds: null };
}

export function normalizeAnswerState(value) {
  const state = createEmptyAnswerState();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return state;

  if (value.answers && typeof value.answers === 'object' && !Array.isArray(value.answers)) {
    for (const [id, answer] of Object.entries(value.answers)) {
      if (answer && Array.isArray(answer.picked) && answer.picked.every((item) => typeof item === 'string')) {
        state.answers[id] = {
          picked: answer.picked,
          correct: Boolean(answer.correct),
          at: answer.at || '',
          exam: answer.exam ?? null,
          domain: answer.domain ?? null,
          q: answer.q || ''
        };
      }
    }
  }

  if (value.removed && typeof value.removed === 'object' && !Array.isArray(value.removed)) {
    for (const [id, timestamp] of Object.entries(value.removed)) {
      if (typeof timestamp === 'string') state.removed[id] = timestamp;
    }
  }
  if (Array.isArray(value.knownIds)) {
    state.knownIds = value.knownIds.filter((id) => typeof id === 'string');
  }
  return state;
}

export function gradeAnswer(question, picked) {
  const correctAnswers = new Set(question.ok);
  return picked.length === question.ok.length && picked.every((answer) => correctAnswers.has(answer));
}

export function reconcileAnswerState(state, questionsById) {
  const stats = { active: 0, stale: 0, orphan: 0 };

  for (const [id, answer] of Object.entries(state.answers)) {
    const question = questionsById[id];
    if (!question) {
      answer.status = 'orphan';
      stats.orphan += 1;
      continue;
    }
    if (!answer.picked.every((option) => question.options.includes(option))) {
      answer.status = 'stale';
      stats.stale += 1;
      continue;
    }

    answer.status = 'ok';
    answer.correct = gradeAnswer(question, answer.picked);
    answer.exam = question.exam;
    answer.domain = question.domain;
    answer.q ||= question.q.slice(0, 140);
    stats.active += 1;
  }
  return stats;
}

export function getActiveAnswer(state, question) {
  const answer = state.answers[question.id];
  return answer?.status === 'ok' ? answer : undefined;
}

export function mergeAnswerStates(currentState, rawIncoming, questions, replace = false) {
  const incoming = normalizeAnswerState(rawIncoming);
  if (replace) {
    if (!incoming.knownIds) incoming.knownIds = questions.map(({ id }) => id);
    return {
      state: incoming,
      counts: { added: Object.keys(incoming.answers).length, updated: 0, skipped: 0 }
    };
  }

  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const [id, timestamp] of Object.entries(incoming.removed)) {
    if (!currentState.removed[id] || currentState.removed[id] < timestamp) {
      currentState.removed[id] = timestamp;
    }
  }
  for (const [id, answer] of Object.entries(incoming.answers)) {
    const removedAt = currentState.removed[id];
    if (removedAt && removedAt >= (answer.at || '')) {
      skipped += 1;
      continue;
    }

    const current = currentState.answers[id];
    if (!current) {
      currentState.answers[id] = answer;
      added += 1;
    } else if ((answer.at || '') > (current.at || '')) {
      currentState.answers[id] = answer;
      updated += 1;
    }
  }

  for (const id of Object.keys(currentState.answers)) {
    const removedAt = currentState.removed[id];
    if (removedAt && removedAt >= (currentState.answers[id].at || '')) {
      delete currentState.answers[id];
    }
  }
  if (incoming.knownIds) {
    currentState.knownIds = [...new Set([...(currentState.knownIds || []), ...incoming.knownIds])];
  }
  return { state: currentState, counts: { added, updated, skipped } };
}

export function createAnswerSnapshot({
  appId,
  version,
  savedAt,
  bankSignature,
  totalQuestions,
  state
}) {
  const answers = Object.fromEntries(Object.entries(state.answers).map(([id, answer]) => [
    id,
    {
      picked: answer.picked,
      correct: answer.correct,
      at: answer.at,
      exam: answer.exam,
      domain: answer.domain,
      q: answer.q
    }
  ]));

  return {
    app: appId,
    version,
    savedAt,
    bankSignature,
    totalQuestions,
    answers,
    removed: state.removed,
    knownIds: state.knownIds || []
  };
}

export function markAnswerRemoved(state, id, timestamp) {
  delete state.answers[id];
  state.removed[id] = timestamp;
}
