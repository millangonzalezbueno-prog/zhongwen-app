let _characters = null;
let _vocab = null;
let _grammar = null;
let _lessons = null;

const base = import.meta.env.BASE_URL;

// Revalidate data files on every load: the code and the JSON are deployed together, and a cached
// lessons.json would otherwise hide newly added lessons for a while after each update.
const getData = (file) => fetch(`${base}data/${file}`, { cache: 'no-cache' });

let _glossary = null;

export async function loadGlossary() {
  if (!_glossary) {
    try {
      const res = await getData('glossary.json');
      _glossary = await res.json();
    } catch {
      _glossary = {};
    }
  }
  return _glossary;
}

export async function loadCharacters() {
  if (!_characters) {
    const res = await getData('characters.json');
    _characters = await res.json();
  }
  return _characters;
}

export async function loadVocab() {
  if (!_vocab) {
    const res = await getData('vocab.json');
    _vocab = await res.json();
  }
  return _vocab;
}

export async function loadGrammar() {
  if (!_grammar) {
    const res = await getData('grammar.json');
    _grammar = await res.json();
  }
  return _grammar;
}

export function filterByTier(items, tiers) {
  const tierSet = new Set(tiers);
  return items.filter(item => tierSet.has(item.intro_tier || item.tier));
}

export function filterByTheme(items, theme) {
  return items.filter(item => {
    if (Array.isArray(item.themes)) return item.themes.includes(theme);
    return item.theme === theme;
  });
}

export function getNewAtB1(characters) {
  return characters.filter(c => c.new_at_B1);
}

export function getGapChars(characters) {
  return characters.filter(c => c.gap_char);
}

export async function loadLessons() {
  if (!_lessons) {
    const res = await getData('lessons.json');
    _lessons = await res.json();
  }
  return _lessons;
}
