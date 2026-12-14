'use strict';

// Web instructions require the matching UI contract sent by pax-companion-link.js.
// The EFB map and audio controls ship with this tracker. Never infer live UI state.
const webRevision='companion-web.de.1';
const editor='Öffne in der Web-App die Einstellungen und unter „Meine Flugbegleiter“ „Profile verwalten“.';
const answers={
  weight:'In der Web-App findest du unter Einstellungen im Bereich „Pilot Identity & Sync“ das Pilotengewicht. Melde dich an, gib dein Gewicht mit Kleidung und Ausrüstung in Kilogramm ein und drück auf Speichern. Für den Simulatorwert lässt du das Feld leer und speicherst.',
  create:editor+' Wähle eine Vorlage oder „Eigenes Profil“, drück auf Anlegen, gib der Figur einen Namen und speichere sie.',
  select:editor+' Wähle die Figur, markiere „Als Standard auswählen“, aktiviere das Standardprofil für den Freiflug und speichere.',
  memory:editor+' Im Abschnitt Gedächtnis wählst du aus, was die Figur behalten soll. Für spätere Flüge schaltest du dort die Dateispeicherung ein und speicherst das Profil. Die Datei enthält Klartext auf dem Tracker-PC.',
  voice:editor+' Wähle im Profil die Stimme für deinen KI-Dienst aus. Für Gemini und OpenAI gibt es getrennte Felder. Speichere danach das Profil.',
  fileOff:editor+' Entferne im Abschnitt Gedächtnis nur das Häkchen für die Dateispeicherung und speichere das Profil. Die vorhandene Datei bleibt auf dem Tracker-PC.',
  memoryOff:editor+' Entferne im Abschnitt Gedächtnis die Häkchen für die gewünschten Kategorien und die Dateispeicherung. Speichere das Profil. Eine vorhandene Datei bleibt auf dem Tracker-PC.',
  supportOff:editor+' Entferne bei der Figur das Häkchen „Kennt das VFR Multitool und erklärt Funktionen“ und speichere.',
  file:editor+' Im Abschnitt Gedächtnis steht der Dateiname. Normalerweise findest du die Datei unter Dokumente, VFR Multitool, Tracker, companion-memory. Sie entsteht erst mit dem ersten dauerhaften Eintrag. Schließe vor dem Bearbeiten den Tracker.',
  off:editor+' Entferne das Häkchen für die Aktivierung im Freiflug und speichere. Das Profil bleibt erhalten.',
  support:editor+' Setze bei der Figur das Häkchen „Kennt das VFR Multitool und erklärt Funktionen“ und speichere.',
  chain:'Die Kette im Kartenmenü verbindet Satellit und Radar. Bei geschlossener Kette schaltest du beide zusammen. Ist beim Verbinden nur eine Ebene an, geht die andere mit an. Öffnest du die Kette, kannst du beide wieder einzeln schalten.',
  resume:'Öffne im Freiflug auf der Karte das Audiomenü. Unter Freiflugbegleitung holst du mich mit Ein wieder zurück. Dafür muss ein Standardprofil für den Freiflug aktiviert sein.',
  quiet:'Öffne im Freiflug auf der Karte das Audiomenü. Unter Freiflugbegleitung hast du die Wahl zwischen zehn Minuten Ruhe und Aus. Mit Ein holst du die Begleitung wieder zurück.'
};
const unavailable='Für diese Funktion habe ich gerade keine verlässliche Anleitung.';
const disabled='Mit der Bedienung kenne ich mich leider nicht gut genug aus.';

