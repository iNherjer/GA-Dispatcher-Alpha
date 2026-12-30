'use strict';
// Prüft einen Flug an Logkennungen und Zuständen, nie am Wortlaut. Die Regeln stehen hier absichtlich noch einmal
// (Umbauplan §23.13–23.17, §26.12–26.16): Aus dem Tracker übernommen, würden sie seine Fehler mitmachen.
const fs = require('node:fs'), path = require('node:path');
const profile = require('../../../pax-companion-profile-core');

const JE_STUNDE = [0, 1, 1, 1, 2, 2, 2, 2, 3, 5, 6]; // eigene Bemerkungen je Stufe der Eigeninitiative
const stufe = (fpm, huepfer) => (fpm < 120 && !huepfer ? 'soft' : fpm < 350 ? 'smooth' : fpm <= 500 ? 'firm' : 'hard');
function ablage({ablage: m, breite, bahn}) {
    const anteil = Math.abs(m) / (breite / 2);
    return bahn !== 'ok' || Math.abs(m) < 2 || anteil < 1 / 3 ? 'none' : anteil < 2 / 3 ? 'some' : 'far';
}
// Flugbewertung (§26.16): [Schwelle, schwer ab, Ende unter, Wetter]. Ein Vorgang zählt einmal, Wetter endet frühestens 60 s nach der letzten Überschreitung.
const VORGAENGE = {
    gEvents: [p => p.gForce, 1.6, 1.85, 1.3], bankEvents: [p => Math.abs(p.bankDeg), 34, 45, 25], descentEvents: [p => -p.sinken, 1600, 2400, 1000],
    wind: [p => p.windKts, 24, 34, 19, true], boeen: [p => Math.max(0, p.windGustKts - p.windKts), 16, 24, 10, true], turbulenz: [p => p.turbulencePct, 55, 75, 40, true]
};
// Sinken zählt aus dem Höhenverlauf, geglättet über einige Sekunden: Kurzes Abtauchen ist kein Vorgang.
function mitSinken(punkte) {
    let v = null, sinken = 0;
    return punkte.map(p => {
        const dt = v ? (p.observedAt - v.observedAt) / 1000 : 0;
        if (dt > 1) { const rate = (p.altFt - v.altFt) / dt * 60; sinken = sinken === 0 ? rate : sinken * 0.7 + rate * 0.3; }
        if (!v || dt > 1) v = p;
        return {...p, sinken};
    });
}
function zaehleVorgaenge(roh) {
    const n = {}, punkte = mitSinken(roh);
    for (const [name, [wert, ab, schwer, unter, wetter]] of Object.entries(VORGAENGE)) {
        let laeuft = false, warSchwer = false, zuletzt = 0; n[name] = 0; n[name + 'Schwer'] = 0;
        for (const p of punkte) {
            const x = wert(p);
            if (x >= ab) { if (!laeuft) { n[name]++; warSchwer = false; } laeuft = true; zuletzt = p.observedAt; }
            else if (x < unter && (!wetter || p.observedAt - zuletzt >= 60000)) laeuft = false;
            if (laeuft && !warSchwer && x >= schwer) { warSchwer = true; n[name + 'Schwer']++; }
        }
    }
    return {gEvents: n.gEvents, bankEvents: n.bankEvents, descentEvents: n.descentEvents, pilotSevere: n.gEventsSchwer + n.bankEventsSchwer + n.descentEventsSchwer, weatherEvents: n.wind + n.boeen + n.turbulenz, weatherSevere: n.windSchwer + n.boeenSchwer + n.turbulenzSchwer};
}
const felder = text => Object.fromEntries([...text.matchAll(/(\w+)=(\S*)/g)].map(m => [m[1], m[2]]));
function zeilen(text, start) {
    return text.split('\n').map(z => /^\[([^\]]+)\] (\S+) ?(.*)$/.exec(z)).filter(Boolean).map(([, zeit, art, rest]) => ({s: (Date.parse(zeit) - start) / 1000, art, rest, ...felder(rest)}));
}

