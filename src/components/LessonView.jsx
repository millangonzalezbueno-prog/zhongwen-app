import { useState, useMemo } from 'react';
import LessonReader from './LessonReader';
import LessonExercises from './LessonExercises';
import Zh from './Zh';
import HanziStudio from './HanziStudio';
import { HANZI } from '../data/examPrep';

const TABS = [
  { id: 'lecture', label: 'Lecture' },
  { id: 'vocab', label: 'Vocabulaire' },
  { id: 'grammar', label: 'Grammaire' },
  { id: 'hanzi', label: '汉字' },
  { id: 'exercices', label: 'Exercices' },
];

export default function LessonView({ lesson, appData, onCharClick }) {
  const [tab, setTab] = useState('lecture');
  // Characters from this week's orange 汉字 slides and 我会写 list.
  const hanzi = useMemo(() => (lesson.hanzi || []).map(ch => HANZI.find(h => h.char === ch)).filter(Boolean), [lesson]);
  const tabs = TABS.filter(t => t.id !== 'hanzi' || hanzi.length > 0);

  return (
    <div>
      <div className="mb-6">
        <p className="text-xs font-semibold text-accent uppercase tracking-wider mb-1">
          Semaine {lesson.week} — {lesson.theme}
        </p>
        <h2 className="text-2xl font-semibold">{lesson.title_fr}</h2>
        {lesson.title_en && lesson.title_en !== lesson.title_fr && (
          <p className="text-sm text-muted italic">{lesson.title_en}</p>
        )}
      </div>

      <div className="flex gap-1 mb-6 border-b border-border pb-px overflow-x-auto">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg whitespace-nowrap transition-colors ${
              tab === t.id
                ? 'bg-surface-alt text-accent border border-border border-b-transparent -mb-px'
                : 'text-muted hover:text-primary'
            }`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'lecture' && (
        <LessonReader lesson={lesson} appData={appData} />
      )}

      {tab === 'vocab' && (
        <VocabTab lesson={lesson} onCharClick={onCharClick} />
      )}

      {tab === 'grammar' && (
        <GrammarTab lesson={lesson} />
      )}

      {tab === 'hanzi' && hanzi.length > 0 && (
        <HanziStudio chars={hanzi} grouped={false} />
      )}

      {tab === 'exercices' && (
        <LessonExercises lesson={lesson} />
      )}
    </div>
  );
}

const LOCATIVES = ['左','右','前','后','里','外','上','下','旁边','中间','附近','东','南','西','北','对面'];
const CATEGORY_LABELS = {
  locatif: 'Locatifs', vocabulaire: 'Vocabulaire', classificateur: 'Classificateurs', moment: 'Moments', calendrier: 'Calendrier',
  adverbe: 'Adverbes & adjectifs', vocab: 'Vocab', temps: 'Temps', météo: 'Météo', grammaire: 'Grammaire', voyage: 'Voyage',
  vêtement: 'Vêtements', vêtements: 'Vêtements', cinéma: 'Cinéma', connecteur: 'Connecteurs', fête: 'Fêtes', révision: 'Révision',
  verbe: 'Verbes', achats: 'Achats', couleurs: 'Couleurs', fruits: 'Fruits', maison: 'Maison (HSK3)', sport: 'Sport (HSK3)',
  transport: 'Transports', études: 'Études', aspect: 'Aspects', degré: 'Degré', trajet: 'Trajets', repas: 'Repas & famille', nature: 'Nature (HSK3)',
  actions: 'Actions', culture: 'Culture & 汉字', description: 'Description', voyage: 'Voyage', résultatif: 'Résultatifs', '动物': 'Animaux (HSK3)', fêtes: 'Fêtes', 'rendez-vous': 'Rendez-vous', '就/才': '就 / 才', Pangu: 'Légende de Pangu', '活动 HSK3': 'Activités (HSK3)', comparaison: 'Comparaison', âge: 'Âge & calendrier', prépositions: 'Prépositions', 'vie quotidienne': 'Vie quotidienne (HSK3)', texte: 'Texte', '又…又': '又…又', '新闻': 'Actualités', santé: 'Santé', 'émotions HSK3': 'Émotions (HSK3)',
  '的地得': '的 / 地 / 得', '旅游 HSK3': 'Voyage (HSK3)', '生日': 'Anniversaire', '把': 'Phrases en 把', directionnels: 'Directionnels',
  '除了': '除了 & divers', '食品 HSK3': 'Nourriture (HSK3)', lecture: 'Texte 骑马看“花”', '饺子': 'Raviolis', pronoms: 'Pronoms indéfinis',
  examen: 'Examen final', '人物 HSK3': 'Les gens (HSK3)',
  '被': 'Passif 被', '重叠': 'Redoublement', '离合词': 'Verbes sécables', '汉字': 'Caractères',
};
const getCategory = (v) => {
  if (v.category) return v.category;
  if (v.forms || LOCATIVES.includes(v.word)) return 'locatif';
  if (v.type) return v.type;
  return 'vocabulaire';
};

function VocabTab({ lesson, onCharClick }) {
  const [flipped, setFlipped] = useState(new Set());
  const [filter, setFilter] = useState('all');

  const categories = useMemo(() => {
    const cats = [];
    const seen = new Set();
    for (const v of lesson.vocab) {
      const cat = getCategory(v);
      if (!seen.has(cat)) { seen.add(cat); cats.push(cat); }
    }
    return cats;
  }, [lesson.vocab]);

  const coreCount = lesson.vocab.filter(v => v.core).length;
  const vocabFiltered = filter === 'all'
    ? lesson.vocab
    : filter === 'core'
      ? lesson.vocab.filter(v => v.core)
      : lesson.vocab.filter(v => getCategory(v) === filter);

  const toggle = (word) => {
    setFlipped(prev => {
      const next = new Set(prev);
      next.has(word) ? next.delete(word) : next.add(word);
      return next;
    });
  };

  const speak = (text) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    u.rate = 0.85;
    speechSynthesis.speak(u);
  };

  return (
    <div>
      <div className="flex gap-2 mb-4 flex-wrap">
        {[
          { id: 'all', label: `Tous (${lesson.vocab.length})` },
          ...(coreCount ? [{ id: 'core', label: `★ À connaître (${coreCount})` }] : []),
          ...categories.map(cat => ({
            id: cat,
            label: `${CATEGORY_LABELS[cat] || cat} (${lesson.vocab.filter(v => getCategory(v) === cat).length})`,
          })),
        ].map(f => (
          <button key={f.id} onClick={() => setFilter(f.id)}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
              filter === f.id ? 'bg-accent text-white' : 'bg-border/50 text-muted hover:bg-border'
            }`}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {vocabFiltered.map(v => {
          const isFlipped = flipped.has(v.word);
          return (
            <div key={v.word} role="button" tabIndex={0} aria-expanded={isFlipped}
              onClick={() => toggle(v.word)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(v.word); } }}
              className="bg-surface-alt border border-border rounded-xl p-4 text-left hover:shadow-sm transition-all group cursor-pointer">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <p className="text-xl hanzi-display font-medium mb-1"
                    onClick={(e) => { e.stopPropagation(); onCharClick?.(v.word[0]); }}>
                    {v.word}
                  </p>
                  {isFlipped ? (
                    <>
                      <p className="text-accent text-sm font-medium">{v.pinyin}</p>
                      <p className="text-sm text-muted mt-0.5">{v.gloss_fr}</p>
                      {v.gloss_en && <p className="text-sm text-muted/70 mt-0.5 italic">{v.gloss_en}</p>}
                      {v.forms && <p className="text-xs text-muted mt-1 italic">{v.forms}</p>}
                      {v.example && (
                        <p className="text-xs text-muted mt-2 border-t border-border/50 pt-2 leading-relaxed hanzi-display">
                          <Zh text={v.example} />
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-muted">Tap to reveal</p>
                  )}
                </div>
                <button onClick={(e) => { e.stopPropagation(); speak(v.word); }}
                  className="text-muted hover:text-accent transition-colors shrink-0 mt-1"
                  title="Écouter">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                </button>
              </div>
              {v.core && (
                <span title="Liste « 我认识下面的这些生词 » du cours" className="inline-block mt-2 mr-1 text-xs px-1.5 py-0.5 rounded-full font-medium bg-warning/15 text-warning">★ à connaître</span>
              )}
              {v.hsk && (
                <span className={`inline-block mt-2 text-xs px-1.5 py-0.5 rounded-full font-medium ${
                  v.hsk <= 1 ? 'bg-a1/10 text-a1' : v.hsk <= 2 ? 'bg-a2/10 text-a2' : 'bg-b1/10 text-b1'
                }`}>HSK{v.hsk}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function GrammarTab({ lesson }) {
  const [expanded, setExpanded] = useState(new Set([0]));

  const toggle = (i) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });
  };

  return (
    <div className="space-y-3">
      {lesson.grammar.map((g, i) => (
        <div key={i} className="bg-surface-alt border border-border rounded-xl overflow-hidden">
          <button onClick={() => toggle(i)}
            className="w-full text-left p-4 flex items-center justify-between hover:bg-border/30 transition-colors">
            <span className="font-semibold text-sm">{g.pattern}</span>
            <span className="text-muted text-xs">{expanded.has(i) ? '−' : '+'}</span>
          </button>
          {expanded.has(i) && (
            <div className="px-4 pb-4 border-t border-border/50 pt-3">
              <p className="text-sm text-muted mb-2"><Zh text={g.explanation_fr} pinyin={false} /></p>
              {g.explanation_en && <p className="text-sm text-muted/70 mb-4 italic">{g.explanation_en}</p>}
              <div className="space-y-3">
                {g.examples.map((ex, j) => (
                  <div key={j} className="bg-accent/5 rounded-lg p-3">
                    <p className="text-base hanzi-display mb-1"><Zh text={ex.zh} pinyin={false} /></p>
                    <p className="text-xs text-accent">{ex.pinyin}</p>
                    <p className="text-xs text-muted mt-1">{ex.fr}</p>
                    {ex.en && <p className="text-xs text-muted/70 italic">{ex.en}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
