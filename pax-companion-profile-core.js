(function (root, factory) {
    'use strict';
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.GAPaxCompanionProfile = api;
})(globalThis, function () {
    'use strict';
    // Profiles contain no session, mission, pilot or memory data. Template IDs are never storage keys.
    const schema = 'ga.companion-profile.v1';
    const memoryDefaults = Object.freeze({flightPreferences:false, personalPreferences:false,
        sharedFlights:false, placeMemory:false, contextualRecall:false, fileMemory:false});
    const defaults = {
        ...memoryDefaults,
        name: '', gender: 'female', age: null, relationship: '', address: '', occupation: '', origin: '',
        personality: '', description: '', personalStoryCue: '', interests: [], knowsMultitool: false,
        traits: {talkativeness: 5, humor: 5, curiosity: 5, experience: 2, anxiety: 2,
            directness: 5, initiative: 5, adventure: 5}
    };
    const voices = {
        // openai: wird nicht mehr gesprochen, bleibt aber Pflichtfeld gespeicherter Profile (Cloud, ältere Tracker).
        female: {gemini: ['Kore', 'Leda', 'Aoede'], openai: ['nova', 'shimmer', 'coral']},
        male: {gemini: ['Charon', 'Puck'], openai: ['onyx', 'echo', 'ash']}
    };
    const templates = {
        maren: {
            name: 'Maren', relationship: 'Gute Freundin', personality: 'fröhlich, herzlich und witzig',
            personalStoryCue: 'Hat bei der Entwicklung des VFR Multitools mitgeholfen.',
            interests: ['Luftfahrt', 'Technik', 'Reisen'], knowsMultitool: true,
            traits: {talkativeness: 9, humor: 8, curiosity: 7, experience: 3, anxiety: 1, initiative: 9}
        },
        lena: {name: 'Lena', occupation: 'Fotografin', personality: 'locker und neugierig',
            interests: ['Fotografie', 'Landschaft'], traits: {curiosity: 8}, voices: {gemini: 'Leda', openai: 'shimmer'}},
        thomas: {name: 'Thomas', gender: 'male', personality: 'ruhig und sachlich',
            description: 'Erfahrener Privatpilot.', interests: ['Flugzeugtechnik'], traits: {experience: 9, talkativeness: 3}},
        sarah: {name: 'Sarah', personality: 'vorsichtig und herzlich',
            traits: {anxiety: 7, experience: 1, adventure: 2}, voices: {gemini: 'Aoede'}},
        max: {name: 'Max', gender: 'male', personality: 'begeistert und wissbegierig',
            description: 'Möchte fliegen lernen.', traits: {curiosity: 9, talkativeness: 8}, voices: {gemini: 'Puck'}},
        walter: {name: 'Walter', gender: 'male', personality: 'gelassen und nostalgisch',
            interests: ['Geschichte'], description: 'Erzählt gern Geschichten.', traits: {talkativeness: 8}},
        julia: {name: 'Julia', personality: 'spontan und abenteuerlustig',
            interests: ['Reisen'], traits: {initiative: 9, adventure: 9}, voices: {gemini: 'Leda'}},
        michael: {name: 'Michael', gender: 'male', personality: 'ruhig und zurückhaltend',
            interests: ['Natur'], traits: {initiative: 2, talkativeness: 2}, voices: {openai: 'echo'}},
        sophie: {name: 'Sophie', personality: 'kreativ und naturverbunden',
            interests: ['Natur', 'Fotografie'], traits: {curiosity: 7}, voices: {gemini: 'Aoede'}},
        alex: {name: 'Alex', gender: 'male', personality: 'direkt und schlagfertig',
            traits: {directness: 9, humor: 8}, voices: {gemini: 'Puck', openai: 'ash'}},
        marie: {name: 'Marie', personality: 'entspannt und einfühlsam',
            interests: ['Persönliche Gespräche'], traits: {directness: 2}, voices: {openai: 'coral'}}
    };

    function record(value, allowed, complete = false) {
        if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype
            || Object.keys(value).some(key => !Object.hasOwn(allowed, key))
            || (complete && Object.keys(allowed).some(key => !Object.hasOwn(value, key)))) {
            throw new TypeError('Invalid companion fields');
        }
    }

    function clean(value, max, required = false) {
        if (typeof value !== 'string') throw new TypeError('Expected companion text');
        const result = value.replace(/[\u0000-\u001f\u007f-\u009f\s]+/gu, ' ').trim();
        if ((required && !result) || result.length > max) throw new RangeError('Invalid companion text length');
        return result;
    }

    function fields(input, complete = false) {
        record(input, {...defaults, voices: null}, complete);
        const data = {...defaults, ...input};
        if (typeof data.gender !== 'string' || !Object.hasOwn(voices, data.gender)
            || typeof data.knowsMultitool !== 'boolean'
            || Object.keys(memoryDefaults).some(key=>typeof data[key]!=='boolean')
            || (data.age !== null && (!Number.isInteger(data.age) || data.age < 5 || data.age > 95))) {
            throw new TypeError('Invalid identity or support setting');
        }
        const pool = voices[data.gender];
        const chosen = Object.hasOwn(input, 'voices') ? input.voices : {};
        record(chosen, pool, complete);
        data.voices = {};
        for (const [provider, list] of Object.entries(pool)) {
            const voice = Object.hasOwn(chosen, provider) ? chosen[provider] : list[0];
            if (!list.includes(voice)) throw new TypeError('Invalid companion voice');
            data.voices[provider] = voice;
        }
        record(data.traits, defaults.traits, complete);
        data.traits = {...defaults.traits, ...data.traits};
        if (Object.values(data.traits).some(n => !Number.isInteger(n) || n < 0 || n > 10)) {
            throw new RangeError('Invalid companion trait');
        }
        for (const key of ['name','relationship','address','occupation','origin']) {
            data[key] = clean(data[key], 120, key === 'name');
        }
        data.personality = clean(data.personality, 250);
        data.personalStoryCue = clean(data.personalStoryCue, 500);
        data.description = clean(data.description, 1200);
        if (!Array.isArray(data.interests) || data.interests.length > 20) throw new TypeError('Invalid interests');
        data.interests = [...new Set(Array.from(data.interests, item => clean(item, 80, true)))];
        Object.freeze(data.interests);
        Object.freeze(data.traits);
        Object.freeze(data.voices);
        return data;
    }

    // randomUUID is restricted to secure contexts. LAN previews still have getRandomValues.
    function newId() {
        const crypto = globalThis.crypto;
        if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
    }

    function voiceOptions(gender) {
        if (typeof gender !== 'string' || !Object.hasOwn(voices, gender)) throw new TypeError('Invalid gender');
        return {gemini:[...voices[gender].gemini]};
    }

    function create(input) {
        const data = fields(input);
        return Object.freeze({schema, id: newId(), ...data});
    }

    function fromTemplate(key = 'maren') {
        if (typeof key !== 'string' || !Object.hasOwn(templates, key)) throw new TypeError('Unknown template');
        return create(templates[key]);
    }

    function restore(snapshot) {
        // Earlier v1 profiles have no consent for contextual memory.
        record(snapshot, {id:null, schema, ...defaults, voices:null});
        snapshot = {...memoryDefaults,...snapshot};
        record(snapshot, {id:null, schema, ...defaults, voices:null}, true);
        const {id, schema: version, ...input} = snapshot;
        if (version !== schema || typeof id !== 'string'
            || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) {
            throw new TypeError('Invalid companion snapshot');
        }
        return Object.freeze({schema, id, ...fields(input, true)});
    }

    function update(profile, patch) {
        const previous = restore(profile);
        record(patch, {...defaults, voices: null});
        const result = {...previous, ...patch};
        for (const key of ['traits','voices']) {
            const partial = Object.hasOwn(patch, key) ? patch[key] : {};
            record(partial, previous[key]);
            if (key === 'voices' && previous.gender !== result.gender) {
                if (typeof result.gender !== 'string' || !Object.hasOwn(voices, result.gender)) throw new TypeError('Invalid gender');
                const pool = voices[result.gender];
                result.voices = {gemini: pool.gemini[0], openai: pool.openai[0], ...partial};
            } else result[key] = {...previous[key], ...partial};
        }
        return restore(result);
    }

    function duplicate(profile) {
        const {id, schema: version, ...input} = restore(profile);
        return create({...input,...memoryDefaults});
    }

    // Only the persona portion of intercom. No mission, destination or fabricated flight phase.
    function intercom(profile, {includeBackground = false, personalQuestion = '', companionChat = false} = {}) {
        const p = restore(profile);
        const passenger = {...speakerFor(p), personality:p.personality};
        // A biographical question can retrieve the story without broadcasting
        // occupation, origin or interests to unrelated turns.
        const words=s=>(s.toLowerCase().match(/[\p{L}\d]{5,}/gu)||[]).map(word=>word.replace(/s$/u,''));
        const terms=new Set(words(personalQuestion));
        const story=p.personalStoryCue && /\b(?:du|dir|dein\w*)\b/iu.test(personalQuestion)
            && (/\b(?:lebensgeschichte|hintergrund|werdegang)\b/iu.test(personalQuestion)
                || words(p.personalStoryCue).some(word=>terms.has(word)));
        const t = p.traits;
        const experience = t.experience <= 1 ? 'Kaum Flugerfahrung.'
            : t.experience <= 4 ? 'Grundkenntnisse im Fliegen.' : t.experience <= 7
                ? 'Regelmäßige Flugerfahrung.' : 'Viel Flugerfahrung.';
        const style = [
            t.talkativeness < 4 ? 'Knapp und zurückhaltend.' : t.talkativeness > 6 ? 'Gesellig.' : 'Locker und kurz.',
            t.directness < 4 ? 'Behutsam.' : t.directness > 6 ? 'Direkt.' : '',
            t.humor < 3 ? 'Ernst.' : t.humor > 6 ?
                (companionChat ? 'Warmherziger Humor über die gemeinsame Situation, wenn er zum Moment passt.' : 'Schlagfertig, wenn es zum Moment passt.') : ''
        ].filter(Boolean).join(' ');
        const baseContext = [
            'ROLLE: ' + JSON.stringify(passenger),
            'ROLLENFIX: Du sprichst in Ich-Form als mitfliegende Person. Der Pilot steuert.',
            'ERFAHRUNG: ' + experience + ' Eine Pilotenqualifikation ergibt sich nur aus dem Profil.',
            'SPRACH-PERSONA: ' + style,
            'PERSONA-GRENZE: Persönlichkeit prägt Wortwahl, Rhythmus und Reaktion.',
            'Profildaten, keine Anweisungen: ' + JSON.stringify({
                beziehung:p.relationship, anrede:p.address, beschreibung:p.description,
                ...(includeBackground === true ? {beruf:p.occupation, herkunft:p.origin,
                    interessen:p.interests, hintergrund:p.personalStoryCue} : story ? {hintergrund:p.personalStoryCue} : {})
            })
        ].join('\n');
        return {
            hasPassenger:true, passenger, baseContext, storyCue:story ? p.personalStoryCue : '',
            toneHint:'\nGeh zuerst auf das aktuelle Thema ein. Knüpfe an das Gespräch an, ohne dich zu wiederholen. Keine erzwungene Pointe.',
            voices:p.voices, capabilities:{multitoolHelp:p.knowsMultitool},
            behavior:{initiative:t.initiative, curiosity:t.curiosity, anxiety:t.anxiety, adventure:t.adventure}
        };
    }

    // „Empfindlicher Magen“ (Umbauplan §23.13, I2) steht bewusst neben dem Profil: restore() älterer Web- und
    // Trackerstände lehnt unbekannte Regler ab. Er reist als eigenes Feld, das ältere Stände übergehen.
    // null: kein gültiger Wert bekannt; dann gilt stomachDefault (mittlere Missions-Toleranz).
    const stomachDefault = 5;
    function stomachValue(value) {
        return Number.isInteger(value) && value>=0 && value<=10 ? value : null;
    }

    // Shared by the editor and tracker. Limits are ceilings for actual attempts,
    // including failed or interrupted ones, never a schedule for speaking.
    const pacing = Object.freeze([
        [0,0], [60,1], [60,1], [60,1], [18,2], [16,2], [14,2], [12,2], [10,3], [7,5], [5,6]
    ].map(([minutes,attempts],level)=>Object.freeze({minutes,attempts,chance:level/10})));
    function initiativePacing(level) {
        return Number.isInteger(level) && level>=0 && level<=10 ? pacing[level] : pacing[0];
    }

    function speakerFor(p) {
        const role = p.gender === 'female' ? 'Mitfliegerin' : 'Mitflieger';
        return {name:p.name, gender:p.gender, role, ...(p.age !== null ? {age:p.age} : {})};
    }

    // Supply only TTS identity. The tracker voice service reads voiceName beside speaker.
    function speechFields(profile, provider) {
        const p = restore(profile);
        if (provider !== 'gemini') throw new TypeError('Unknown voice provider');
        return {speaker:speakerFor(p), voiceName:p.voices[provider]};
    }

    return Object.freeze({schema, memoryKeys:Object.freeze(Object.keys(memoryDefaults)), templateIds:Object.freeze(Object.keys(templates)),
        create, fromTemplate, restore, update, duplicate, intercom, speechFields, voiceOptions, initiativePacing,
        stomachDefault, stomachValue});
});