function companionHelp(text,enabled,revision,name='') {
  let q=text.trim().toLocaleLowerCase('de').replace(/\s+/gu,' ');
  const prefix=name.toLocaleLowerCase('de');
  if (prefix && q.startsWith(prefix) && /^[, ]/u.test(q.slice(prefix.length)))
    q=q.slice(prefix.length).replace(/^[, ]+/u,'');
  if (!/^(?:bitte )?(?:wo(?:hin)?|wie|was|wofür|welche[rsnm]?|kannst du|kann ich|erklär(?:e)? mir|zeig(?:e)? mir|hilf mir)\b/u.test(q)) return null;
  const efb=/\be[ .-]?f[ .-]?b\b/u.test(q);
  const product=/\bmulti[ -]?tool\b/u.test(q);
  const map=/karte|layer|satellit|radar/u.test(q);
  const companion=/flugbegleit|freiflugbegleit|companion|mitflieger|begleitprofil/u.test(q);
  const chain=/\bkette(?:nsymbol)?\b/u.test(q) && (map || efb);
  const weight=/piloten[ -]?gewicht|gewicht als pilot/u.test(q) && /eintrag|trage|speicher|find|eingeben|einstell|änder|hinterleg|gebe|stell|wo /u.test(q);
  const turnOff=/deaktivier|abschalt|ausschalt|schalt.* aus\b|ausstell|stelle .* aus\b/u.test(q);
  const controls=turnOff || /einstell|aktivier|schalt|stumm|ruhe|pausier|erstell|anleg|lege |wechs|wähl|standard|profil|speicher|einricht|wo finde|verwalte|datei|häkchen/u.test(q);
  if (!chain && !weight && !(companion && controls) && !((product || efb) &&
      (controls || /bedien|funktion|symbol|menü|bedeutet|macht|benutz|öffne|knopf|button/u.test(q)))) return null;
  if (!enabled) return disabled;
  const topics=[];
  if (chain) topics.push('chain');
  if (weight) topics.push('weight');
  if (companion) {
    // Match the object of the operation. Switching a voice or a file setting
    // must not suggest disabling or replacing the whole companion.
    const direct=/\b(?:schalt\w*|stell\w*|aktivier\w*|deaktivier\w*|wechsel\w*|wechsle|wähl\w*|ich|man) (?:(?:auf der karte|im efb|den|die|mein|meine|meinen|ein|eine|einen|anderen?|neuen?) )*(?:flugbegleit|freiflugbegleit|companion|mitflieger)/u.test(q);
    if (/datei/u.test(q) && turnOff) topics.push('fileOff');
    else if (/dateispeicher/u.test(q) && /aktivier|einschalt|schalt.* ein\b/u.test(q)) topics.push('memory');
    else if (/stimme/u.test(q) && !turnOff) topics.push('voice');
    else if (!turnOff && /datei/u.test(q) && /gedächtnis|erinnerung|notiz/u.test(q)) topics.push('file');
    else if (/gedächtnis|erinnerung|merken/u.test(q)) topics.push(turnOff?'memoryOff':'memory');
    else if (/hilfe|support|funktionen erklär/u.test(q)) topics.push(turnOff?'supportOff':'support');
    else if (direct && (turnOff || /stumm|ruhe|pausier/u.test(q)))
      topics.push(/dauerhaft|einstellungen|standardprofil/u.test(q) ? 'off' : 'quiet');
    else if (/anleg|lege .* an\b|erstell/u.test(q)) topics.push('create');
    else if (direct && (efb || map) && /aktivier|schalt.* ein\b/u.test(q)) topics.push('resume');
    else if (direct && /standard|wechs|wähl|aktivier|schalt.* ein\b/u.test(q)) topics.push('select');
  }
  if (topics.length>1) return 'Welche der Funktionen soll ich dir zuerst erklären?';
  const [topic]=topics;
  if (!topic) return unavailable;
  const mapTopic=topic==='chain' || topic==='quiet' || topic==='resume';
  if ((efb || map) && !mapTopic) return 'Für diese Oberfläche habe ich dazu keine gesicherte Anleitung.';
  if (!(efb && mapTopic) && revision!==webRevision) return unavailable;
  return answers[topic];
}
module.exports={companionHelp,webRevision};
