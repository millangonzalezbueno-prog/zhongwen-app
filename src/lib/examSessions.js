import {
  HANZI, CLASSIFIERS, WORD_BANKS, GRAMMAR_FILLS, GRAMMAR_MCQ, ERROR_CORRECTIONS,
  ORDERS, TRANSLATIONS, READINGS, OPEN_QUESTIONS, L05_TRUE_FALSE, TOPICS,
} from '../data/examPrep.js';
import { FINAL_ORDERS, FINAL_BANKS, FINAL_READINGS, CONNECTORS, CONNECT_ITEMS, HANZI_CONTEXTS } from '../data/finalExam.js';
import { contextPinyin } from './gloss.js';

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pick(arr, n) { return shuffle(arr).slice(0, n); }

const ALL_CLASSIFIERS = [...new Set(CLASSIFIERS.map(c => c.answer))];

// Order exercises keep their chunks shuffled per session.
const prepOrder = (q) => ({ ...q, chunks: shuffle(q.chunks) });
const prepOptions = (q) => (q.options ? { ...q, options: shuffle(q.options) } : q);

// ---------- Builders ----------

// Classifier drag-and-drop: distinct answers so the bank is unambiguous, plus two distractor tiles.
export function classifierDnd(n = 8, filter = () => true) {
  const items = [];
  const used = new Set();
  for (const c of shuffle(CLASSIFIERS.filter(filter))) {
    if (used.has(c.answer) || (c.accept || []).some(a => used.has(a))) continue;
    if (items.some(it => (it.accept || []).includes(c.answer))) continue;
    used.add(c.answer);
    items.push(c);
    if (items.length === n) break;
  }
  const distractors = pick(ALL_CLASSIFIERS.filter(a => !used.has(a) && !items.some(it => (it.accept || []).includes(a))), 2);
  return {
    type: 'dnd-fill',
    label: '量词 — Glissez le bon classificateur',
    instruction: 'Chaque classificateur ne sert qu\'une fois ; deux sont en trop.',
    instruction_en: 'Each classifier is used once; two are extra.',
    items,
    bank: shuffle([...items.map(i => i.answer), ...distractors]),
  };
}

export function wordBankDnd(set) {
  return {
    type: 'dnd-fill',
    label: `选词填空 — ${set.title}`,
    instruction: 'Placez chaque mot une seule fois.',
    instruction_en: `${set.title_en ? set.title_en + ' — ' : ''}Use each word once.`,
    items: shuffle(set.items),
    bank: shuffle(set.items.map(i => i.answer)),
  };
}

export function classifierChoice(c) {
  const wrong = pick(ALL_CLASSIFIERS.filter(a => a !== c.answer && !(c.accept || []).includes(a)), 3);
  return {
    type: 'fill-mcq', sentence: c.sentence, correct: c.answer, accept: c.accept, options: shuffle([c.answer, ...wrong]),
    hint: 'Quel classificateur ?', hint_en: 'Which classifier?', explanation_fr: c.explanation_fr, explanation_en: c.explanation_en,
  };
}

export function hanziWrite(h) {
  return { type: 'hanzi-write', ...h };
}

// The character to write inside a sentence, from its pinyin (format of both exams). With `vary`,
// the sentence is drawn from the extra contexts too; the reading is the one used in that sentence.
export function hanziInContext(h, { vary = false } = {}) {
  const pool = [[h.sentence], ...(vary ? HANZI_CONTEXTS[h.char] || [] : [])];
  const [sentence, py] = pool[Math.floor(Math.random() * pool.length)];
  const idx = sentence.indexOf(h.char);
  const reading = py || (sentence === h.sentence ? h.pinyin.split(' / ')[0] : contextPinyin(sentence)[idx]) || h.pinyin.split(' / ')[0];
  return { type: 'hanzi-write', ...h, context: sentence.split(h.char).join('___'), contextPinyin: reading };
}
const hanziVaried = (h) => hanziInContext(h, { vary: true });

