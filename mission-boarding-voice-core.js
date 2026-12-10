(function (root, factory) {
    'use strict';
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root && typeof root === 'object') root.GAMissionBoardingVoiceCore = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    var RECIPE_SCHEMA = 'ga.mission-boarding-voice-recipe.v1';
    var TRAINING_DOMAINS = /^(training|club_training_basic|club_training_advanced)$/;
    var GEMINI_TEXT_MODELS = Object.freeze([
        'gemini-3-flash-preview',
        'gemini-3.6-flash',
        'gemini-3.5-flash-lite'
    ]);
    var OPENAI_TEXT_MODELS = Object.freeze(['gpt-5.4', 'gpt-5.4-mini']);
    // 3.8 Flash TTS zuerst (User 2026-12-05): klingt im Intercom sehr gut und kostet weniger
    // als 3.1 Preview (0,225 statt 0,5 ct pro 10 s; ab 2027 0,45 ct). 3.1/2.5 bleiben Rueckfall.
    var GEMINI_TTS_MODELS = Object.freeze([
        'gemini-3.8-flash-tts',
        'gemini-3.1-flash-tts-preview',
        'gemini-2.5-flash-preview-tts'
    ]);
    var GEMINI_VOICES = Object.freeze({
        male: Object.freeze(['Charon', 'Puck']),
        female: Object.freeze(['Kore', 'Leda', 'Aoede'])
    });
    // Gemini-Stimmenbibliothek (GET /v1beta/voices, Stand 09.12.2026): id|Geschlecht|Alter laut Beschreibung.
    // Nur de-DE bzw. en-US/en-GB, ohne Werbe- und Theaterstimmen. Funktioniert nur mit gemini-3.8-flash-tts;
    // aeltere TTS-Modelle lehnen diese ids ab und bekommen die bisherigen Standardstimmen.
    var LIBRARY_TTS_MODEL = "gemini-3.8-flash-tts";
    var VOICE_LIBRARY = Object.freeze({
        de: Object.freeze([
            "de-de-advisor-1|f|41","de-de-advisor-10|m|46","de-de-advisor-11|m|50","de-de-advisor-2|m|41","de-de-advisor-3|f|43","de-de-advisor-4|m|33",
            "de-de-advisor-5|f|33","de-de-advisor-6|m|30","de-de-advisor-7|f|40","de-de-advisor-8|f|43","de-de-advisor-9|m|37","de-de-assistant-1|m|50",
            "de-de-assistant-10|m|35","de-de-assistant-11|f|23","de-de-assistant-12|f|25","de-de-assistant-2|f|43","de-de-assistant-3|m|35",
            "de-de-assistant-4|f|33","de-de-assistant-5|f|32","de-de-assistant-7|f|32","de-de-assistant-8|m|26","de-de-assistant-9|m|38","de-de-concierge-1|m|51",
            "de-de-concierge-10|m|51","de-de-concierge-11|f|35","de-de-concierge-12|m|51","de-de-concierge-2|f|49","de-de-concierge-3|f|34",
            "de-de-concierge-4|f|30","de-de-concierge-5|m|45","de-de-concierge-6|f|22","de-de-concierge-7|m|40","de-de-concierge-9|m|50","de-de-csagent-1|m|42",
            "de-de-csagent-11|m|29","de-de-csagent-12|f|30","de-de-csagent-2|f|25","de-de-csagent-3|m|65","de-de-csagent-5|m|65","de-de-csagent-6|m|26",
            "de-de-csagent-7|f|29","de-de-podcaster-1|m|52","de-de-podcaster-2|f|29","de-de-podcaster-3|m|29","de-de-podcaster-4|f|41","de-de-storyteller-1|f|30",
            "de-de-storyteller-2|m|35","de-de-storyteller-3|m|51","de-de-storyteller-4|f|60","de-de-storyteller-5|m|58","de-de-storyteller-6|f|28",
            "de-de-storyteller-7|m|59","de-de-storyteller-8|m|60","de-de-techagent-1|f|39","de-de-techagent-10|f|37","de-de-techagent-11|m|30",
            "de-de-techagent-12|f|41","de-de-techagent-2|m|49","de-de-techagent-3|m|42","de-de-techagent-4|f|26","de-de-techagent-5|m|26","de-de-techagent-7|m|42",
            "de-de-techagent-8|m|42","de-de-techagent-9|f|49","de-de-training-2|f|40","de-de-training-3|m|56","de-de-tutor-1|m|38","de-de-tutor-10|f|43",
            "de-de-tutor-11|m|49","de-de-tutor-12|m|31","de-de-tutor-2|f|34","de-de-tutor-3|f|44","de-de-tutor-4|m|27","de-de-tutor-5|m|44","de-de-tutor-6|m|35",
            "de-de-tutor-7|f|56","de-de-tutor-8|f|38","de-de-tutor-9|f|24"
        ]),
        en: Object.freeze([
            "en-gb-advisor-1|f|30","en-gb-advisor-10|m|30","en-gb-advisor-11|f|44","en-gb-advisor-12|f|43","en-gb-advisor-2|m|44","en-gb-advisor-3|m|46",
            "en-gb-advisor-4|f|30","en-gb-advisor-5|m|48","en-gb-advisor-6|f|46","en-gb-advisor-7|f|30","en-gb-advisor-8|m|42","en-gb-advisor-9|m|50",
            "en-gb-assistant-1|f|35","en-gb-assistant-10|m|32","en-gb-assistant-12|f|38","en-gb-assistant-2|m|25","en-gb-assistant-3|f|45",
            "en-gb-assistant-4|m|35","en-gb-assistant-5|m|62","en-gb-assistant-6|f|35","en-gb-assistant-7|f|47","en-gb-assistant-8|m|39","en-gb-assistant-9|f|30",
            "en-gb-concierge-1|m|37","en-gb-concierge-10|m|64","en-gb-concierge-11|f|36","en-gb-concierge-12|m|57","en-gb-concierge-2|f|31",
            "en-gb-concierge-3|m|38","en-gb-concierge-4|f|31","en-gb-concierge-5|f|31","en-gb-concierge-6|f|28","en-gb-concierge-7|f|58","en-gb-concierge-8|m|62",
            "en-gb-concierge-9|m|25","en-gb-csagent-1|f|35","en-gb-csagent-10|f|47","en-gb-csagent-11|m|36","en-gb-csagent-12|m|45","en-gb-csagent-13|m|22",
            "en-gb-csagent-14|m|57","en-gb-csagent-3|m|62","en-gb-csagent-5|m|38","en-gb-csagent-6|f|23","en-gb-csagent-7|m|29","en-gb-csagent-8|f|22",
            "en-gb-podcaster-1|m|31","en-gb-podcaster-10|f|48","en-gb-podcaster-11|m|57","en-gb-podcaster-12|f|58","en-gb-podcaster-2|f|49",
            "en-gb-podcaster-3|f|42","en-gb-podcaster-4|m|22","en-gb-podcaster-5|m|41","en-gb-podcaster-6|f|31","en-gb-podcaster-7|f|39","en-gb-podcaster-8|m|37",
            "en-gb-podcaster-9|m|45","en-gb-storyteller-1|m|27","en-gb-storyteller-2|f|51","en-gb-storyteller-3|f|33","en-gb-storyteller-4|m|56",
            "en-gb-storyteller-5|f|41","en-gb-techagent-1|f|27","en-gb-techagent-2|f|41","en-gb-techagent-3|m|55","en-gb-techagent-4|f|39",
            "en-gb-techagent-5|f|26","en-gb-techagent-6|f|35","en-gb-techagent-7|f|47","en-gb-techagent-8|f|43","en-gb-training-1|m|55","en-gb-training-10|m|38",
            "en-gb-training-11|m|53","en-gb-training-12|m|41","en-gb-training-2|f|64","en-gb-training-3|m|24","en-gb-training-4|f|26","en-gb-training-5|f|29",
            "en-gb-training-6|f|61","en-gb-training-7|f|25","en-gb-training-8|m|41","en-gb-training-9|f|37","en-gb-tutor-1|f|29","en-gb-tutor-10|f|58",
            "en-gb-tutor-11|f|59","en-gb-tutor-12|f|32","en-gb-tutor-13|f|33","en-gb-tutor-14|m|32","en-gb-tutor-15|f|32","en-gb-tutor-16|m|53",
            "en-gb-tutor-17|f|24","en-gb-tutor-18|f|34","en-gb-tutor-19|f|48","en-gb-tutor-2|m|42","en-gb-tutor-20|f|63","en-gb-tutor-21|f|33",
            "en-gb-tutor-3|m|29","en-gb-tutor-4|f|37","en-gb-tutor-5|f|62","en-gb-tutor-6|f|54","en-gb-tutor-7|f|37","en-gb-tutor-8|m|49","en-gb-tutor-9|m|46",
            "en-us-advisor-1|f|65","en-us-advisor-10|f|51","en-us-advisor-11|f|42","en-us-advisor-2|f|42","en-us-advisor-3|f|60","en-us-advisor-4|m|36",
            "en-us-advisor-5|m|51","en-us-advisor-6|m|31","en-us-advisor-7|m|26","en-us-advisor-8|m|51","en-us-advisor-9|f|48","en-us-arlo|m|61",
            "en-us-assistant-1|f|29","en-us-assistant-10|m|55","en-us-assistant-11|f|41","en-us-assistant-12|f|39","en-us-assistant-13|f|51",
            "en-us-assistant-14|f|42","en-us-assistant-15|f|57","en-us-assistant-2|m|31","en-us-assistant-3|f|22","en-us-assistant-4|f|41",
            "en-us-assistant-5|f|33","en-us-assistant-6|f|50","en-us-assistant-7|f|31","en-us-assistant-8|f|47","en-us-assistant-9|f|42","en-us-bodi|m|55",
            "en-us-brio|m|29","en-us-cleo|f|32","en-us-concierge-1|m|47","en-us-concierge-10|m|32","en-us-concierge-11|f|62","en-us-concierge-12|m|29",
            "en-us-concierge-13|f|25","en-us-concierge-14|m|45","en-us-concierge-2|m|24","en-us-concierge-3|m|62","en-us-concierge-4|m|35",
            "en-us-concierge-5|f|53","en-us-concierge-6|f|32","en-us-concierge-7|f|33","en-us-concierge-8|f|44","en-us-concierge-9|f|36","en-us-cruz|m|37",
            "en-us-csagent-1|m|54","en-us-csagent-10|f|36","en-us-csagent-11|f|28","en-us-csagent-12|m|37","en-us-csagent-13|m|26","en-us-csagent-14|f|57",
            "en-us-csagent-15|m|64","en-us-csagent-2|f|51","en-us-csagent-3|m|36","en-us-csagent-4|f|63","en-us-csagent-5|f|40","en-us-csagent-6|f|57",
            "en-us-csagent-7|f|38","en-us-csagent-8|m|49","en-us-csagent-9|m|40","en-us-daro|m|26","en-us-elio|m|45","en-us-enya|f|28","en-us-enzo|m|62",
            "en-us-finn|m|23","en-us-fola|f|37","en-us-gero|m|22","en-us-jett|m|61","en-us-jori|f|38","en-us-kira|f|46","en-us-knox|m|61","en-us-lora|f|30",
            "en-us-ludo|m|46","en-us-lumi|f|61","en-us-mako|m|45","en-us-milo|m|42","en-us-neno|m|29","en-us-nyla|f|31","en-us-olin|m|44","en-us-podcaster-1|m|60",
            "en-us-podcaster-10|f|37","en-us-podcaster-11|f|57","en-us-podcaster-12|m|49","en-us-podcaster-2|f|27","en-us-podcaster-3|f|65",
            "en-us-podcaster-4|m|34","en-us-podcaster-5|m|44","en-us-podcaster-6|m|26","en-us-podcaster-7|m|36","en-us-podcaster-8|f|44","en-us-podcaster-9|m|32",
            "en-us-rami|m|29","en-us-riko|m|47","en-us-rina|f|24","en-us-sami|f|64","en-us-sola|f|31","en-us-storyteller-1|f|57","en-us-storyteller-10|m|43",
            "en-us-storyteller-11|f|53","en-us-storyteller-12|m|65","en-us-storyteller-13|m|42","en-us-storyteller-14|m|28","en-us-storyteller-5|m|25",
            "en-us-storyteller-6|f|56","en-us-storyteller-7|m|40","en-us-storyteller-8|m|40","en-us-storyteller-9|m|55","en-us-tari|f|35","en-us-techagent-1|f|60",
            "en-us-techagent-10|m|30","en-us-techagent-11|f|38","en-us-techagent-12|f|65","en-us-techagent-2|f|34","en-us-techagent-3|m|30",
            "en-us-techagent-4|m|48","en-us-techagent-5|f|35","en-us-techagent-6|f|35","en-us-techagent-7|f|47","en-us-techagent-8|m|35","en-us-techagent-9|m|41",
            "en-us-tova|f|36","en-us-training-1|f|47","en-us-training-11|f|22","en-us-training-2|m|48","en-us-training-3|m|54","en-us-training-4|f|26",
            "en-us-training-5|m|45","en-us-training-6|m|27","en-us-training-7|f|29","en-us-training-8|f|23","en-us-tutor-1|m|30","en-us-tutor-10|f|22",
            "en-us-tutor-11|f|24","en-us-tutor-12|m|48","en-us-tutor-13|f|59","en-us-tutor-14|f|61","en-us-tutor-15|m|55","en-us-tutor-16|m|56",
            "en-us-tutor-17|f|26","en-us-tutor-18|f|47","en-us-tutor-19|m|55","en-us-tutor-2|m|50","en-us-tutor-20|m|50","en-us-tutor-21|f|46",
            "en-us-tutor-22|m|39","en-us-tutor-23|f|55","en-us-tutor-24|m|51","en-us-tutor-25|m|53","en-us-tutor-3|m|37","en-us-tutor-4|m|24","en-us-tutor-5|f|57",
            "en-us-tutor-6|m|22","en-us-tutor-7|m|42","en-us-tutor-8|m|36","en-us-tutor-9|f|65","en-us-varo|m|36","en-us-veda|f|30","en-us-zuri|f|33"
        ])
    });
    var OPENAI_VOICES = Object.freeze({
        male: Object.freeze(['onyx', 'echo', 'ash']),
        female: Object.freeze(['nova', 'shimmer', 'coral'])
    });

    function object(value) {
        return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    }

    function text(value, maxLength) {
        var limit = Math.max(1, Number(maxLength) || 4000);
        return String(value == null ? '' : value).trim().slice(0, limit);
    }

    function normalizeGender(value) {
        return /^(male|m|mann|maennlich|männlich)$/i.test(String(value || '').trim()) ? 'male' : 'female';
    }

    // override: per-request delivery (e.g. a visibly sick passenger) replaces the speaker style.
    // English mission (language 'en'): same delivery in English; German stays as before.
    var TTS_STYLE_EN = {
        sightseeing: 'Speak in English like a curious fellow traveller in a relaxed conversation: friendly, natural and easy to follow. No reading-aloud or tour-guide tone, no stage pronunciation and no artificial accent. Keep the wording exactly; do not speak this direction.',
        club: 'Speak in English like a casual chat between flying club friends: relaxed, friendly, with a natural rhythm and smooth transitions. Easy everyday speech, no over-articulated stage voice, no newsreader or reading-aloud tone. No artificial accent. Keep the wording exactly; do not speak this direction.'
    };
    function conversationalTtsStyle(speaker, override, language) {
        if (text(override, 800)) return text(override, 800);
        if (language === 'en') {
            if (object(speaker).narrativeSchema === 'sightseeing-idea.v1') return TTS_STYLE_EN.sightseeing;
            return object(speaker).taskDomain === 'club_utility' ? TTS_STYLE_EN.club : '';
        }
        if (object(speaker).narrativeSchema === 'sightseeing-idea.v1') return 'Sprich auf Deutsch wie ein neugieriger Mitreisender im lockeren Gespräch: freundlich, natürlich und gut verständlich. Kein Vorlese- oder Reiseführerton, keine Bühnenaussprache und kein künstlicher Dialekt. Wortlaut beibehalten; diese Regieanweisung nicht mitsprechen.';
        if (object(speaker).taskDomain !== 'club_utility') return '';
        return 'Sprich auf Deutsch wie im ungezwungenen Gespräch unter Vereinskollegen: entspannt, freundlich, mit natürlichem Rhythmus und weichen Satzübergängen. Gut verständliche Alltagssprache, keine überdeutliche Bühnenaussprache, kein Nachrichtensprecher- oder Vorleseton. Kein künstlicher Dialekt. Wortlaut beibehalten; diese Regieanweisung nicht mitsprechen.';
    }
    function ttsInput(spokenText, speaker, override, language) {
        var style = conversationalTtsStyle(speaker, override, language);
        return style ? style + (language === 'en' ? '\n\nText to speak:\n' : '\n\nZu sprechender Text:\n') + spokenText : spokenText;
    }

    // Explicit per-request policy: automatic cues and briefing recipes keep their defaults.
    function paxMenuModels(models, type) {
        var primary = type === 'tts' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash';
        return [primary].concat(models || []).filter(function (model, index, all) {
            return all.indexOf(model) === index;
        });
    }

    function geminiTextGenerationConfig(model, paxMenuRequest) {
        var config = { response_mime_type: 'text/plain' };
        if (paxMenuRequest === true && model === 'gemini-3.8-flash') {
            config.thinkingConfig = { thinkingLevel: 'low' };
        }
        return config;
    }

    function geminiTtsPart(model, spokenText, speaker, override, language) {
        if (model !== 'gemini-3.8-flash-tts') return { text: ttsInput(spokenText, speaker, override, language) };
        var style = conversationalTtsStyle(speaker, override, language);
        return style ? { text: spokenText, speech_metadata: { style: style } } : { text: spokenText };
    }

    function normalizeSpeaker(raw) {
        var source = object(raw);
        return {
            name: text(source.name, 120),
            role: text(source.role, 160),
            gender: normalizeGender(source.gender),
            roleProfile: text(source.roleProfile, 120),
            taskDomain: text(source.taskDomain, 120).toLowerCase(),
            ...(Number.isInteger(Number(source.age)) && Number(source.age) >= 5 && Number(source.age) <= 95 ? { age: Number(source.age) } : {}),
            ...(['charter-idea.v1','sightseeing-idea.v1','apt-news-idea.v1'].includes(source.narrativeSchema) ? {narrativeSchema:source.narrativeSchema} : {}),
            ...(source.taskDomain === 'private_return' && text(source.voiceIdentity, 500) ? { voiceIdentity: text(source.voiceIdentity, 500) } : {})
        };
    }

    function normalizeCueId(value) {
        var raw = text(value, 80).toLowerCase();
        if (!raw || /^(?:none|off|silent|0)$/.test(raw)) return 'none';
        var normalized = raw.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        return normalized || 'none';
    }

    function stableHash(value) {
        var source = String(value || '');
        var hash = 2166136261;
        for (var index = 0; index < source.length; index += 1) {
            hash ^= source.charCodeAt(index);
            hash = Math.imul(hash, 16777619) >>> 0;
        }
        return hash >>> 0;
    }

    function boardingCueVariantSeed(cueId, missionAudioKey) {
        var id = normalizeCueId(cueId);
        if (id === 'none') return '';
        var rawKey = text(missionAudioKey, 220);
        var separator = rawKey.indexOf(':');
        var missionKey = separator >= 0 ? rawKey.slice(separator + 1) : rawKey;
        missionKey = missionKey || 'active';
        return 'cue-variant-' + id + ':' + missionKey
            + '|boarding:' + missionKey + '|boarding-cue|' + id;
    }

    function audioCueCandidateNames(cueId, variantMax) {
        var id = normalizeCueId(cueId);
        if (id === 'none') return [];
        var max = Math.max(0, Math.min(8, Math.round(Number(variantMax) || 8)));
        var stems = [id.replace(/_/g, '-'), id].filter(function (stem, index, values) {
            return stem && values.indexOf(stem) === index;
        });
        var names = [];
        stems.forEach(function (stem) {
            names.push(stem + '.mp3');
            for (var index = 1; index <= max; index += 1) names.push(stem + index + '.mp3');
        });
        return names;
    }

    function selectAudioCueAsset(cue, availableNames) {
        var source = object(cue);
        var id = normalizeCueId(source.id);
        var available = new Set((Array.isArray(availableNames) ? availableNames : []).map(function (name) {
            return text(name, 160);
        }).filter(Boolean));
        var candidates = audioCueCandidateNames(id, 8).filter(function (name) { return available.has(name); });
        if (!candidates.length) return null;
        var variantSeed = text(source.variantSeed, 500);
        return candidates[stableHash(variantSeed) % candidates.length] || candidates[0] || null;
    }

    function rotateVoices(pool, speaker) {
        var source = Array.isArray(pool) ? pool.slice() : [];
        if (!source.length) return [];
        var seed = speaker.voiceIdentity || [speaker.name, speaker.role, speaker.roleProfile, speaker.taskDomain].join('|');
        var start = stableHash(seed) % source.length;
        return source.map(function (_, index) { return source[(start + index) % source.length]; });
    }

    function isLibraryVoice(voice) {
        return /^[a-z]{2}-[a-z]{2}-[a-z]+-\d+$/.test(String(voice || ''));
    }

    // Eine Stimme aus der Bibliothek je Person, fest aus Identitaet + Geschlecht (+ Alter, falls
    // bekannt): Web und Tracker waehlen ohne gespeichertes Feld dieselbe, die ganze Mission lang.
    // Keine Rollendeutung; der Hash streut gleichmaessig ueber alle passenden Stimmen.
    // Domaenen mit fertig gesprochenen Clips (Kartierung, Schulung) bleiben bei den Standardstimmen,
    // sonst spraechen Clip-Saetze und erzeugte Saetze mit zwei verschiedenen Stimmen.
    var STATIC_CLIP_DOMAINS = ['mapping_survey', 'training', 'club_training_basic', 'club_training_advanced'];

    function libraryVoice(rawSpeaker, language) {
        var speaker = normalizeSpeaker(rawSpeaker);
        if (STATIC_CLIP_DOMAINS.indexOf(speaker.taskDomain) >= 0) return '';
        var lang = language === 'en' ? 'en' : 'de';
        var g = speaker.gender === 'male' ? 'm' : 'f';
        var list = VOICE_LIBRARY[lang].map(function (entry) {
            var parts = entry.split('|');
            return { id: parts[0], g: parts[1], age: Number(parts[2]) };
        }).filter(function (entry) { return entry.g === g; });
        if (!list.length) return '';
        var pool = list;
        if (speaker.age) {
            pool = list.filter(function (entry) { return Math.abs(entry.age - speaker.age) <= 10; });
            if (pool.length < 5) {
                pool = list.slice().sort(function (a, b) {
                    return Math.abs(a.age - speaker.age) - Math.abs(b.age - speaker.age) || (a.id < b.id ? -1 : 1);
                }).slice(0, 5);
            }
        }
        var seed = speaker.voiceIdentity || [speaker.name, speaker.role, speaker.roleProfile, speaker.taskDomain].join('|');
        return pool[stableHash(seed + '|library') % pool.length].id;
    }

    // options.model: TTS-Modell des Abrufs; Bibliotheksstimmen nur fuer LIBRARY_TTS_MODEL (aeltere
    // Modelle antworten mit 400). Ohne Modell (z. B. Clip-Suche) steht die Bibliotheksstimme vorn.
    function voiceCandidates(provider, rawSpeaker, explicitVoiceName, options) {
        var normalizedProvider = String(provider || '').trim().toLowerCase() === 'openai' ? 'openai' : 'gemini';
        var opts = object(options);
        var model = text(opts.model, 100);
        var speaker = normalizeSpeaker(rawSpeaker);
        var pool = normalizedProvider === 'openai' ? OPENAI_VOICES[speaker.gender] : GEMINI_VOICES[speaker.gender];
        var candidates = rotateVoices(pool, speaker);
        var libraryAllowed = normalizedProvider === 'gemini' && (!model || model === LIBRARY_TTS_MODEL);
        if (libraryAllowed) {
            var fromLibrary = libraryVoice(speaker, opts.language);
            if (fromLibrary) candidates.unshift(fromLibrary);
        }
        var explicit = text(explicitVoiceName, 80);
        if (explicit) candidates.unshift(explicit);
        return candidates.filter(function (voice, index, list) {
            return voice && list.indexOf(voice) === index && (libraryAllowed || !isLibraryVoice(voice));
        });
    }

    function normalizeSpokenText(value) {
        if (!value) return '';
        return String(value)
            .replace(/[–—]+/g, ', ')
            .replace(/\s*;\s*/g, ', ')
            .replace(/\.{3,}/g, '. ')
            .replace(/\s{2,}/g, ' ')
            .replace(/\s+([,.!?])/g, '$1')
            .trim();
    }

    function finalizeBoardingText(raw) {
        var source = object(raw);
        var generated = normalizeSpokenText(source.generatedText);
        var fallback = text(source.fallbackText, 4000);
        var taskDomain = text(source.taskDomain, 120).toLowerCase();
        if (!TRAINING_DOMAINS.test(taskDomain)) return generated || fallback;
        if (!generated) return fallback;
        var looksMetaAck = /^(verstanden|okay|alles klar|klar|understood|got it|sure)[\s,.!]/i.test(generated)
            && /(ich\s+(?:bleibe|werde|halte|liefere|formuliere|achte)|keine\s+markdown|nur\s+die\s+naechsten|nur\s+die\s+nächsten|sinnvollen\s+hinweise|i\s+will\s+(?:keep|stay|deliver|write|focus)|no\s+markdown|only\s+the\s+next)/i.test(generated);
        var hasTrainingCue = /(uebung|übung|training|trainingshoehe|trainingshöhe|bereitschaft|bereit-button|vollkreis|stall|exercise|ready button|full circle|360)/i.test(generated);
        var hasBriefingListLeak = /(pflichtprogramm|pflichtteil|pflichtuebung|pflichtübung|pflicht\s+heute|optional\s*(?:danach|:)|voller\s+plan|mandatory\s+(?:programme|program|part|exercise)|optional\s+afterwards|full\s+plan)/i.test(generated);
        return !looksMetaAck && hasTrainingCue && !hasBriefingListLeak ? generated : (fallback || generated);
    }

    function stripManifestWeightForSpeech(value) {
        return String(value || '')
            .replace(/\s*\((?:ca\.\s*)?\d+(?:[.,]\d+)?\s*(?:lb|lbs|pound|pounds|pfund|kg|kilogramm|kilograms?)\)\s*/ig, ' ')
            .replace(/\b(?:ca\.\s*)?\d+(?:[.,]\d+)?\s*(?:lb|lbs|pound|pounds|pfund|kg|kilogramm|kilograms?)\b/ig, '')
            .replace(/\s+/g, ' ')
            .replace(/\s+([,.;:!?])/g, '$1')
            .replace(/\s*(?:und|,)\s*$/i, '')
            .trim();
    }

    function joinSpeechItems(items) {
        var clean = (Array.isArray(items) ? items : []).map(function (item) {
            return String(item || '').replace(/\s+/g, ' ').trim();
        }).filter(Boolean);
        if (!clean.length) return '';
        if (clean.length === 1) return clean[0];
        if (clean.length === 2) return clean[0] + ' und ' + clean[1];
        return clean.slice(0, -1).join(', ') + ' und ' + clean[clean.length - 1];
    }

    function buildBoardingText(raw) {
        var source = object(raw);
        var requiredItems = (Array.isArray(source.requiredItems) ? source.requiredItems : [])
            .map(function (item) { return text(item, 240); })
            .filter(Boolean)
            .slice(0, 4);
        if (source.cargoOnly === true) {
            var cargoName = requiredItems.length ? requiredItems.join(', ') : text(source.cargoText, 600);
            return 'Moin. Wir laden heute ' + cargoName + ' fuer ' + text(source.destination, 180)
                + '. Bitte sauber sichern und am Ziel erst nach vollem Stillstand zur Uebergabe freigeben.';
        }
        var speaker = normalizeSpeaker(source.speaker);
        var taskDomain = text(source.taskDomain || speaker.taskDomain, 120).toLowerCase();
        var trainingSchedule = text(source.trainingSchedule, 1600);
        if (trainingSchedule && TRAINING_DOMAINS.test(taskDomain)) {
            var trainingRole = speaker.role ? ', ' + speaker.role : '';
            return 'Hallo, ich bin ' + (speaker.name || 'dein Instruktor') + trainingRole + '. '
                + trainingSchedule + ' Wenn die beiden Uebungen sauber abgeschlossen sind, gebe ich dich fuer die Rueckkehr frei.';
        }
        var paxText = text(source.paxText, 400);
        var paxMatch = paxText.match(/^\s*(\d+)\s*PAX\b/i);
        var paxCount = paxMatch ? Math.max(0, parseInt(paxMatch[1], 10) || 0) : (source.hasPaxMission === true ? 1 : 0);
        var cargoText = text(source.cargoText, 600);
        var cargoClean = cargoText && !/^[-–—]$/.test(cargoText)
            ? (stripManifestWeightForSpeech(cargoText) || cargoText)
            : 'kein zusaetzliches Gepaeck';
        var role = speaker.role ? ' als ' + speaker.role : '';
        var targetPickup = source.targetPickupMission === true;
        var hasOutboundPassenger = paxCount > 0;
        var paxPart = paxCount > 1
            ? 'wir sind ' + paxCount + ' Personen'
            : (hasOutboundPassenger
                ? (speaker.name ? 'ich bin ' + speaker.name : 'ich bin heute mit an Bord') + role
                : (targetPickup ? 'heute geht es zunaechst leer raus' : 'heute geht es ohne Passagier los'));
        var requiredShort = requiredItems.map(stripManifestWeightForSpeech).filter(Boolean);
        var equipment = joinSpeechItems(requiredShort) || cargoClean;
        if (/^kein(?:e|en)?\s+/i.test(equipment)) equipment = '';
        var equipmentText = equipment ? ' ' + equipment + ' ist dabei und liegt bereit.' : '';
        var target = text(source.targetName, 180);
        var targetText = target ? ' nach ' + target : '';
        var variants = [
            'Hi, ' + paxPart + '.' + equipmentText + ' Von mir aus sind wir bereit für den Flug' + targetText + '.',
            'Hallo, ' + paxPart + '.' + equipmentText + ' Gib mir kurz Bescheid, worauf ich beim Start achten soll.',
            'Moin, ' + paxPart + '.' + equipmentText + ' Ich bin soweit, wir können den Auftrag' + targetText + ' angehen.'
        ];
        return variants[stableHash(text(source.missionSeed, 240) + '|boarding') % variants.length];
    }

    function suppressesOutboundPickupBoarding(contract) {
        var bush = object(object(contract).bush);
        var pickupKind = text(bush.pickupKind, 40).toLowerCase();
        return text(bush.targetMode, 60).toLowerCase() === 'strip_then_return'
            && (pickupKind === 'passenger' || pickupKind === 'cargo');
    }

    function derivePreparationPolicy(raw) {
        var source = object(raw);
        if (suppressesOutboundPickupBoarding(source.contract)) {
            return { prepare: false, reason: 'outbound_pickup_boarding_suppressed' };
        }
        if (source.hasPassenger !== true && source.hasPaxMission !== true && source.hasCargoContext !== true) {
            return { prepare: false, reason: 'boarding_voice_context_missing' };
        }
        return { prepare: true, reason: null };
    }

    function normalizeModelList(value, fallback, maxEntries) {
        var list = Array.isArray(value) ? value : fallback;
        return list.map(function (entry) {
            return text(Array.isArray(entry) ? entry[0] : entry, 100);
        }).filter(function (entry, index, values) {
            return /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(entry) && values.indexOf(entry) === index;
        }).slice(0, Math.max(1, Number(maxEntries) || 6));
    }

    // Current boarding location only; outlooks and destination weather are not a start baseline.
    function normalizeBoardingWeather(raw) {
        return (Array.isArray(raw) ? raw : []).slice(0, 2).map(function (row) {
            var source = object(row), out = {};
            ['lat', 'lon', 'windKts', 'windDeg', 'visKm', 'tempC'].forEach(function (key) {
                out[key] = typeof source[key] === 'number' && Number.isFinite(source[key]) ? source[key] : null;
            });
            out.validAt = text(source.validAt, 50);
            return out;
        });
    }

    function boardingWeatherReaction(baselines, live, now) {
        live = object(live);
        if (live.onGround !== true || !Number.isFinite(live.lat) || !Number.isFinite(live.lon)) return '';
        var time = Number.isFinite(now) ? now : Date.now();
        var baseline = normalizeBoardingWeather(baselines).find(function (row) {
            if (row.lat == null || row.lon == null) return false;
            var dLat = (live.lat - row.lat) * Math.PI / 180;
            var dLon = (live.lon - row.lon) * Math.PI / 180;
            var a = Math.sin(dLat / 2) ** 2 + Math.cos(row.lat * Math.PI / 180) * Math.cos(live.lat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
            if (3440.065 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))) > 1) return false;
            if (row.validAt && (!Number.isFinite(Date.parse(row.validAt)) || Math.abs(time - Date.parse(row.validAt)) > 2 * 3600000)) return false;
            return true;
        });
        if (!baseline) return '';
        var n = function (key) { return typeof live[key] === 'number' && Number.isFinite(live[key]) ? live[key] : null; };
        var score = 0;
        if (baseline.windKts != null && n('windKts') != null && Math.abs(baseline.windKts - live.windKts) >= 8) score++;
        if (baseline.windDeg != null && n('windDeg') != null && baseline.windKts >= 5 && live.windKts >= 5
            && Math.abs(((live.windDeg - baseline.windDeg + 540) % 360) - 180) >= 60) score++;
        if (baseline.visKm != null && n('visKm') != null && Math.abs(baseline.visKm - live.visKm) >= 4) score++;
        var temperatureContrast = baseline.tempC != null && n('tempC') != null && Math.abs(baseline.tempC - live.tempC) >= 15;
        if (score < 2 && !temperatureContrast) return '';
        var detail = temperatureContrast ? 'Im Briefing standen ' + Math.round(baseline.tempC) + ' Grad, hier sind es jetzt ' + Math.round(live.tempC) + ' Grad.' : 'Das Wetter hier weicht deutlich von den Bedingungen im Briefing ab.';
        return detail + ' Hat da etwa jemand am Wetterregler gedreht?';
    }

    function createRecipe(raw) {
        var source = object(raw);
        var policy = derivePreparationPolicy(source);
        var taskDomain = text(source.taskDomain || object(source.speaker).taskDomain, 120).toLowerCase();
        var fallbackText = text(source.fallbackText, 4000);
        var prompt = text(source.prompt, 24000);
        var cueId = source.playCue === false ? 'none' : normalizeCueId(object(source.cue).id || source.cueId || 'boarding_pax');
        var cueVariantSeed = text(object(source.cue).variantSeed, 500)
            || boardingCueVariantSeed(cueId, source.missionAudioKey);
        return {
            schema: RECIPE_SCHEMA,
            version: 1,
            kind: 'boarding',
            missionId: text(source.missionId, 180),
            enabled: policy.prepare && Boolean(prompt || fallbackText),
            skipReason: policy.prepare ? null : policy.reason,
            audioEnabled: source.audioEnabled !== false,
            playCue: source.playCue !== false && cueId !== 'none',
            cue: {
                id: source.playCue !== false ? cueId : 'none',
                variantSeed: source.playCue !== false ? cueVariantSeed : '',
                gain: 0.38
            },
            boardingWeather: normalizeBoardingWeather(source.boardingWeather),
            prompt: prompt,
            fallbackText: fallbackText,
            taskDomain: taskDomain,
            speaker: normalizeSpeaker(source.speaker),
            textModels: {
                gemini: normalizeModelList(object(source.textModels).gemini, GEMINI_TEXT_MODELS, 8),
                openai: normalizeModelList(object(source.textModels).openai, OPENAI_TEXT_MODELS, 8)
            },
            ttsModels: normalizeModelList(source.ttsModels, GEMINI_TTS_MODELS, 4),
            ttsHedgeEnabled: source.ttsHedgeEnabled !== false,
            ttsHedgeDelayMs: Math.max(1000, Math.min(10000, Math.round(Number(source.ttsHedgeDelayMs) || 3000)))
        };
    }

    function normalizeRecipe(raw) {
        var source = object(raw);
        if (source.schema !== RECIPE_SCHEMA || Number(source.version) !== 1 || text(source.kind, 40).toLowerCase() !== 'boarding') return null;
        var normalized = createRecipe({
            missionId: source.missionId,
            hasPassenger: true,
            audioEnabled: source.audioEnabled,
            playCue: source.playCue,
            cue: source.cue,
            boardingWeather: source.boardingWeather,
            prompt: source.prompt,
            fallbackText: source.fallbackText,
            taskDomain: source.taskDomain,
            speaker: source.speaker,
            textModels: source.textModels,
            ttsModels: source.ttsModels,
            ttsHedgeEnabled: source.ttsHedgeEnabled,
            ttsHedgeDelayMs: source.ttsHedgeDelayMs
        });
        normalized.enabled = source.enabled === true && Boolean(normalized.prompt || normalized.fallbackText);
        normalized.skipReason = normalized.enabled ? null : (text(source.skipReason, 120) || 'disabled');
        return normalized;
    }

    return Object.freeze({
        GEMINI_TEXT_MODELS: GEMINI_TEXT_MODELS,
        GEMINI_TTS_MODELS: GEMINI_TTS_MODELS,
        OPENAI_TEXT_MODELS: OPENAI_TEXT_MODELS,
        RECIPE_SCHEMA: RECIPE_SCHEMA,
        buildBoardingText: buildBoardingText,
        audioCueCandidateNames: audioCueCandidateNames,
        boardingCueVariantSeed: boardingCueVariantSeed,
        boardingWeatherReaction: boardingWeatherReaction,
        createRecipe: createRecipe,
        derivePreparationPolicy: derivePreparationPolicy,
        finalizeBoardingText: finalizeBoardingText,
        normalizeGender: normalizeGender,
        normalizeCueId: normalizeCueId,
        normalizeRecipe: normalizeRecipe,
        normalizeSpeaker: normalizeSpeaker,
        conversationalTtsStyle: conversationalTtsStyle,
        ttsInput: ttsInput,
        paxMenuModels: paxMenuModels,
        geminiTextGenerationConfig: geminiTextGenerationConfig,
        geminiTtsPart: geminiTtsPart,
        normalizeSpokenText: normalizeSpokenText,
        stableHash: stableHash,
        selectAudioCueAsset: selectAudioCueAsset,
        suppressesOutboundPickupBoarding: suppressesOutboundPickupBoarding,
        voiceCandidates: voiceCandidates,
        libraryVoice: libraryVoice,
        isLibraryVoice: isLibraryVoice,
        LIBRARY_TTS_MODEL: LIBRARY_TTS_MODEL,
        VOICE_LIBRARY: VOICE_LIBRARY
    });
}));
