'use strict';
// Intercom-Aufnahme im Audiothread (Umbauplan §23.12). Der fruehere ScriptProcessor lief im Hauptthread: hing der
// laenger als einen Block, wurden Tonstuecke ueberschrieben. Hier kopiert der Audiothread jeden Block selbst; haengt
// das Fenster, warten die Bloecke in der Nachrichtenschlange.
// Je Block: Ton, Nummer des ersten Werts (Audiouhr) und Uhrzeit am Blockende, gemessen im Audiothread.
const BLOCK = 2048;
class PaxTalkRecorder extends AudioWorkletProcessor {
  constructor() { super(); this.block = new Float32Array(BLOCK); this.used = 0; this.frame = 0; this.at = 0; }
  send() {
    const data = this.used === BLOCK ? this.block : this.block.slice(0, this.used);
    this.port.postMessage({ data, frame: this.frame, at: this.at }, [data.buffer]);
    this.block = new Float32Array(BLOCK); this.used = 0;
  }
  process(inputs) {
    const input = inputs[0] && inputs[0][0], length = input ? input.length : 128;
    // Springt die Audiouhr, beginnt ein neuer Block: die Luecke bleibt an den Nummern erkennbar.
    if (this.used && (currentFrame !== this.frame + this.used || this.used + length > BLOCK)) this.send();
    if (!this.used) this.frame = currentFrame;
    if (input) this.block.set(input, this.used); // ohne Eingang: Nullen, wie ein stiller Kanal
    this.used += length; this.at = Date.now();
    if (this.used >= BLOCK) this.send();
    return true;
  }
}
registerProcessor('pax-talk-recorder', PaxTalkRecorder);
