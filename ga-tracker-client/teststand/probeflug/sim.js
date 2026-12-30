'use strict';
// Simulator des Probeflugs: ein Flugzeug, beliebig viele SimConnect-Verbindungen wie im echten Sim (der Tracker öffnet zwei).
const {RawBuffer, SimConnectPeriod: P} = require('node-simconnect');
const {Simulator} = require('../simulator');
const {DT} = require('./flug');

class Verbindung extends Simulator {
    constructor(welt) {
        super();
        clearInterval(this.timer); // Takt kommt von der gemeinsamen Welt
        this.welt = welt; this.vars = welt.vars; this.objects = welt.objects;
        this.abos = new Map(); this.connected = true;
    }
    // Eindeutige Objektnummern über alle Verbindungen.
    get objectId() { return this.welt?.nummer ?? 0; }
    set objectId(n) { if (this.welt) this.welt.nummer = n; }
    requestDataOnSimObject(requestID, definitionID, objectID, period, flags = 0, origin = 0, interval = 0) {
        if (period === P.NEVER || period === P.ONCE) { this.abos.delete(requestID); return super.requestDataOnSimObject(requestID, definitionID, objectID, period); }
        const s = period === P.SECOND ? Math.max(1, interval) : Math.max(DT, Math.round(Math.max(1, interval) / 30 / DT) * DT);
        this.abos.set(requestID, {request: {requestID, definitionID, objectID}, s, faellig: this.welt.t, nurNeu: (flags & 1) === 1, letzte: null});
        return ++this.serial;
    }
    // CHANGED-Abos melden sich nur bei neuem Wert.
    liefern() {
        for (const [id, abo] of this.abos) {
            if (this.welt.t + 1e-6 < abo.faellig) continue;
            abo.faellig = Math.max(abo.faellig + abo.s, this.welt.t - abo.s);
            if (abo.nurNeu) {
                const stand = JSON.stringify(this.definitions.get(abo.request.definitionID).map(d => this.value(d.name, abo.request.objectID)));
                if (stand === abo.letzte) continue;
                abo.letzte = stand;
            }
            try { this.sendData(abo.request); } catch (error) { this.abos.delete(id); if (error.message !== 'teststand_unknown_object') throw error; }
        }
    }
    subscribeToSystemEvent(id, name) {
        super.subscribeToSystemEvent(id, name);
        // Den Pausenstand schickt der Sim gleich nach der Anmeldung.
        if (/^Pause/.test(name) || name === 'Sim') setTimeout(() => { if (this.connected) this.emit('event', {clientEventId: id, data: name === 'Sim' ? 1 : 0}); }, this.delayMs);
        return ++this.serial;
    }
    // Drehbuch `szene`: fehlende Modelle und Plätze, an denen Objekte falsch hoch stehen.
    aICreateSimulatedObject(title, p, requestID) {
        const {fehlt = [], schwebt = []} = this.welt.szene;
        if (fehlt.includes(title)) return this.respond('spawn', () => { throw new Error('CREATE_OBJECT_FAILED'); }, {title});
        const falsch = schwebt.find(s => Math.hypot((p.latitude - s.lat) * 111320, (p.longitude - s.lon) * 74000) < 60);
        return super.aICreateSimulatedObject(title, falsch ? {...p, altitude: p.altitude + falsch.ft} : p, requestID);
    }
    addToFacilityDefinition() { return ++this.serial; }
    requestFacilitiesListEx1(_, requestID) {
        const {bahnen, bahnAntwort} = this.welt.flug;
        if (bahnAntwort === 'stumm') return ++this.serial;
        const plaetze = bahnAntwort === 'leer' ? [] : bahnen.map(b => ({icao: b.icao, region: 'ED', latitude: b.lat, longitude: b.lon}));
        // Zweite Seite mit einem Platz außerhalb des Umkreises.
        const seiten = [plaetze, [{icao: 'EDTF', region: 'ED', latitude: 48.0208, longitude: 7.8342}]];
        seiten.forEach((airports, entryNumber) => setTimeout(() => this.emit('airportList', {requestID, entryNumber, outOf: seiten.length, arraySize: airports.length, airports}), 120 + 40 * entryNumber));
        return ++this.serial;
    }
    requestFacilityData(_, userRequestId, icao) {
        const bahnen = this.welt.flug.bahnen.filter(b => b.icao === icao);
        setTimeout(() => {
            const anzahl = new RawBuffer(4); anzahl.writeInt32(bahnen.length); anzahl.setOffset(0);
            this.emit('facilityData', {userRequestId, type: 0, data: anzahl});
            bahnen.forEach((b, itemIndex) => {
                const data = new RawBuffer(28);
                data.writeFloat64(b.lat); data.writeFloat64(b.lon); for (const x of [b.heading, b.length, b.width]) data.writeFloat32(x);
                data.setOffset(0);
                this.emit('facilityData', {userRequestId, type: 1, itemIndex, listSize: bahnen.length, data});
            });
            this.emit('facilityDataEnd', {userRequestId});
        }, 150);
        return ++this.serial;
    }
    close() { this.connected = false; this.abos.clear(); this.welt.verbindungen.delete(this); }
}

class Welt {
    constructor(flug, {uhrzeit = 10 * 3600, szene = {}} = {}) {
        Object.assign(this, {flug, szene, t: 0, nummer: 1000, objects: new Map(), verbindungen: new Set(), uhrzeit});
        this.vars = {'AMBIENT TEMPERATURE': 14, 'AMBIENT VISIBILITY': 40000, 'AMBIENT PRECIP STATE': 2, 'TITLE': 'Teststand Cessna 172', 'ATC MODEL': 'C172', 'ATC TYPE': 'Cessna', 'ATC ID': 'DTEST',
            'EMPTY WEIGHT': 1660, 'FUEL WEIGHT PER GALLON': 6, 'FUEL TOTAL CAPACITY': 56, 'FUEL LEFT CAPACITY': 28, 'FUEL RIGHT CAPACITY': 28,
            'PAYLOAD STATION COUNT': 4, 'PAYLOAD STATION WEIGHT:1': 170, 'CAMERA STATE': 2, 'SIMULATION RATE': 1, 'NUMBER OF ENGINES': 1};
        this.stand();
    }
    stand() { Object.assign(this.vars, this.flug.vars(), {'LOCAL TIME': this.uhrzeit + this.t, 'ZULU TIME': this.uhrzeit - 3600 + this.t, 'ABSOLUTE TIME': 63900000000 + this.uhrzeit + this.t}); }
    oeffnen() { const handle = new Verbindung(this); return new Promise(resolve => setTimeout(() => { this.verbindungen.add(handle); resolve({recvOpen: {}, handle}); }, 50)); }
    schritt() {
        this.t += DT;
        this.flug.schritt(); this.stand();
        for (const v of this.verbindungen) { v.moveObjects(DT); break; }
        if (this.flug.pakete) for (const v of [...this.verbindungen]) v.liefern();
    }
}
module.exports = {Welt};
