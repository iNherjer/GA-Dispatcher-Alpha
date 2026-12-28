#!/usr/bin/env node
'use strict';
// Feste Ansagen bei erschöpftem Gemini-Kontingent (tracker-gemini-quota.js). Vier Abrufe; Texte hier ändern, neu
// erzeugen, anhören. Aufruf: node tools/generate-quota-notice-clips.cjs
const fs = require('node:fs'), path = require('node:path');
const core = require('../mission-boarding-voice-core.js');
const { pcmToWav } = require('../ga-tracker-client/tracker-voice-service.js');
const root = path.join(__dirname, '..');
const apiKey = process.env.GEMINI_API_KEY || fs.readFileSync(process.env.KEY_FILE || path.join(root, 'key.env.local'), 'utf8').match(/^GEMINI_API_KEY\s*=\s*["']?([^"'\s]+)/m)?.[1];
const CLIPS = {
  'quota-day-de': ['Kore', 'Dein Gemini-Kontingent ist für heute aufgebraucht. Mit einem bezahlten Gemini-Tarif kannst du weiterreden.'],
  'quota-short-de': ['Kore', 'Gemini nimmt gerade keine Anfragen mehr an. Versuch es in ein paar Minuten noch einmal.'],
  'quota-day-en': ['Kore', 'Your Gemini quota is used up for today. With a paid Gemini plan, you can keep talking.'],
  'quota-short-en': ['Kore', "Gemini isn't taking any more requests right now. Please try again in a few minutes."]
};
(async () => {
  const dir = path.join(root, 'audio-pax', 'gemini-quota-v1');
  fs.mkdirSync(dir, { recursive: true });
  await Promise.all(Object.entries(CLIPS).map(async ([name, [voiceName, text]]) => {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${core.LIBRARY_TTS_MODEL}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [core.geminiTtsPart(core.LIBRARY_TTS_MODEL, text, {}, '', name.slice(-2))] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } } })
    });
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    const parts = (await response.json()).candidates[0].content.parts.map(part => part.inlineData).filter(Boolean);
    let audio = Buffer.concat(parts.map(part => Buffer.from(part.data, 'base64')));
    if (audio.toString('latin1', 0, 4) !== 'RIFF') audio = pcmToWav(audio, 24000);
    fs.writeFileSync(path.join(dir, name + '.wav'), audio);
    console.log(name, audio.length, parts[0].mimeType);
  }));
})().catch(error => { console.error(String(error.message)); process.exitCode = 1; });