function pruefe(flug, ordner) {
    const auftrag = JSON.parse(fs.readFileSync(path.join(ordner, 'auftrag.json'), 'utf8')), lies = name => { try { return fs.readFileSync(path.join(ordner, name), 'utf8'); } catch { return ''; } };
    const logText = lies('daten/ga-tracker-debug.txt'), log = zeilen(logText, auftrag.start), konsole = lies('konsole.txt');
    const ereignisse = lies('ereignisse.jsonl').split('\n').filter(Boolean).map(z => JSON.parse(z));
    let vorgaenge = null;
    const fehler = [], hinweise = [], von = (...arten) => log.filter(z => arten.includes(z.art)), er = typ => ereignisse.filter(e => e.typ === typ);
    const soll = (ok, text) => { if (!ok) fehler.push(text); return ok; };
    const erwartet = flug.erwartet || {}, stufeE = {...profile.fromTemplate('maren').traits, ...flug.maren?.traits}.initiative;

    // Fehler im Programm
    const kaputt = [...new Set((logText + konsole).split('\n').filter(z => /TRACKER_UNCAUGHT_EXCEPTION|TRACKER_UNHANDLED_REJECTION|TRACKER_TELEMETRY_READ_ERROR|MISSION_PROCESS_STDERR|\b(Reference|Type|Range|Syntax)Error\b| is not defined\b/.test(z))
        .map(z => z.replace(/^\[[^\]]+\] /, '').slice(0, 160)))];
    soll(!kaputt.length, `Fehler im Log (${kaputt.length} verschiedene): ${kaputt[0]}`);
    soll(er('lauf-ende').at(-1)?.wie === 'fertig', 'Lauf nicht zu Ende geflogen');
    for (const e of [...er('ablauf-fehler'), ...er('player-fehler'), ...er('kind-beendet').filter(e => e.rolle === '--mission-worker')]) fehler.push(`${e.typ}: ${String(e.fehler || e.rolle).split('\n')[0]}`);
    for (const e of er('uhr-ungeduld')) hinweise.push(`Uhr wartete lange (${e.woran})`);

    // Start und Landung erkannt
    const landungen = er('landung'), letzteLandung = landungen.at(-1);
    if (flug.mission) {
        const t = von('MISSION_EXECUTION_TELEMETRY');
        soll(t.filter(z => z.event === 'AIRBORNE').length === 1, 'AIRBORNE nicht genau einmal erkannt');
        soll(t.some(z => z.event === 'TOUCHDOWN'), 'TOUCHDOWN nicht erkannt');
        for (const schritt of ['einsteigen', 'aussteigen']) soll(er('mission').some(e => e.fertig?.startsWith(schritt) && (schritt === 'einsteigen' || e.geschlossen)), `Mission: ${schritt} nicht abgeschlossen`);
        // Mit dem Entladen ist die Bewertung abgeschlossen.
        const entladen = er('mission').find(e => e.befehl === 'confirm_unload' && !e.fehler)?.s ?? Infinity;
        let comfort = null; try { comfort = JSON.parse(lies('daten/mission-authority-v1.json')).lastRun.executionRuntimeContext.comfort.state; } catch { /* unten gemeldet */ }
        const punkte = lies(`daten/flightlogs/${flug.mission.training || flug.mission.sar ? 'training-integration' : 'm6'}--probeflug-lauf.jsonl`).split('\n').filter(z => z.startsWith('{"type":"telemetry"')).map(z => JSON.parse(z).sample)
            .filter(p => (p.observedAt - auftrag.start) / 1000 < entladen);
        if (soll(comfort && punkte.length, 'Flugbewertung oder Flugprotokoll fehlt')) {
            vorgaenge = zaehleVorgaenge(punkte);
            for (const [k, n] of Object.entries(vorgaenge)) soll(comfort[k] === n, `Flugbewertung ${k}: ${comfort[k]} statt ${n}`);
        }
        // Lange Sätze kommen in Tonstücken (pax-part); gezählt wird der Auftrag.
        const abschied = er('stimme').filter(e => e.art === 'farewell' && !String(e.effekt).startsWith('pax-part')).length;
        soll(abschied === erwartet.verabschiedung, `Verabschiedung ${abschied}-mal gespielt`);
    } else if (!flug.inDerLuft) {
        soll(von('FREE_FLIGHT_RECORDED').length === 1, `Freiflug ${von('FREE_FLIGHT_RECORDED').length}-mal aufgezeichnet`);
    }

    // Landungen: Stufe, Hüpfer, Ablage, höchstens ein Kommentar
    // Freiflug: COMPANION_LANDING meldet das Erkennen, gesprochen wird erst mit reason=spoken.
    const reaktionen = von('COMPANION_REACTION').filter(z => z.reason === 'spoken');
    const kommentare = flug.mission ? von('MISSION_LANDING_VOICE').filter(z => z.accepted === 'true')
        : reaktionen.filter(z => z.kind === 'landing').map(z => ({...von('COMPANION_LANDING').filter(y => y.s <= z.s).at(-1), s: z.s}));
    landungen.forEach((l, i) => {
        const bis = landungen[i + 1]?.s ?? Infinity, dazu = kommentare.filter(k => k.s >= l.s - 1 && k.s < bis), name = `Landung ${i + 1}`;
        const plan = flug.flug.abschnitte.filter(a => a[0] === 'landung')[i]?.[1] || {};
        const still = plan.still || l.still;
        if (still) { soll(!dazu.length, `${name}: Kommentar trotz „${still}“`); return; }
        if (!soll(dazu.length === 1, `${name}: ${dazu.length} Kommentare statt einem`)) return;
        const ist = `${dazu[0].stage}/${dazu[0].hop}/${dazu[0].off}`, richtig = `${stufe(l.fpm, l.huepfer)}/${l.huepfer ? 1 : 0}/${ablage(l)}`;
        soll(ist === richtig, `${name}: Stufe/Hüpfer/Ablage ${ist} statt ${richtig}`);
        soll(dazu[0].s - l.s <= 31, `${name}: Kommentar erst nach ${Math.round(dazu[0].s - l.s)} s`);
        const kiWeg = (auftrag.kiAus || []).some(([a, b]) => dazu[0].s >= a && dazu[0].s < b);
        if (!kiWeg) soll(er('wiedergabe').some(e => e.an && e.s >= dazu[0].s - 1 && e.s <= dazu[0].s + 15), `${name}: Kommentar nicht zu hören`);
    });

    // Eigene Bemerkungen und Reaktionen: kommen sie, und halten sie ihre Pausen ein?
    const anfang = von('COMPANION_INITIATIVE').filter(z => z.event === 'started'), eigene = anfang.filter(z => z.kind === 'remark');
    if (erwartet.bemerkungen) {
        const gruende = {}; for (const z of von('COMPANION_REMARK')) gruende[z.reason] = (gruende[z.reason] || 0) + 1;
        soll(eigene.length >= erwartet.bemerkungen, `nur ${eigene.length} eigene Bemerkungen statt mindestens ${erwartet.bemerkungen} (Gründe: ${JSON.stringify(gruende)})`);
    }
    const imFenster = (liste, s) => Math.max(0, ...liste.map(z => liste.filter(y => y.s >= z.s && y.s < z.s + s).length));
    soll(imFenster(eigene, 3600) <= JE_STUNDE[stufeE], `${imFenster(eigene, 3600)} Bemerkungen in einer Stunde, erlaubt ${JE_STUNDE[stufeE]}`);
    // Landungen gehören nicht in diesen Rahmen, für sie gilt nur „einmal je Landung“.
    const befinden = reaktionen.filter(z => z.kind !== 'landing');
    soll(imFenster(befinden, 3600) <= 3, `${imFenster(befinden, 3600)} Reaktionen in einer Stunde, erlaubt 3`);
    for (const art of new Set(befinden.map(z => z.kind))) soll(imFenster(befinden.filter(z => z.kind === art), 900) <= 1, `Reaktion ${art} zweimal binnen 15 min`);
    const toene = er('wiedergabe'), enden = toene.filter(e => !e.an);
    const abstand = (z, s, name) => { const vor = enden.filter(e => e.s <= z.s).at(-1); if (vor) soll(z.s - vor.s >= s - 0.2, `${name} bei ${Math.round(z.s)} s, nur ${Math.round(z.s - vor.s)} s nach dem letzten Ton`); };
    for (const z of eigene) abstand(z, 180, 'Bemerkung');
    for (const z of reaktionen) abstand(z, 15, `Reaktion ${z.kind}`);
    if (erwartet.uebelkeit) soll(von('COMPANION_NAUSEA').some(z => z.stage !== 'ok'), 'keine Übelkeit trotz harter Manöver');
    if (erwartet.angst) soll(von('COMPANION_FEAR').length || reaktionen.some(z => z.kind === 'fear'), 'keine Flugangst trotz harter Manöver');
    if (erwartet.pilotAntwort) {
        const frage = er('sprich')[0], r = er('pilot-antwort')[0];
        soll(r?.ok, `Gespräch mit dem Piloten: ${r ? r.fehler : 'keine Antwort'}`);
        soll(frage && toene.some(e => e.an && e.s > frage.s && e.s < frage.s + 30), 'auf den Piloten kam keine hörbare Antwort');
    }

    // Wiedergabe: jeder Auftrag und jeder Satz einmal, nie zwei Stimmen zugleich
    const doppelt = liste => [...new Set(liste.filter((x, i) => liste.indexOf(x) !== i))];
    soll(!doppelt(er('stimme').map(e => e.effekt)).length, `Auftrag doppelt gespielt: ${doppelt(er('stimme').map(e => e.effekt))[0]}`);
    // Nach einem Neustart zählen die Sätze von vorn.
    if (!flug.neustart) { const s = er('stimme').flatMap(e => e.saetze || []); soll(!doppelt(s).length, `Satz doppelt gespielt: ${doppelt(s)[0]}`); }
    // Sofortansagen im Training: kommen aus dem Vorrat, rechtzeitig, und nie in die Funkpause des Piloten.
    if (flug.ausleiten) {
        const sofort = von('VOICE_URGENT_START'), kurve = er('abschnitt').find(e => e.art === 'kurve')?.s ?? Infinity, drin = sofort.filter(z => z.s > kurve);
        soll(drin.length >= flug.ausleiten, `${drin.length} Sofortansagen in der Kurve statt ${flug.ausleiten}`);
        soll(von('VOICE_LINE_STORED').length >= sofort.length, 'Sofortansage ohne gespeicherten Ton');
        const funk = er('funk')[0];
        for (const z of drin) {
            soll(z.waitedMs <= (funk ? 6000 : 2100), `Sofortansage erst nach ${z.waitedMs} ms`);
            if (funk) soll(z.s < funk.s || z.s >= funk.s + 4, 'Sofortansage in den Funk hinein');
        }
        if (flug.langeAntwort) soll(von('VOICE_INTERRUPTED').length === 1, 'Antwort nicht genau einmal unterbrochen');
    }
    if (erwartet.sar) {
        const {platz, fund} = erwartet.sar, NM = m => m / 1852, mitte = {lat: 48.3, lon: 8.5};
        const punkte = lies('daten/flightlogs/training-integration--probeflug-lauf.jsonl').split('\n').filter(z => z.startsWith('{"type":"telemetry"')).map(z => JSON.parse(z)).map(z => z.sample || z.data || z);
        const abstand = s => { const p = punkte.filter(p => (p.observedAt - auftrag.start) / 1000 <= s).at(-1); return p ? NM(Math.hypot((p.lat - mitte.lat) * 111320, (p.lon - mitte.lon) * 111320 * Math.cos(mitte.lat * Math.PI / 180))) - 1.5 : NaN; };
        const auftraege = von('SAR_TARGET_BUILD_START'), gebaut = von('SAR_TARGET_BUILT');
        soll(Math.abs(abstand(auftraege[0]?.s) - 6) < 0.3, `Fundstelle ${abstand(auftraege[0]?.s).toFixed(1)} NM vor dem Gebiet aufgebaut statt 6`);
        soll(von('SAR_TARGET_SCENE_REQUESTED').filter(z => z.check === 'entry').length === 1, 'Nachprüfung beim Einflug nicht genau einmal');
        if (platz) soll(gebaut.length === (flug.neustart ? 2 : 1) && gebaut.every(z => z.place === platz), `Fundstelle ${gebaut.map(z => z.place).join(',') || 'nicht'} gebaut statt ${platz}`);
        else soll(!gebaut.length && von('SAR_TARGET_UNAVAILABLE').length === 2, 'Ohne Modell nicht zweimal still aufgegeben');
        // Ergebnis der Suche und gemeldeter Platz aus dem gespeicherten Endstand.
        let ende = null; try { ende = JSON.parse(lies('daten/mission-authority-v1.json')).lastRun.executionState.poiTask.sarSearchState; } catch { /* unten gemeldet */ }
        const ergebnis = ende?.complete ? ende.outcome : null, soll1 = {main: [48.306, 8.5], 'spare-1': [48.292, 8.5]}[platz];
        if (fund) soll(ende?.found && Math.abs(ende.found.lat - soll1[0]) < 1e-3, 'Sichtkontakt nicht am gebauten Platz gemeldet');
        soll(ergebnis === (fund ? 'contact_reported' : 'no_contact'), `Suche endet mit ${ergebnis || 'nichts'}`);
    }
    if (erwartet.sar3) {
        // Freie Suche: Ergebnis und Ende aus dem gespeicherten Endstand; Fundstelle aus Drehbuch, nicht aus dem Kern.
        const {ergebnis, grund, stellen, gesprochen, nachrichten} = erwartet.sar3;
        let sarV3 = null; try { sarV3 = JSON.parse(lies('daten/mission-authority-v1.json')).lastRun.executionState.poiTask.sarV3; } catch { /* unten gemeldet */ }
        const kern = sarV3?.state;
        if (soll(kern?.ended, 'Freie Suche ohne Abschluss')) {
            const r = kern.ended, war = r.reported === 'contact' ? 'contact_reported' : r.reported === 'unconfirmed_site' ? 'site_reported' : r.areaVisited ? 'no_contact' : 'not_searched';
            soll(war === ergebnis, `Freie Suche endet mit ${war} statt ${ergebnis}`);
            if (grund) soll(r.reason === grund, `Freie Suche endet wegen ${r.reason} statt ${grund}`);
            if (stellen) soll(kern.sites.length >= stellen, `nur ${kern.sites.length} geprüfte Stellen`);
        }
        // Nachspiel: Nachrichten des Bodenteams sind vor der Landung angekommen und waren zu hören.
        if (nachrichten) soll((sarV3?.aftermath?.released || []).length >= nachrichten, 'keine Nachricht vom Bodenteam');
        if (gesprochen) {
            soll(er('pilot-antwort').filter(e => e.ok).length === gesprochen, `${er('pilot-antwort').filter(e => e.ok).length} von ${gesprochen} Pilotensätzen angenommen`);
            soll(!er('gespraech').some(e => !e.angeboten), `Werkzeug nicht angeboten: ${er('gespraech').filter(e => !e.angeboten).map(e => e.werkzeug)}`);
            // Auf jeden Satz genau eine Antwort: Die feste Ansage zum selben Ereignis bleibt aus. pax-part sind Tonteile derselben Antwort.
            const antworten = new Set(er('stimme').filter(e => e.art === 'direct' && !e.effekt.startsWith('pax-part:')).map(e => e.effekt)).size;
            soll(antworten === gesprochen, `${antworten} Antworten auf ${gesprochen} Pilotensätze`);
        }
        soll(!er('mission').some(e => e.fehler), `Knopf abgelehnt: ${er('mission').filter(e => e.fehler).map(e => `${e.befehl} ${e.fehler}`).join(', ')}`);
        soll(!er('geheimnis').length, `Geheime Suchwerte im Relay: ${er('geheimnis')[0]?.art}`);
    }
    let offen = null;
    for (const e of toene) { if (e.an && offen && offen !== e.effekt) fehler.push(`zwei Stimmen zugleich bei ${e.s} s`); offen = e.an ? e.effekt : null; }

    const zaehle = {}; for (const e of er('ki')) zaehle[e.auftrag + (e.antwort ? ' ohne Antwort' : '')] = (zaehle[e.auftrag + (e.antwort ? ' ohne Antwort' : '')] || 0) + 1;
    const arten = {}; for (const e of er('stimme')) arten[e.art] = (arten[e.art] || 0) + 1;
    return {fehler, hinweise, vorgaenge, dauer: letzteLandung ? Math.round(letzteLandung.s / 60) : '-', bemerkungen: eigene.length, gruende: von('COMPANION_REMARK').reduce((g, z) => ({...g, [z.reason]: (g[z.reason] || 0) + 1}), {}), reaktionen: reaktionen.map(z => `${z.kind}:${z.change}`), stimmen: arten, ki: zaehle,
        landungen: kommentare.map(k => `${k.stage}${k.hop === '1' ? '+Hüpfer' : ''}${k.off && k.off !== 'none' ? '+' + k.off : ''}`), abgelehnt: [...new Set(er('netz-abgelehnt').map(e => e.ziel.split('/')[0]))]};
}
module.exports = {pruefe, zeilen};