export function vocabMcq(lessons, n) {
  const pool = lessons.flatMap(l => l.vocab.map(v => ({ ...v, lesson: l.id })))
    .filter(v => v.word.length >= 1 && v.gloss_fr && !/^clf\./.test(v.gloss_fr));
  return pick(pool, n).map(v => {
    const sameCat = pool.filter(x => x.word !== v.word && x.lesson === v.lesson && x.category === v.category);
    const others = pool.filter(x => x.word !== v.word);
    const distractors = [];
    for (const x of [...shuffle(sameCat), ...shuffle(others)]) {
      if (distractors.length === 3) break;
      if (!distractors.includes(x.word) && x.word !== v.word) distractors.push(x.word);
    }
    return {
      type: 'vocab-mcq',
      prompt: v.gloss_fr.split('—')[0].split('(')[0].trim(),
      prompt_en: v.gloss_en && v.gloss_en.split('—')[0].split('(')[0].trim(),
      correct: v.word,
      options: shuffle([v.word, ...distractors]),
      pinyin: v.pinyin,
    };
  });
}

const byTopic = (pool, topic) => pool.filter(q => q.topic === topic);
const HAN = /[一-鿿]/g;

// "Choose the right word" from the curated word banks: distractors come from the same bank,
// so they are plausible but only one fits.
function bankChoice(set, item) {
  const others = pick(set.items.filter(i => i.answer !== item.answer && !(item.accept || []).includes(i.answer)), 3).map(i => i.answer);
  return {
    type: 'fill-mcq', topic: 'vocabfill', l: set.l, sentence: item.sentence, correct: item.answer, accept: item.accept,
    options: shuffle([item.answer, ...others]), hint: 'Choisissez le bon mot.', hint_en: 'Choose the right word.',
  };
}

// "Choose the right word" generated from each lesson's vocabulary examples. Distractors come
// from the same lesson but another category; the meaning hint rules out the cases where a
// distractor would still be grammatical (他___很早起床: 总是 vs 现在).
function exampleChoices(lessons) {
  const out = [];
  for (const l of lessons) {
    for (const v of l.vocab) {
      const ex = v.example || '';
      if (ex.startsWith('*') || ex.split(v.word).length !== 2) continue;
      if ((ex.match(HAN) || []).length < v.word.length + 3 || /^clf\./.test(v.gloss_fr || '')) continue;
      const pool = l.vocab.filter(x => x.word !== v.word && x.category !== v.category && !ex.includes(x.word)
        && !/^clf\./.test(x.gloss_fr || '') && x.word.length === v.word.length);
      if (pool.length < 3) continue;
      out.push({
        type: 'fill-mcq', topic: 'vocabfill', l: l.id, sentence: ex.replace(v.word, '___'), correct: v.word,
        options: shuffle([v.word, ...pick(pool, 3).map(x => x.word)]),
        hint: `Sens : ${v.gloss_fr.split('—')[0].split(';')[0].trim()}`,
        hint_en: v.gloss_en && `Meaning: ${v.gloss_en.split('—')[0].split(';')[0].trim()}`,
        explanation_fr: `${v.word} (${v.pinyin}) : ${v.gloss_fr}`, explanation_en: v.gloss_en,
      });
    }
  }
  return out;
}

export function vocabChoices(lessons, n, { bankShare = 0.6 } = {}) {
  const fromBanks = shuffle(WORD_BANKS.flatMap(set => set.items.map(item => bankChoice(set, item))));
  const fromExamples = shuffle(exampleChoices(lessons));
  const nBank = Math.round(n * bankShare);
  const chosen = [...fromBanks.slice(0, nBank), ...fromExamples.slice(0, n - nBank)];
  return shuffle(chosen);
}

