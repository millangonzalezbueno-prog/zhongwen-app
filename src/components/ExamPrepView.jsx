import { useState, useCallback, useEffect, useRef } from 'react';
import LessonExercises from './LessonExercises';
import Zh from './Zh';
import HanziStudio from './HanziStudio';
import { EXAM_DATE, HANZI, TOPICS } from '../data/examPrep';
import { mockExam, topicSession, mistakesSession, shuffle, finalExam, finalDrill, FINAL_DRILLS } from '../lib/examSessions';
import { FINAL_FORMAT, FINAL_WEIGHTS, CONNECTORS } from '../data/finalExam';
import { HSK3 } from '../data/hsk3';

const CHECK_KEY = 'zw-exam-checklist-v1';
const MISTAKES_KEY = 'zw-exam-mistakes-v1';
const HISTORY_KEY = 'zw-exam-history-v1';
const FINAL_HISTORY_KEY = 'zw-final-history-v1';

function loadJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function saveJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
}

// Stable identity for an exercise, so a mistake is stored once and cleared when answered right.
const exerciseKey = (q) => [q.type, q.sentence || q.wrong || q.fr || q.question || q.prompt || q.char || q.statement || '', q.correct || q.answer || q.zh || ''].join('|');

// Shared mistake list, kept in this browser.
function useMistakes() {
  const [items, setItems] = useState(() => loadJson(MISTAKES_KEY, []));
  const onResult = useCallback((ex, score) => {
    if (!ex || ex.type === 'open-answer' || ex.type === 'dnd-fill') return;
    const key = exerciseKey(ex);
    setItems(prev => {
      const rest = prev.filter(q => exerciseKey(q) !== key);
      const next = score >= 1 ? rest : [{ ...ex, missedAt: Date.now() }, ...rest].slice(0, 80);
      saveJson(MISTAKES_KEY, next);
      return next;
    });
  }, []);
  const clear = useCallback(() => { setItems([]); saveJson(MISTAKES_KEY, []); }, []);
  return { items, onResult, clear };
}

const TABS = [
  { id: 'final', label: 'Examen final', en: 'Final exam' },
  { id: 'exam', label: 'Partiel (oct.)', en: 'Midterm format' },
  { id: 'train', label: 'Entraînement', en: 'Practice' },
  { id: 'hanzi', label: '汉字 à tracer', en: 'Characters' },
  { id: 'mistakes', label: 'Mes erreurs', en: 'My mistakes' },
  { id: 'program', label: 'Programme', en: 'Syllabus' },
];

