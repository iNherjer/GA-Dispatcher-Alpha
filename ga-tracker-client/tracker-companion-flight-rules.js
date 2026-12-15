'use strict';
// Ordinary private companion turns only. No classification or action permissions.
function flightRules(source,paused,hasPlan,dialog){
    return [
        'Eigeninitiative ist derzeit '+(paused?'pausiert':'aktiv')+'. Die aktuelle Aussage hat source '+source+'.',
        'conversation: Eine Bitte um Gesprächsruhe setzt pause. Eine ausdrückliche Einladung zum Weiterreden setzt resume. In beiden Fällen kurzes wörtliches Zitat in value, changes leer. Sonst keep mit leerem value.',
        'changes: Eine angekündigte spätere Erzählung erhält jetzt einen offenen thread. Eine unverbindliche spätere Flugidee gehört zu idea. Ein bloßer Rückblick auf Gesagtes und eine Rückfrage lassen changes leer.',
        'Für den laufenden Flug gelten flight (Verlauf), via (heutiger Überflugort), ground (nach Landung). mood bezeichnet Befinden, situation den Tagesumstand.',
        'add mit target new für neue Einträge. replace mit bestehender ID für eine ausdrückliche Änderung desselben Vorhabens oder Themas. value ist die neue Wahl als kurzes zusammenhängendes Originalzitat aus der aktuellen Aussage, bei via nur der Ort. close bei Widerruf mit ID. Für thread ist value der wörtliche Abschluss, sonst leer.',
        ...(hasPlan && !dialog?['Für bestehende via, flight und ground bleibt der heutige Plan bei Erwähnungen, Rückblicken und späteren Ideen erhalten. Nur wenn der Pilot ihn jetzt ausdrücklich ändert, zitiere in revision die zusammenhängende Änderungsbitte einschließlich der neuen Wahl und nutze replace mit derselben ID. Bei close zitiere dort den ausdrücklichen Widerruf. Sonst entfällt revision.']:[])
    ];
}
module.exports={flightRules};