export function topicSession(topicId, lessons) {
  const topic = TOPICS.find(t => t.id === topicId) || { title: 'Mélange', desc: '' };
  let exercises = [];
  switch (topicId) {
    case 'clf':
      exercises = [
        classifierDnd(8), classifierDnd(8),
        ...pick(CLASSIFIERS, 8).map(classifierChoice),
        ...byTopic(ERROR_CORRECTIONS, 'clf'),
      ];
      break;
    case 'bank':
      exercises = pick(WORD_BANKS, 4).map(wordBankDnd);
      break;
    case 'order':
      exercises = pick(ORDERS, 10).map(prepOrder);
      break;
    case 'lecture':
      exercises = pick(READINGS, 8);
      break;
    case 'ecrit':
      exercises = pick(OPEN_QUESTIONS, 6);
      break;
    case 'trad':
      exercises = pick(TRANSLATIONS, 8);
      break;
    case 'vocab':
      exercises = vocabMcq(lessons, 20);
      break;
    case 'core':
      exercises = vocabMcq(lessons.map(l => ({ ...l, vocab: l.vocab.filter(v => v.core) })), 20);
      break;
    case 'vocabfill':
      exercises = vocabChoices(lessons, 15);
      break;
    case 'mix':
      exercises = [
        classifierDnd(6),
        wordBankDnd(pick(WORD_BANKS, 1)[0]),
        ...pick(GRAMMAR_FILLS, 8).map(prepOptions),
        ...pick(GRAMMAR_MCQ, 3).map(prepOptions),
        ...pick(ERROR_CORRECTIONS, 3),
        ...pick(ORDERS, 3).map(prepOrder),
        ...pick(READINGS, 3),
        ...pick(TRANSLATIONS, 2),
        ...pick(OPEN_QUESTIONS, 1),
      ];
      break;
    default:
      exercises = [
        ...byTopic(GRAMMAR_FILLS, topicId).map(prepOptions),
        ...byTopic(GRAMMAR_MCQ, topicId).map(prepOptions),
        ...byTopic(ERROR_CORRECTIONS, topicId),
      ];
  }
  const keepOrder = topicId === 'clf';
  return {
    rounds: [{ title: topic.title, subtitle: topic.desc, subtitle_en: topic.desc_en, exercises: keepOrder ? exercises : shuffle(exercises) }],
  };
}

// Section 3 of the real paper: five sentences, five words, each used once.
function fiveWordBank() {
  const set = pick(WORD_BANKS, 1)[0];
  const items = pick(set.items, 5);
  return { type: 'dnd-fill', label: `选词填空 — ${set.title}`, instruction: 'Chaque mot une fois.', instruction_en: 'Use each word once.', items, bank: shuffle(items.map(i => i.answer)) };
}

// Mock exam in the format of the 14 October paper: word order ×5, characters in context ×5,
// word bank ×5, grammar ×10. Points follow the number of items (4 / 4 / 4 / 8 = 20).
export function mockExam(lessons) {
  // The most recent lessons weigh more in the paper.
  const isNew = (q) => Number((q.l || 'L00').slice(1)) >= 8;
  const grammarPool = [...GRAMMAR_FILLS, ...GRAMMAR_MCQ];
  const grammar = [
    ...pick(grammarPool.filter(isNew), 4),
    ...pick(byTopic(GRAMMAR_FILLS, 'yzh'), 1),
    ...pick(grammarPool.filter(q => !isNew(q) && q.topic !== 'yzh'), 4),
    ...pick(ERROR_CORRECTIONS, 1),
  ].map(prepOptions);
  const recent = HANZI.filter(h => h.week >= 5);
  const hanzi = [...pick(recent, 2), ...pick(HANZI.filter(h => h.week < 5), 3)];
  return {
    timeLimit: 60,
    rounds: [
      { title: 'Section 1 — Ordre des mots', subtitle: 'Remettez les mots dans le bon ordre', subtitle_en: 'Put the words in the right order', points: 4,
        exercises: shuffle([...pick(ORDERS.filter(isNew), 2), ...pick(ORDERS.filter(q => !isNew(q)), 3)]).map(prepOrder) },
      { title: 'Section 2 — 用汉字填空', subtitle: 'Écrivez le caractère dans la phrase', subtitle_en: 'Write the character in the sentence', points: 4,
        exercises: shuffle(hanzi).map(hanziInContext) },
      { title: 'Section 3 — 选词填空', subtitle: 'Placez les mots de la liste', subtitle_en: 'Place the words from the list', points: 4,
        exercises: [fiveWordBank()] },
      { title: 'Section 4 — Grammaire', subtitle: 'Toutes les leçons', subtitle_en: 'Grammar — all lessons', points: 8,
        exercises: shuffle(grammar) },
    ],
  };
}

