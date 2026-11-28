'use strict';

async function parseResponse(response, { includeDetails = false } = {}) {
  const result = await response.json();
  if (!response.ok) {
    const message = result.error || `HTTP ${response.status}`;
    const details = includeDetails && Array.isArray(result.details)
      ? ` ${result.details.join(' ')}`
      : '';
    throw new Error(`${message}${details}`);
  }
  return result;
}

async function requestJson(url, method, body, fetchImpl = fetch, includeDetails = false) {
  const response = await fetchImpl(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return parseResponse(response, { includeDetails });
}

export async function getJson(url, fetchImpl = fetch) {
  return parseResponse(await fetchImpl(url, { cache: 'no-store' }));
}

export async function saveCourseAnswers(courseApiUrl, answers, fetchImpl = fetch) {
  return requestJson(`${courseApiUrl}/answers`, 'PUT', answers, fetchImpl);
}

export async function createCourse(bank, testPlan, fetchImpl = fetch) {
  return requestJson('/api/courses', 'POST', { bank, testPlan }, fetchImpl, true);
}

export async function saveCourseConfiguration(courseApiUrl, configuration, fetchImpl = fetch) {
  return requestJson(
    `${courseApiUrl}/configuration`,
    'PATCH',
    configuration,
    fetchImpl,
    true
  );
}

export async function addCourseExams(courseApiUrl, questions, testPlan, fetchImpl = fetch) {
  return requestJson(
    `${courseApiUrl}/exams`,
    'POST',
    { questoes: questions, testPlan },
    fetchImpl,
    true
  );
}

export async function deleteCourse(courseApiUrl, fetchImpl = fetch) {
  return parseResponse(await fetchImpl(courseApiUrl, { method: 'DELETE' }));
}

export async function deleteExam(courseApiUrl, examNumber, fetchImpl = fetch) {
  const response = await fetchImpl(`${courseApiUrl}/exams/${encodeURIComponent(examNumber)}`, {
    method: 'DELETE'
  });
  return parseResponse(response);
}

export async function loadCourseAnswers(courseApiUrl, fetchImpl = fetch) {
  const answers = await getJson(`${courseApiUrl}/answers`, fetchImpl);
  if (!answers || typeof answers.app !== 'string') {
    throw new Error('O histórico carregado não possui um identificador de curso válido.');
  }
  return answers;
}
