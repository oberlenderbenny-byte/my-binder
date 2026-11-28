// One door to a language model, for the screens that need one: checking an answer, a full
// solution, new exam questions from her lessons. No model is chosen yet, so ready() is false
// and the screens show what works without one; when a model is picked, it plugs in here only.

export const ready = () => false;

// { question, answer, lang } -> { verdict: 'ok' | 'fix' | 'wrong', praise, check, hints: [], solution }
export async function checkAnswer() { throw new Error('no-model'); }

// { lessons: [text], count, lang } -> [{ q, topic }]
export async function makeQuestions() { throw new Error('no-model'); }