export function hanziDictation(chars = HANZI) {
  return {
    rounds: [{ title: 'Dictée — 汉字', subtitle: `${chars.length} caractères de mémoire`, exercises: shuffle(chars).map(hanziWrite) }],
  };
}

// Lesson 5 exercises draw on the same bank, filtered to L05.
export function lessonL05(lesson) {
  const L5 = (q) => q.l === 'L05';
  return {
    rounds: [
      { title: 'Évaluation', subtitle: 'Vocabulaire et texte', exercises: shuffle([
        ...vocabMcq([lesson], 5),
        ...pick(L05_TRUE_FALSE, 4).map(q => ({ type: 'true-false', ...q })),
        ...pick(byTopic(GRAMMAR_FILLS, 'yzh'), 3).map(prepOptions),
      ]) },
      { title: 'Renforcement', subtitle: 'Classificateurs, 是…的, 合适/适合', exercises: shuffle([
        classifierDnd(6, L5),
        wordBankDnd(WORD_BANKS.find(b => b.id === 'achats')),
        ...pick(GRAMMAR_FILLS.filter(q => L5(q) && q.topic !== 'yzh'), 5).map(prepOptions),
        ...pick(ERROR_CORRECTIONS.filter(L5), 3),
      ]) },
      { title: 'Défi', subtitle: 'Traduction, lecture, production', exercises: shuffle([
        ...pick(TRANSLATIONS.filter(L5), 3),
        ...pick(READINGS.filter(L5), 3),
        ...pick(ORDERS.filter(L5), 3).map(prepOrder),
        ...pick(GRAMMAR_MCQ.filter(L5), 2).map(prepOptions),
        ...pick(OPEN_QUESTIONS.filter(L5), 1),
      ]) },
    ],
  };
}

// Lesson 6 exercises, drawn from the week 5 part of the bank.
export function lessonL06(lesson) {
  const L6 = (q) => q.l === 'L06';
  return {
    rounds: [
      { title: 'Évaluation', subtitle: 'Vocabulaire et textes', exercises: shuffle([
        ...vocabMcq([lesson], 5),
        ...pick(READINGS.filter(L6), 4),
        ...pick(HANZI.filter(h => h.week === 5), 2).map(hanziWrite),
      ]) },
      { title: 'Renforcement', subtitle: '正在…呢, 快要…了, 着, 一点儿/有点儿, 还是/或者', exercises: shuffle([
        ...pick(GRAMMAR_FILLS.filter(L6), 8).map(prepOptions),
        ...pick(ERROR_CORRECTIONS.filter(L6), 3),
        wordBankDnd(pick(WORD_BANKS.filter(L6), 1)[0]),
      ]) },
      { title: 'Défi', subtitle: 'Ordre, traduction, production', exercises: shuffle([
        ...pick(ORDERS.filter(L6), 4).map(prepOrder),
        ...pick(GRAMMAR_MCQ.filter(L6), 3).map(prepOptions),
        ...pick(TRANSLATIONS.filter(L6), 3),
        ...pick(OPEN_QUESTIONS.filter(L6), 1),
      ]) },
    ],
  };
}

