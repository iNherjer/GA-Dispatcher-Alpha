'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createConversation,maskAddress}=require('./tracker-companion-conversation');

test('C18 bounded chronological context expires after inactivity and never crosses instances',()=>{
    let time=100;
    const c=createConversation(()=>time);
    for(let i=0;i<12;i++) { time++; c.remember('p'+i,'a'+i); }
    assert.deepEqual(c.recent(time),[]);
    assert.deepEqual(c.recent(++time).map(r=>r.pilot),['p8','p9','p10','p11']);
    assert.deepEqual(createConversation(()=>time).recent(time),[]);
    c.remember('p'.repeat(240),'r'.repeat(500));
    time++;
    c.remember('q'.repeat(240),'s'.repeat(500));
    assert.equal(c.recent(++time).length,1);
    time+=15*60000;
    assert.deepEqual(c.recent(time),[]);
    c.remember('p','r');
    time--;
    assert.deepEqual(c.recent(time),[]);
});

test('C18 punctuation isolates direct address and the cooldown ends after six replies or ten minutes',()=>{
    let time=100;
    const c=createConversation(()=>time);
    assert.equal(maskAddress('Ich kenne Tom. Thomas, komm her.','Tom'),'Ich kenne Tom. Thomas, komm her.');
    assert.equal(maskAddress('Tom, ja, Tom!','Tom'),'…, ja, …!');
    assert.equal(maskAddress('Ja, A+B (1)!','A+B (1)'),'Ja, …!');
    c.heard('Ich kenne Tom.','Tom');
    assert.ok(c.allowAddress());
    c.heard('Ja, Tom!','Tom');
    for(let i=0;i<6;i++) {
        assert.equal(c.allowAddress(),false);
        c.heard('Ja.','Tom');
    }
    assert.ok(c.allowAddress());
    c.heard('Tom, klar.','Tom');
    time+=600000;
    assert.ok(c.allowAddress());
});
