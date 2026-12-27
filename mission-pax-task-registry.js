'use strict';
// Geplante Aufgaben des Pax (docs/Pax Tasks.md): gemeinsame Namensliste. Was die KI fuellen darf, steht seit M4 allein
// bei den Werkzeugen des Antwortzugs (ga-tracker-client/tracker-mission-pax-tasks.js, Umbauplan §26.18); was die
// Engine annimmt, in mission-pax-task-engine.js.

const AIRSPACE_KINDS = Object.freeze(['alle', 'ctr', 'c', 'd', 'tmz', 'rmz', 'sperr', 'gefahr']);

module.exports = { AIRSPACE_KINDS };