// Replays the exercises missed earlier (stored by the exam page).
export function mistakesSession(items) {
  const exercises = shuffle(items).slice(0, 20).map(q => (q.type === 'order' ? prepOrder(q) : prepOptions(q)));
  return { rounds: [{ title: 'Mes erreurs', subtitle: `${items.length} exercice${items.length > 1 ? 's' : ''} à revoir`, exercises }] };
}

// Lessons 7 onwards: exercises drawn from the items of the bank tagged with the lesson id.
export function lessonFromBank(lesson) {
  const own = (q) => q.l === lesson.id;
  const chars = (lesson.hanzi || []).map(ch => HANZI.find(h => h.char === ch)).filter(Boolean);
  const banks = WORD_BANKS.filter(own);
  const finalBanks = FINAL_BANKS.filter(own);
  const finalReadings = FINAL_READINGS.filter(own);
  return {
    rounds: [
      { title: 'Évaluation', subtitle: 'Vocabulaire et textes', exercises: shuffle([
        ...vocabMcq([lesson], 6),
        ...pick(READINGS.filter(own), 3),
        ...(finalReadings.length ? readingQuestions(pick(finalReadings, 1)[0]) : []),
      ]) },
      { title: 'Renforcement', subtitle: 'Grammaire de la leçon', exercises: shuffle([
        ...pick(GRAMMAR_FILLS.filter(own), 8).map(prepOptions),
        ...pick(ERROR_CORRECTIONS.filter(own), 3),
        ...(banks.length ? [wordBankDnd(pick(banks, 1)[0])] : []),
        ...(finalBanks.length ? [finalBankDnd(pick(finalBanks, 1)[0])] : []),
        ...pick(chars, 2).map(hanziInContext),
      ]) },
      { title: 'Défi', subtitle: 'Ordre, traduction, production', exercises: shuffle([
        ...pick(ORDERS.filter(own), 4).map(prepOrder),
        ...pick(FINAL_ORDERS.filter(own), 2).map(prepFinalOrder),
        ...pick(GRAMMAR_MCQ.filter(own), 3).map(prepOptions),
        ...pick(TRANSLATIONS.filter(own), 3),
        ...pick(OPEN_QUESTIONS.filter(own), 1),
      ]) },
    ].filter(r => r.exercises.length > 0),
  };
}

// ---------- Examen de fin de semestre (期末考试) ----------

const lessonNum = (q) => Number((q.l || 'L00').slice(1));

// 选词填空 with several blanks per sentence: the bank holds every answer once.
export function finalBankDnd(set, label = '选词填空') {
  return {
    type: 'dnd-fill',
    label: `${label} — ${set.title}`,
    instruction: 'Six mots, chacun une seule fois ; certaines phrases ont plusieurs blancs.',
    instruction_en: `${set.title_en && !set.example ? set.title_en + ' — ' : ''}Six words, each used once; some sentences have several blanks.`,
    items: shuffle(set.items),
    bank: shuffle(set.items.flatMap(i => i.answers)),
  };
}

const readingQuestions = (p) => p.questions.map((q, i) => ({
  type: 'reading-mcq', topic: 'final-reading', l: p.l, passage: p.passage, ...q, options: shuffle(q.options), part: `${i + 1} / ${p.questions.length}`,
}));

// Section 4: the connector tiles of the answer, plus the pieces of another connector as distractors.
export function connectExercise(item, list) {
  const conn = CONNECTORS.find(c => c.id === item.c);
  const others = CONNECTORS.filter(c => c.id !== item.c && c.pieces.some(p => !conn.pieces.includes(p)));
  const other = pick(others, 1)[0];
  const distractors = other.pieces.filter(p => !conn.pieces.includes(p));
  return { type: 'connect', topic: 'final-connect', ...item, connector: conn, list, chunks: shuffle([...item.chunks, ...distractors]) };
}