export default function ExamPrepView({ data }) {
  const [tab, setTab] = useState('final');
  const [trainTopic, setTrainTopic] = useState(null);
  const mistakes = useMistakes();
  const openTopic = (id) => { setTrainTopic(id); setTab('train'); };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysLeft = Math.round((EXAM_DATE - today) / 86400000);

  return (
    <div>
      <div className="mb-6">
        <p className="text-xs font-semibold text-primary uppercase tracking-wider mb-1">
          {daysLeft >= 0 ? 'Examen — semaines 1 à 5 · 1 heure' : `期末考试 · Fin de semestre — ${data.lessons.length} leçons`}
        </p>
        <h2 className="text-2xl font-semibold">{daysLeft >= 0 ? 'Préparation à l\'examen du 14 octobre' : 'Révisions & examen final'}</h2>
        <p className="text-sm text-muted/70 italic">{daysLeft >= 0 ? 'Preparing for the 14 October exam' : 'Revision & final exam'}</p>
        <p className="text-sm text-muted">
          Leçons L01 à L{String(data.lessons.length).padStart(2, '0')} et les {HANZI.length} caractères à savoir écrire
          {daysLeft >= 0 && <> ·{' '}
            <span className={`font-semibold ${daysLeft <= 3 ? 'text-primary' : 'text-accent'}`}>
              {daysLeft > 0 ? `J-${daysLeft}` : 'c\'est aujourd\'hui !'}
            </span></>}
          {daysLeft < 0 && ' · l\'examen final blanc suit le format présenté en cours'}
        </p>
        <p className="text-sm text-muted/70 italic">
          Lessons L01 to L{String(data.lessons.length).padStart(2, '0')} and the {HANZI.length} characters to write
          {daysLeft < 0 && ' · the mock final follows the format shown in class'}
        </p>
      </div>

      <div className="flex gap-1 mb-6 border-b border-border pb-px overflow-x-auto">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap transition-colors ${
              tab === t.id
                ? 'bg-surface-alt text-accent border border-border border-b-transparent -mb-px'
                : 'text-muted hover:text-primary'
            }`}>
            {t.label}{t.en && <span className="block text-[10px] font-normal opacity-70 italic">{t.en}</span>}
            {t.id === 'mistakes' && mistakes.items.length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-primary text-white text-[10px] tabular-nums">{mistakes.items.length}</span>
            )}
          </button>
        ))}
      </div>

      {tab === 'final' && <FinalExamTab onResult={mistakes.onResult} onTopic={openTopic} />}
      {tab === 'exam' && <MockExamTab lessons={data.lessons} onResult={mistakes.onResult} />}
      {tab === 'train' && <TrainingTab key={trainTopic || 'none'} initialTopic={trainTopic} lessons={data.lessons} onResult={mistakes.onResult} />}
      {tab === 'hanzi' && <HanziStudio onResult={mistakes.onResult} />}
      {tab === 'mistakes' && <MistakesTab mistakes={mistakes} />}
      {tab === 'program' && <ProgramTab lessons={data.lessons} />}
    </div>
  );
}

// ---------- Examen final (format donné en cours) ----------

const NEW_TOPICS = ['bei', 'dede', 'ba', 'chule'];

function FinalExamTab({ onResult, onTopic }) {
  const [mode, setMode] = useState(null); // null | 'exam' | drill id
  const [runId, setRunId] = useState(0);
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState(() => loadJson(FINAL_HISTORY_KEY, []));
  const build = useCallback(() => (mode === 'exam' ? finalExam() : finalDrill(mode)), [mode]);

  const start = (m) => { setMode(m); setRunId(r => r + 1); setRunning(m === 'exam'); };
  const onFinish = useCallback((summary) => {
    setRunning(false);
    if (mode !== 'exam' || summary.score === null) return;
    setHistory(prev => {
      const next = [{ at: Date.now(), score: Math.round(summary.score * 2) / 2, rounds: summary.rounds.map(r => Math.round((r.total ? r.correct / r.total : 0) * 100)) }, ...prev].slice(0, 20);
      saveJson(FINAL_HISTORY_KEY, next);
      return next;
    });
  }, [mode]);

  if (mode) {
    const drill = FINAL_DRILLS.find(d => d.id === mode);
    return (
      <div>
        {mode === 'exam' && <ExamTimer key={`ftimer-${runId}`} minutes={60} running={running} />}
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => { setMode(null); setRunning(false); }} className="text-sm text-accent hover:underline">&larr; Examen final</button>
          <p className="text-sm font-medium hanzi-display">{mode === 'exam' ? '期末考试 — sujet blanc' : `${drill.zh} · ${drill.fr}`}</p>
          <button onClick={() => start(mode)} className="text-sm text-accent hover:underline">{mode === 'exam' ? 'Nouveau sujet ↻' : 'Nouvelle série ↻'}</button>
        </div>
        <LessonExercises key={`final-${mode}-${runId}`} buildSession={build} onResult={onResult} onFinish={onFinish} />
      </div>
    );
  }

  const best = history.length ? Math.max(...history.map(h => h.score)) : null;
  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="bg-surface-alt border border-border rounded-2xl p-6">
        <p className="text-xs font-semibold text-primary uppercase tracking-wider mb-1">期末考试 · Test de fin de semestre · 30 %</p>
        <h3 className="font-semibold text-lg mb-1">Sujet blanc au format de l'examen final</h3>
        <p className="text-sm text-muted/70 italic mb-3">Mock paper in the final-exam format</p>
        <p className="text-sm text-muted mb-1">Cinq sections, 20 points, comme sur la diapositive « 期末考试 » du cours. Toutes les leçons (L01 à L15) ; les phrases sont tirées au hasard d'une banque inspirée du vocabulaire du semestre.</p>
        <p className="text-sm text-muted/70 italic mb-4">Five sections, 20 points, as on the 期末考试 slide from class. All lessons (L01 to L15); sentences are drawn at random from a bank built on the term's vocabulary.</p>
        <table className="w-full text-sm mb-4">
          <thead>
            <tr className="text-xs text-muted uppercase tracking-wider">
              <th className="text-left font-semibold pb-1" colSpan={2}>Section</th>
              <th className="text-right font-semibold pb-1">Format</th>
              <th className="text-right font-semibold pb-1">Points</th>
            </tr>
          </thead>
          <tbody>
            {FINAL_FORMAT.map((f, i) => (
              <tr key={f.zh} className="border-t border-border/60">
                <td className="py-2 pr-2 text-muted tabular-nums align-top">{i + 1}</td>
                <td className="py-2 pr-3"><span className="font-medium hanzi-display">{f.zh}</span><span className="block text-xs text-muted">{f.fr}</span><span className="block text-xs text-muted/70 italic">{f.en}</span></td>
                <td className="py-2 text-right text-xs align-top whitespace-nowrap">{f.n}<span className="block text-muted/70 italic">{f.n_en}</span></td>
                <td className="py-2 text-right tabular-nums align-top font-medium">{f.pts}</td>
              </tr>
            ))}
            <tr className="border-t border-border">
              <td colSpan={3} className="py-2 text-right text-xs text-muted uppercase tracking-wider">Total</td>
              <td className="py-2 text-right tabular-nums font-semibold">20</td>
            </tr>
          </tbody>
        </table>
        <p className="text-xs text-muted mb-4">La durée de l'épreuve n'est pas indiquée sur les diapositives : le chronomètre propose 60 minutes, comme au partiel.<br /><span className="italic opacity-70">The slides don't give the duration: the timer is set to 60 minutes, as for the midterm.</span></p>
        <button onClick={() => start('exam')}
          className="w-full py-3 bg-accent text-white rounded-xl font-medium hover:bg-accent/90 transition-colors">
          Commencer un sujet (60 min) · Start a paper
        </button>
      </div>

      <div className="bg-surface-alt border border-border rounded-2xl p-5">
        <h3 className="font-semibold mb-1 text-sm">S'entraîner section par section <span className="font-normal text-muted italic opacity-70">· Practise one section at a time</span></h3>
        <p className="text-xs text-muted mb-3">Sans chronomètre ; les erreurs vont dans « Mes erreurs ». <span className="italic opacity-70">No timer; mistakes go to "My mistakes".</span></p>
        <div className="grid gap-2 sm:grid-cols-5">
          {FINAL_DRILLS.map((d, i) => (
            <button key={d.id} onClick={() => start(d.id)}
              className="rounded-xl border border-border bg-white/60 p-3 text-left hover:border-accent/50 hover:shadow-sm transition-all">
              <span className="block text-xs text-muted tabular-nums">{i + 1}</span>
              <span className="block font-medium hanzi-display">{d.zh}</span>
              <span className="block text-xs text-muted">{d.fr}</span>
              <span className="block text-xs text-muted/70 italic">{d.en}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="bg-surface-alt border border-border rounded-2xl p-5">
        <h3 className="font-semibold mb-1 text-sm">Grammaire des dernières semaines <span className="font-normal text-muted italic opacity-70">· Latest grammar</span></h3>
        <p className="text-xs text-muted mb-3">Semaines 12 à 15 : 被 et 越…越, 的/地/得, 把, 除了, pronoms indéfinis. <span className="italic opacity-70">Weeks 12 to 15.</span></p>
        <div className="grid gap-2 sm:grid-cols-2">
          {TOPICS.filter(t => NEW_TOPICS.includes(t.id)).map(t => (
            <button key={t.id} onClick={() => onTopic(t.id)}
              className="rounded-xl border border-border bg-white/60 p-3 text-left hover:border-accent/50 hover:shadow-sm transition-all flex items-center gap-3">
              <span className="w-9 h-9 shrink-0 rounded-lg bg-accent/10 text-accent hanzi-display text-lg font-semibold flex items-center justify-center">{t.badge}</span>
              <span className="min-w-0">
                <span className="block font-medium hanzi-display text-sm">{t.title}</span>
                {t.desc_en && <span className="block text-xs text-muted/70 italic">{t.desc_en}</span>}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="bg-surface-alt border border-border rounded-2xl p-5">
        <h3 className="font-semibold mb-1 text-sm">Mots de liaison — section 4 <span className="font-normal text-muted italic opacity-70">· Connectors for section 4</span></h3>
        <p className="text-xs text-muted mb-3">La liste distribuée pour l'examen. <span className="italic opacity-70">The list handed out for the exam.</span></p>
        <ul className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
          {CONNECTORS.map(c => (
            <li key={c.id} className="text-sm flex gap-2">
              <span className="text-xs text-muted w-24 shrink-0 pt-0.5">{c.group}</span>
              <span className="min-w-0"><span className="hanzi-display font-medium">{c.label}</span> <span className="text-muted text-xs">{c.fr}</span> <span className="text-muted/70 italic text-xs">· {c.en}</span></span>
            </li>
          ))}
        </ul>
      </div>

      {history.length > 0 && (
        <div className="bg-surface-alt border border-border rounded-2xl p-5">
          <h3 className="font-semibold mb-2 text-sm">Mes sujets blancs <span className="font-normal text-muted italic opacity-70">· My mock finals</span>{best !== null && <span className="font-normal text-muted"> · meilleure note {best} / 20</span>}</h3>
          <ul className="space-y-1.5">
            {history.slice(0, 8).map(h => (
              <li key={h.at} className="flex items-center gap-3 text-sm">
                <span className="text-muted w-24 shrink-0 tabular-nums">{new Date(h.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} {new Date(h.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                <span className="flex-1 bg-border rounded-full h-1.5"><span className={`block h-1.5 rounded-full ${h.score >= 16 ? 'bg-success' : h.score >= 10 ? 'bg-accent' : 'bg-primary'}`} style={{ width: `${(h.score / 20) * 100}%` }} /></span>
                <span className="font-semibold tabular-nums w-14 text-right">{h.score} / 20</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted mt-2">Dernier sujet, par section : {history[0].rounds.map((r, i) => `${FINAL_FORMAT[i]?.zh ?? i + 1} ${r} %`).join(' · ')}</p>
        </div>
      )}

      <div className="bg-surface-alt border border-border rounded-2xl p-5">
        <h3 className="font-semibold mb-2 text-sm">Calcul de la note finale <span className="font-normal text-muted italic opacity-70">· How the final grade is made</span></h3>
        <ul className="space-y-1.5">
          {FINAL_WEIGHTS.map(w => (
            <li key={w.zh} className="flex items-center gap-3 text-sm">
              <span className="w-28 shrink-0 hanzi-display">{w.zh}</span>
              <span className="flex-1 min-w-0 text-muted">{w.fr} <span className="italic opacity-70">· {w.en}</span></span>
              <span className="font-semibold tabular-nums">{w.pct} %</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ---------- Examen blanc ----------

const EXAM_SECTIONS = [
  ['完成句子', 'Remettre les mots dans l\'ordre', 5, 4, 'Put the words in order'],
  ['用汉字填空', 'Écrire le caractère dans la phrase, d\'après le pinyin', 5, 4, 'Write the character in the sentence, from its pinyin'],
  ['选词填空', 'Placer cinq mots dans cinq phrases', 5, 4, 'Place five words in five sentences'],
  ['Grammaire', 'Toutes les leçons', 10, 8, 'Grammar — all lessons'],
];

function formatClock(sec) {
  const m = Math.floor(Math.abs(sec) / 60);
  const s = Math.abs(sec) % 60;
  return `${sec < 0 ? '+' : ''}${m}:${String(s).padStart(2, '0')}`;
}

function ExamTimer({ minutes, running }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(() => setElapsed(e => e + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  const left = minutes * 60 - elapsed;
  const pct = Math.min(100, (elapsed / (minutes * 60)) * 100);
  return (
    <div className="sticky top-[env(safe-area-inset-top,0px)] z-10 bg-surface/95 backdrop-blur py-2 mb-3">
      <div className="flex items-center justify-between text-sm mb-1">
        <span className="text-muted">{running ? 'Temps restant' : 'Temps utilisé'}</span>
        <span className={`font-semibold tabular-nums ${left < 0 ? 'text-primary' : left < 300 ? 'text-warning' : 'text-ink'}`}>
          {running ? formatClock(left) : formatClock(elapsed)}
          {left < 0 && running && ' (dépassé)'}
        </span>
      </div>
      <div className="w-full bg-border rounded-full h-1">
        <div className={`h-1 rounded-full ${left < 300 ? 'bg-primary' : 'bg-accent'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function MockExamTab({ lessons, onResult }) {
  const [runId, setRunId] = useState(0);
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState(() => loadJson(HISTORY_KEY, []));
  const build = useCallback(() => mockExam(lessons), [lessons]);

  const start = () => { setRunId(r => r + 1); setRunning(true); };
  const onFinish = useCallback((summary) => {
    setRunning(false);
    if (summary.score === null) return;
    setHistory(prev => {
      const next = [{ at: Date.now(), score: Math.round(summary.score * 2) / 2, rounds: summary.rounds.map(r => Math.round((r.total ? r.correct / r.total : 0) * 100)) }, ...prev].slice(0, 20);
      saveJson(HISTORY_KEY, next);
      return next;
    });
  }, []);

  if (runId === 0) {
    return (
      <div className="max-w-lg mx-auto space-y-4">
        <div className="bg-surface-alt border border-border rounded-2xl p-6">
          <h3 className="font-semibold mb-1">Sujet blanc — format du partiel du 14 octobre</h3>
          <p className="text-sm text-muted mb-1">1 heure, 4 sections, 25 questions, comme le vrai sujet. Le chronomètre démarre avec le sujet ; chaque sujet est tiré au hasard dans toute la banque.</p>
          <p className="text-sm text-muted/70 italic mb-4">1 hour, 4 sections, 25 questions, like the real paper. The timer starts with the paper; each paper is drawn at random from the whole bank.</p>
          <table className="w-full text-sm mb-5">
            <thead>
              <tr className="text-xs text-muted uppercase tracking-wider">
                <th className="text-left font-semibold pb-1" colSpan={2}>Section</th>
                <th className="text-right font-semibold pb-1">Questions</th>
                <th className="text-right font-semibold pb-1">Points</th>
              </tr>
            </thead>
            <tbody>
              {EXAM_SECTIONS.map(([name, desc, n, pts, descEn], i) => (
                <tr key={name} className="border-t border-border/60">
                  <td className="py-2 pr-2 text-muted tabular-nums align-top">{i + 1}</td>
                  <td className="py-2 pr-3"><span className="font-medium hanzi-display">{name}</span><span className="block text-xs text-muted">{desc}</span><span className="block text-xs text-muted/70 italic">{descEn}</span></td>
                  <td className="py-2 text-right tabular-nums align-top">{n}</td>
                  <td className="py-2 text-right tabular-nums align-top font-medium">{pts}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-muted mb-4">Le barème réel n'est pas connu : les points suivent ici le nombre de questions.<br /><span className="italic opacity-70">The real marking scheme isn't known: points here follow the number of questions.</span></p>
          <button onClick={start}
            className="w-full py-3 bg-accent text-white rounded-xl font-medium hover:bg-accent/90 transition-colors">
            Commencer un sujet (60 min) · Start a paper
          </button>
        </div>
        {history.length > 0 && (
          <div className="bg-surface-alt border border-border rounded-2xl p-5">
            <h3 className="font-semibold mb-2 text-sm">Mes sujets blancs <span className="font-normal text-muted italic opacity-70">· My mock exams</span></h3>
            <ul className="space-y-1.5">
              {history.slice(0, 8).map(h => (
                <li key={h.at} className="flex items-center gap-3 text-sm">
                  <span className="text-muted w-24 shrink-0 tabular-nums">{new Date(h.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} {new Date(h.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                  <span className="flex-1 bg-border rounded-full h-1.5"><span className={`block h-1.5 rounded-full ${h.score >= 16 ? 'bg-success' : h.score >= 10 ? 'bg-accent' : 'bg-primary'}`} style={{ width: `${(h.score / 20) * 100}%` }} /></span>
                  <span className="font-semibold tabular-nums w-14 text-right">{h.score} / 20</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted mt-2">Détail par section du dernier sujet : {history[0].rounds.map((r, i) => `${EXAM_SECTIONS[i]?.[0] ?? i + 1} ${r} %`).join(' · ')}</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <ExamTimer key={`timer-${runId}`} minutes={60} running={running} />
      <div className="flex justify-end mb-3">
        <button onClick={start} className="text-sm text-accent hover:underline">Nouveau sujet ↻</button>
      </div>
      <LessonExercises key={`exam-${runId}`} buildSession={build} onResult={onResult} onFinish={onFinish} />
    </div>
  );
}

// ---------- Entraînement par thème ----------

function TrainingTab({ lessons, onResult, initialTopic = null }) {
  const [topic, setTopic] = useState(initialTopic);
  const [runId, setRunId] = useState(0);
  const build = useCallback(() => topicSession(topic, lessons), [topic, lessons]);

  if (topic) {
    const meta = TOPICS.find(t => t.id === topic) || { title: 'Tout mélanger' };
    return (
      <div>
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => setTopic(null)} className="text-sm text-accent hover:underline">&larr; Thèmes</button>
          <p className="text-sm font-medium hanzi-display">{meta.title}</p>
          <button onClick={() => setRunId(r => r + 1)} className="text-sm text-accent hover:underline">Nouvelle série ↻</button>
        </div>
        <LessonExercises key={`${topic}-${runId}`} buildSession={build} onResult={onResult} />
      </div>
    );
  }

  return (
    <div>
      <button onClick={() => setTopic('mix')}
        className="w-full mb-4 bg-ink text-white rounded-2xl p-4 text-left hover:opacity-90 transition-opacity">
        <p className="font-semibold">Tout mélanger <span className="font-normal opacity-70 italic">· Mix everything</span></p>
        <p className="text-sm opacity-80">25 exercices tirés de tous les thèmes · <span className="italic">25 exercises from every topic</span></p>
      </button>
      <div className="grid gap-3 sm:grid-cols-2">
        {TOPICS.map(t => (
          <button key={t.id} onClick={() => setTopic(t.id)}
            className="bg-surface-alt border border-border rounded-xl p-4 text-left hover:border-accent/40 hover:shadow-sm transition-all flex items-center gap-3">
            <span className="w-10 h-10 shrink-0 rounded-lg bg-accent/10 text-accent hanzi-display text-xl font-semibold flex items-center justify-center">{t.badge}</span>
            <span className="flex-1 min-w-0">
              <span className="block font-medium hanzi-display">{t.title}</span>
              {t.title_en && t.title_en !== t.title && <span className="block text-xs text-muted/70 italic">{t.title_en}</span>}
              <span className="block text-xs text-muted">{t.desc}</span>
              {t.desc_en && <span className="block text-xs text-muted/70 italic">{t.desc_en}</span>}
            </span>
            {t.tag && <span className="text-[10px] font-semibold uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded-full shrink-0">{t.tag}</span>}
            {t.exam && <span className="text-[10px] font-semibold uppercase tracking-wider text-accent bg-accent/10 px-2 py-0.5 rounded-full shrink-0">Examen</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- Mes erreurs ----------

const TYPE_LABELS = {
  'fill-mcq': 'Choix', 'grammar-mcq': 'Grammaire', 'error-correction': 'Correction', order: 'Ordre des mots',
  'hanzi-write': '汉字', translate: 'Traduction', 'reading-mcq': 'Lecture', 'vocab-mcq': 'Vocabulaire', 'true-false': 'Vrai/faux',
  connect: 'Connecteurs',
};

function MistakesTab({ mistakes }) {
  const [runId, setRunId] = useState(0);
  const snapshot = useRef([]);
  const build = useCallback(() => mistakesSession(snapshot.current), [runId]); // eslint-disable-line react-hooks/exhaustive-deps
  const { items } = mistakes;

  if (runId > 0) {
    return (
      <div>
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => setRunId(0)} className="text-sm text-accent hover:underline">&larr; Mes erreurs</button>
          <p className="text-sm text-muted">Une bonne réponse retire l'exercice de la liste. <span className="italic opacity-70">A correct answer removes it from the list.</span></p>
        </div>
        <LessonExercises key={`mist-${runId}`} buildSession={build} onResult={mistakes.onResult} />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-12 text-muted">
        <p className="text-lg font-medium text-ink mb-1">Aucune erreur enregistrée</p>
        <p className="text-sm italic opacity-70 mb-2">No mistakes recorded yet</p>
        <p className="text-sm">Chaque exercice raté dans l'examen blanc, l'entraînement ou la dictée arrive ici, pour être refait.</p>
        <p className="text-sm italic opacity-70">Every exercise you miss in the mock exam, practice or dictation lands here so you can redo it.</p>
      </div>
    );
  }

  const counts = items.reduce((acc, q) => { acc[q.type] = (acc[q.type] || 0) + 1; return acc; }, {});
  return (
    <div className="max-w-lg mx-auto">
      <div className="bg-surface-alt border border-border rounded-2xl p-5 mb-4">
        <p className="text-3xl font-semibold tabular-nums">{items.length}</p>
        <p className="text-sm text-muted mb-3">exercice{items.length > 1 ? 's' : ''} à revoir · <span className="italic opacity-70">to review</span></p>
        <div className="flex flex-wrap gap-1.5 mb-4">
          {Object.entries(counts).map(([type, n]) => (
            <span key={type} className="text-xs px-2 py-1 rounded-full bg-border/60 hanzi-display">{TYPE_LABELS[type] || type} · {n}</span>
          ))}
        </div>
        <button onClick={() => { snapshot.current = shuffle(items); setRunId(r => r + 1); }}
          className="w-full py-3 bg-accent text-white rounded-xl font-medium hover:bg-accent/90 transition-colors">
          Refaire mes erreurs {items.length > 20 ? '(20 au hasard)' : ''} · Redo my mistakes
        </button>
        <button onClick={mistakes.clear} className="w-full mt-2 py-2 text-sm text-muted hover:text-primary">Vider la liste · Clear the list</button>
      </div>
      <ul className="space-y-1.5">
        {items.slice(0, 12).map(q => (
          <li key={exerciseKey(q)} className="text-sm bg-surface-alt border border-border rounded-lg px-3 py-2 flex gap-2">
            <span className="text-xs text-muted w-24 shrink-0">{TYPE_LABELS[q.type] || q.type}</span>
            <span className="hanzi-display truncate">{q.sentence || q.wrong || q.fr || q.question || (q.pattern && `${q.pattern} — ${q.correct}`) || (q.char && `${q.word} (${q.char})`) || q.statement || q.prompt}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Programme (checklist) ----------

function Hsk3List({ lessons }) {
  const [open, setOpen] = useState(false);
  const known = new Set(lessons.flatMap(l => l.vocab.map(v => v.word)));
  const words = HSK3.flatMap(p => p.groups.flat());
  const seen = words.filter(w => w.split(/\.\.\.|…/).every(part => known.has(part))).length;
  return (
    <section className="mt-8">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between bg-surface-alt border border-border rounded-xl px-4 py-3 text-left hover:border-accent/40">
        <span>
          <span className="block font-semibold text-sm hanzi-display">HSK 3 — 600 mots · liste du cours</span>
          <span className="block text-xs text-muted">{seen} déjà vus dans les leçons · <span className="italic opacity-70">{seen} already met in the lessons · official HSK 3 list from class</span></span>
        </span>
        <span className="text-accent text-sm">{open ? 'Fermer' : 'Ouvrir'}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-4">
          <p className="text-xs text-muted">Touchez un mot pour sa traduction. En vert : mots déjà vus dans une leçon. <span className="italic opacity-70">Tap a word for its meaning. Green: words already met in a lesson.</span></p>
          {HSK3.map(p => (
            <div key={p.zh}>
              <p className="text-xs font-semibold text-accent uppercase tracking-wider mb-1.5"><span className="hanzi-display">{p.zh}</span> · {p.fr} <span className="normal-case font-normal text-muted italic opacity-70">· {p.en}</span> · {p.groups.flat().length}</p>
              <div className="space-y-1.5">
                {p.groups.map((g, gi) => (
                  <div key={gi} className="flex flex-wrap gap-1.5">
                    {g.map(w => {
                      const k = w.split(/\.\.\.|…/).every(part => known.has(part));
                      return (
                        <span key={w} className={`px-2 py-0.5 rounded-md border text-base hanzi-display ${k ? 'border-success/40 bg-success/5' : 'border-border bg-white/60'}`}>
                          <Zh text={w.replace('...', '…')} />
                        </span>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function ProgramTab({ lessons }) {
  const [checked, setChecked] = useState(() => loadJson(CHECK_KEY, {}));
  const [open, setOpen] = useState(null);
  const total = lessons.reduce((s, l) => s + l.grammar.length, 0);
  const done = Object.values(checked).filter(Boolean).length;

  const toggle = (key) => {
    setChecked(prev => {
      const next = { ...prev, [key]: !prev[key] };
      saveJson(CHECK_KEY, next);
      return next;
    });
  };

  return (
    <div>
      <div className="mb-4">
        <div className="flex justify-between text-sm mb-1">
          <span className="text-muted">Points de grammaire maîtrisés · <span className="italic opacity-70">Grammar points mastered</span></span>
          <span className="font-medium tabular-nums">{done} / {total}</span>
        </div>
        <div className="w-full bg-border rounded-full h-1.5">
          <div className="bg-success h-1.5 rounded-full transition-all" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
        </div>
      </div>
      <div className="space-y-5">
        {lessons.map(l => (
          <section key={l.id}>
            <p className="text-xs font-semibold text-accent uppercase tracking-wider mb-2">Semaine {l.week} — {l.title_fr}{l.title_en && <span className="normal-case font-normal text-muted italic opacity-70"> · {l.title_en}</span>}</p>
            <ul className="space-y-1">
              {l.grammar.map((g, i) => {
                const key = `${l.id}-${i}`;
                const isOpen = open === key;
                return (
                  <li key={key} className="bg-surface-alt border border-border rounded-lg">
                    <div className="flex items-center gap-3 px-3 py-2">
                      <input id={`chk-${key}`} type="checkbox" checked={!!checked[key]} onChange={() => toggle(key)}
                        className="w-4 h-4 accent-green-600" />
                      <label htmlFor={`chk-${key}`} className={`flex-1 text-sm ${checked[key] ? 'text-muted line-through' : ''}`}>{g.pattern}</label>
                      <button onClick={() => setOpen(isOpen ? null : key)} className="text-xs text-accent hover:underline shrink-0">
                        {isOpen ? 'Fermer' : 'Revoir'}
                      </button>
                    </div>
                    {isOpen && (
                      <div className="px-3 pb-3 text-sm border-t border-border/50 pt-2">
                        <p className="text-muted"><Zh text={g.explanation_fr} pinyin={false} /></p>
                        {g.explanation_en && <p className="text-muted/70 italic mt-1"><Zh text={g.explanation_en} pinyin={false} /></p>}
                        {g.examples?.[0] && (
                          <p className="mt-2 hanzi-display"><Zh text={g.examples[0].zh} /> <span className="text-xs text-muted">— {g.examples[0].fr}{g.examples[0].en && <span className="italic opacity-70"> / {g.examples[0].en}</span>}</span></p>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <Hsk3List lessons={lessons} />
    </div>
  );
}
