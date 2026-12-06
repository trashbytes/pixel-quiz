/* global navigator, document */

// Translation strings for the UI. Add a language by adding another top-level key; every lookup falls
// back to English, so a partial translation never leaves a blank label on screen.
var I18N = {
  en: {
    'settings.title': 'Settings',
    'settings.save': 'Save',
    'settings.cancel': 'Cancel',
    'settings.note': 'Saved on this device.',
    'settings.open': 'Settings',
    'settings.preset.relaxed': 'Relaxed',
    'settings.preset.standard': 'Standard',
    'settings.preset.brutal': 'Brutal',
    'settings.secondsPerStep': 'Time per step',
    'settings.steps': 'Reveal steps',
    'settings.steps.hint': 'about {seconds} s until the image is fully revealed',
    'settings.startCoarseness': 'Start coarseness',
    'settings.coarseness.fine': 'Fine',
    'settings.coarseness.medium': 'Medium',
    'settings.coarseness.coarse': 'Coarse',
    'settings.countdown': 'Countdown before each image',
    'settings.off': 'Off',
    'settings.secondsShort': '{value} s',
    'settings.imageOrder': 'Image order',
    'settings.order.random': 'Random',
    'settings.order.inOrder': 'In order',
    'settings.wrongPenalty': 'Points lost on a wrong guess',
    'settings.penalty.rest': 'All left',
    'settings.penalty.one': '1',
    'settings.penalty.none': 'None',
    'settings.timeLimit': 'Time limit per image',
    'settings.language': 'Language',
    'settings.language.auto': 'Auto',
    'settings.language.hint': 'Auto follows the browser language (detected: {name}).',
    'home.chooseImages': 'Choose images',
    'home.start': 'Start game',
    'home.loading': 'Loading images ...',
    'home.error.tooFew': 'Please choose at least 5 images.',
    'home.error.none': 'Please choose 5 or more images.',
    'game.points': '{points} points',
    'game.pause.who': 'Who is it?',
    'game.pause.reveal': 'Reveal image',
    'game.pause.verdict': 'Guessed it right?',
    'game.pause.noIdea': 'No idea ...',
    'game.pause.next': 'Next image',
    'game.wrong': 'WRONG',
    'game.correct': 'CORRECT',
    'gameover.title': 'Congratulations!',
    'gameover.score': '{points} of {total} points!',
  },
  de: {
    'settings.title': 'Einstellungen',
    'settings.save': 'Speichern',
    'settings.cancel': 'Abbrechen',
    'settings.note': 'Auf diesem Gerät gespeichert.',
    'settings.open': 'Einstellungen',
    'settings.preset.relaxed': 'Entspannt',
    'settings.preset.standard': 'Standard',
    'settings.preset.brutal': 'Brutal',
    'settings.secondsPerStep': 'Zeit pro Stufe',
    'settings.steps': 'Aufdeck-Stufen',
    'settings.steps.hint': 'etwa {seconds} s, bis das Bild vollständig aufgelöst ist',
    'settings.startCoarseness': 'Verpixelung zu Beginn',
    'settings.coarseness.fine': 'Fein',
    'settings.coarseness.medium': 'Mittel',
    'settings.coarseness.coarse': 'Grob',
    'settings.countdown': 'Countdown vor jedem Bild',
    'settings.off': 'Aus',
    'settings.secondsShort': '{value} s',
    'settings.imageOrder': 'Bildreihenfolge',
    'settings.order.random': 'Zufällig',
    'settings.order.inOrder': 'Der Reihe nach',
    'settings.wrongPenalty': 'Punkteabzug bei falscher Antwort',
    'settings.penalty.rest': 'Rest',
    'settings.penalty.one': '1',
    'settings.penalty.none': 'Keine',
    'settings.timeLimit': 'Zeitlimit pro Bild',
    'settings.language': 'Sprache',
    'settings.language.auto': 'Auto',
    'settings.language.hint': 'Auto folgt der Browsersprache (erkannt: {name}).',
    'home.chooseImages': 'Bilder wählen',
    'home.start': 'Spiel starten',
    'home.loading': 'Bilder werden geladen ...',
    'home.error.tooFew': 'Bitte wähle mindestens 5 Bilder.',
    'home.error.none': 'Bitte wähle 5 oder mehr Bilder.',
    'game.points': '{points} Punkte',
    'game.pause.who': 'Wer ist das?',
    'game.pause.reveal': 'Bild aufdecken',
    'game.pause.verdict': 'Richtig geraten?',
    'game.pause.noIdea': 'Keine Ahnung ...',
    'game.pause.next': 'Nächstes Bild',
    'game.wrong': 'FALSCH',
    'game.correct': 'RICHTIG',
    'gameover.title': 'Glückwunsch!',
    'gameover.score': '{points} von {total} Punkten!',
  },
};

var FALLBACK_LANGUAGE = 'en';

// Resolves the UI language from the browser's preferred languages: the first one whose primary subtag
// (the part before the dash, so 'de-AT' and 'de-CH' both match) has a translation wins, otherwise the
// fallback applies.
function detect_language() {
  var candidates = [];
  if (navigator.languages && navigator.languages.length) {
    candidates = Array.prototype.slice.call(navigator.languages);
  } else if (navigator.language) {
    candidates = [navigator.language];
  }
  for (var i = 0; i < candidates.length; i++) {
    if (typeof candidates[i] !== 'string') {
      continue;
    }
    var primary = candidates[i].toLowerCase().split('-')[0];
    if (Object.prototype.hasOwnProperty.call(I18N, primary)) {
      return primary;
    }
  }
  return FALLBACK_LANGUAGE;
}

var LANGUAGE_KEY = 'pixel-quiz-language';

// Language names are endonyms on purpose: the picker shows every language in its own script so a
// visitor who cannot read the current UI language can still find theirs.
var LANGUAGE_NAMES = {
  en: 'English',
  de: 'Deutsch',
};

// The detected browser language stays the default; an explicit choice overrides it and is remembered
// separately from the game settings, because this file loads before app.js reads its settings object.
var detected_language = detect_language();

function supported_language(code) {
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(I18N, code) ? code : null;
}

function read_language_choice() {
  var stored = null;
  try {
    stored = localStorage.getItem(LANGUAGE_KEY);
  } catch (err) {
    stored = null;
  }
  return supported_language(stored) || 'auto';
}

var language_choice = read_language_choice();
var language = language_choice === 'auto' ? detected_language : language_choice;

// Switches the UI language for this session and remembers the choice; 'auto' hands control back to the
// browser's own preference.
function set_language(choice) {
  if (choice !== 'auto' && !supported_language(choice)) {
    return;
  }
  language_choice = choice;
  language = choice === 'auto' ? detected_language : choice;
  try {
    localStorage.setItem(LANGUAGE_KEY, choice);
  } catch (err) {
    // Storage can be unavailable; the choice still applies to this page view.
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = language;
  }
}

// Looks a key up in the active language, then in the fallback language, then returns the key itself so
// a missing string is visible in development instead of rendering nothing.
function t(key, variables) {
  var table = I18N[language] || {};
  var text = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : I18N[FALLBACK_LANGUAGE][key];
  if (typeof text !== 'string') {
    return key;
  }
  if (!variables) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, function (match, name) {
    return Object.prototype.hasOwnProperty.call(variables, name) ? variables[name] : match;
  });
}

if (typeof document !== 'undefined' && document.documentElement) {
  document.documentElement.lang = language;
}