const prepFinalOrder = (q) => ({ ...q, chunks: shuffle(q.chunks) });

// One connector of each kind, n kinds.
function connectSet(n) {
  const kinds = pick(CONNECTORS, n);
  const list = kinds.map(k => k.label);
  return kinds.map(k => connectExercise(pick(CONNECT_ITEMS.filter(i => i.c === k.id), 1)[0], list));
}

function finalHanzi(n, nRecent) {
  const recent = pick(HANZI.filter(h => h.week >= 12), nRecent);
  const older = pick(HANZI.filter(h => h.week < 12), n - nRecent);
  return shuffle([...recent, ...older]).map(hanziVaried);
}

// Mock paper in the format given in class: 6 / 6 / 8 / 5 / 5 items for 3 / 3 / 4 / 5 / 5 points.
export function finalExam() {
  const recent = (q) => lessonNum(q) >= 12;
  return {
    timeLimit: 60,
    rounds: [
      { title: '1 — 完成句子', subtitle: 'Remettez les mots dans l\'ordre (6 phrases)', subtitle_en: 'Put the words in order (6 sentences)', points: 3,
        exercises: shuffle([...pick(FINAL_ORDERS.filter(recent), 3), ...pick(FINAL_ORDERS.filter(q => !recent(q)), 3)]).map(prepFinalOrder) },
      { title: '2 — 选词填空', subtitle: 'Six mots, plusieurs blancs possibles par phrase', subtitle_en: 'Six words, sometimes several blanks per sentence', points: 3,
        exercises: [finalBankDnd(pick(FINAL_BANKS, 1)[0])] },
      { title: '3 — 阅读，回答问题', subtitle: '4 textes, 8 questions', subtitle_en: '4 texts, 8 questions', points: 4,
        exercises: pick(FINAL_READINGS, 4).flatMap(readingQuestions) },
      { title: '4 — 用适当的连词连接所给的句子', subtitle: 'Reliez les phrases (5 connecteurs)', subtitle_en: 'Join the sentences (5 connectors)', points: 5,
        exercises: connectSet(5) },
      { title: '5 — 用汉字填空', subtitle: 'Écrivez le caractère d\'après le pinyin (5 caractères)', subtitle_en: 'Write the character from its pinyin (5 characters)', points: 5,
        exercises: finalHanzi(5, 2) },
    ],
  };
}

export const FINAL_DRILLS = [
  { id: 'order', zh: '完成句子', fr: 'Ordre des mots', en: 'Word order', n: 10 },
  { id: 'bank', zh: '选词填空', fr: 'Banques de six mots', en: 'Six-word banks', n: 3 },
  { id: 'reading', zh: '阅读', fr: 'Lecture', en: 'Reading', n: 10 },
  { id: 'connect', zh: '连词', fr: 'Connecteurs', en: 'Connectors', n: 11 },
  { id: 'hanzi', zh: '汉字', fr: 'Caractères en contexte', en: 'Characters in context', n: 10 },
];

export function finalDrill(section) {
  const d = FINAL_DRILLS.find(x => x.id === section);
  let exercises = [];
  switch (section) {
    case 'order': exercises = pick(FINAL_ORDERS, 10).map(prepFinalOrder); break;
    case 'bank': exercises = pick(FINAL_BANKS, 3).map(s => finalBankDnd(s)); break;
    case 'reading': exercises = pick(FINAL_READINGS, 5).flatMap(readingQuestions); break;
    case 'connect': exercises = connectSet(CONNECTORS.length); break;
    case 'hanzi': exercises = finalHanzi(10, 5); break;
    default: break;
  }
  return { rounds: [{ title: `${d.zh} — ${d.fr}`, subtitle: 'Entraînement au format de l\'examen final', subtitle_en: `${d.en} — final-exam format`, exercises }] };
}
