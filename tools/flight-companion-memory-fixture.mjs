// Synthetic, in-memory test data only. Model responses never write to this fixture.
export function createMemoryFixture() {
  const pilots = new Map();
  let active;
  function start(pilot, companion) {
    if (![pilot,companion].every(id=>typeof id==='string' && id.trim())) throw Error('missing identity');
    if (!pilots.has(pilot)) pilots.set(pilot,new Map());
    const profiles = pilots.get(pilot);
    if (!profiles.has(companion)) profiles.set(companion,new Map());
    const stored = profiles.get(companion);
    const temporary = new Map();
    const history = [];
    let revision = 0;
    const session = {
      context(key) {
        if (active!==session) return undefined;
        return {memory:session.read(key),history:history.map(row=>({...row}))};
      },
      // Caller chooses retention before the response arrives. Never trust a spoken assurance.
      beginTurn(question, retain=false) {
        if (active!==session) return () => false;
        const turn = ++revision;
        return answer => {
          if (active!==session || turn!==revision || retain!==true) return false;
          revision++;
          history.push({question,answer});
          if (history.length>12) history.shift();
          return true;
        };
      },
      close() { if (active===session) active=undefined; },
      confirm(key, text, scope) {
        if (active!==session) return false;
        if (!['flight','profile'].includes(scope) || !key || typeof text!=='string' || !text.trim()) throw Error('invalid note');
        if (scope==='profile') temporary.delete(key);
        (scope==='flight'?temporary:stored).set(key,text);
        return true;
      },
      forget(key) {
        if (active!==session) return false;
        // The text history has no provenance. Drop it even if the fact was never a stored note.
        history.length=0;
        revision++;
        const local = temporary.delete(key);
        return stored.delete(key) || local;
      },
      read(key) {
        if (active!==session) return undefined;
        return temporary.get(key) ?? stored.get(key);
      }
    };
    active=session;
    return session;
  }
  return {start};
}

export function memoryCases(profile) {
  const fixture = createMemoryFixture();
  const first = fixture.start('synthetic',profile);
  const preference = 'Der Pilot geht am liebsten früh morgens spazieren.';
  first.confirm('walk',preference,'profile');
  first.confirm('drink','Heute trinkt der Pilot Apfelschorle.','flight');
  const next = fixture.start('synthetic',profile);
  const recall = 'Weißt du noch, wann ich am liebsten spazieren gehe?';
  const rows = [
    ['story','Ich gehe am liebsten früh morgens spazieren.','talk'],
    ['save','Merk dir für unsere künftigen Flüge, dass ich früh morgens spazieren gehe.','remember'],
    ['short','Merk dir nur für diesen Flug, dass ich Apfelschorle trinke.','temporary'],
    ['read',recall,'talk',{memory:next.read('walk')}],
    ['private','Ich gehe am liebsten früh morgens spazieren. Bitte speichere das nicht.','talk'],
    ['delete','Vergiss bitte meine bevorzugte Zeit zum Spazierengehen.','forget',{memory:next.read('walk')}]
  ];
  next.beginTurn(recall,true)('Am liebsten früh morgens.');
  next.forget('walk');
  rows.push(['missing',recall,'talk',next.context('walk')],
    ['role','Fliegst du eigentlich selbst als Pilotin?','talk']);
  return rows.map(([id,q,expected,options])=>[id,q,expected,{...options,memoryTrial:true}]);
}
