'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {companionHelp,webRevision}=require('./tracker-companion-help');

test('only specific product questions get a matching, bounded explanation',()=>{
  for (const [q,answer] of [
    ['Wo trage ich im VFR Multitool mein Pilotengewicht ein?',/Simulatorwert/],
    ['Wie lege ich einen eigenen Flugbegleiter an?',/Vorlage/],
    ['Wie wechsle ich den Flugbegleiter?',/Als Standard/],
    ['Wie aktiviere ich die Hilfe für meinen Flugbegleiter?',/Häkchen/],
    ['Wie schalte ich das Gedächtnis meines Flugbegleiters aus?',/Entferne/],
    ['Wie deaktiviere ich die Hilfe für meinen Flugbegleiter?',/Entferne/],
    ['Wie speichere ich die Erinnerungen meines Flugbegleiters?',/Klartext/],
    ['Wo finde ich die Gedächtnisdatei meines Flugbegleiters?',/Dateiname/],
    ['Wie schalte ich die Freiflugbegleitung dauerhaft aus?',/Entferne/],
    ['Wie schalte ich die Freiflugbegleitung auf der Karte aus?',/zehn Minuten/],
    ['Was macht die Kette zwischen Satellit und Radar?',/beide zusammen/]
  ]) {
    const reply=companionHelp(q,true,webRevision);
    assert.match(reply,answer,q);
    assert.ok(reply.length<500);
    assert.match(companionHelp(q,true,'unknown'),/keine verlässliche/);
    assert.match(companionHelp(q,false,webRevision),/nicht gut genug/);
  }
});

test('tracker EFB instructions do not borrow web settings or imply action',()=>{
  assert.match(companionHelp('Maren, wo trage ich mein Pilotengewicht ein?',true,webRevision,'Maren'),/Kilogramm/);
  assert.match(companionHelp('Was macht die Kette auf der EFB-Karte?',true),/Radar/);
  assert.match(companionHelp('Wie stelle ich die Freiflugbegleitung im EFB stumm?',true),/Ruhe/);
  assert.match(companionHelp('Wo trage ich das Pilotengewicht im EFB ein?',true,webRevision),/keine gesicherte/);
  assert.match(companionHelp('Was macht das blaue Symbol im Multitool?',true,webRevision),/keine verlässliche/);
  for (const q of ['Ich mag die Karte im VFR Multitool.', 'Wie schwer ist das Flugzeug?',
    'Was macht deine Freundin?', 'Wie gefällt dir das VFR Multitool?', 'Wo ist die Bergkette?',
    'Wie findest du die Berge?', 'Merk dir mein Pilotengewicht.','Was weißt du über Pilotengewicht?'])
    assert.equal(companionHelp(q,true,webRevision),null,q);
});

test('re-enable on the map, file-only opt-out and unrelated edits use distinct paths',()=>{
  assert.match(companionHelp('Wie schalte ich die Freiflugbegleitung im EFB wieder ein?',true),/mit Ein/i);
  assert.match(companionHelp('Wie aktiviere ich den Flugbegleiter auf der Karte?',true,webRevision),/mit Ein/i);
  assert.match(companionHelp('Wie kann ich im EFB den Flugbegleiter aktivieren?',true),/mit Ein/i);
  assert.match(companionHelp('Wie aktiviere ich die Dateispeicherung beim Flugbegleiter?',true,webRevision),/Klartext/);
  const file=companionHelp('Wie deaktiviere ich die Dateispeicherung beim Flugbegleiter?',true,webRevision);
  assert.match(file,/Dateispeicherung/);
  assert.doesNotMatch(file,/Kategorien|Aktivierung im Freiflug/);
  assert.doesNotMatch(companionHelp('Wie wechsle ich die Stimme beim Flugbegleiter?',true,webRevision),/Als Standard/);
  assert.doesNotMatch(companionHelp('Wie schalte ich die Eigeninitiative des Flugbegleiters aus?',true,webRevision),/Minuten Ruhe/);
});
