'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createDialogState, HISTORY_IDLE_MS, PROPOSAL_TTL_MS, QUIET_MS} = require('./tracker-companion-dialog');

test('a proposal is only open after its question was heard, and only its own id confirms it', () => {
    let t = 1000;
    const d = createDialogState({now: () => t});
    const p0 = d.propose('set_standby', {frequenz: '119.155'}, 'Langen Information ins Standby');
    assert.equal(d.pending(), null);
    assert.equal(d.state(), 'free');
    assert.equal(d.take(p0.id), null, 'not yet asked');
    assert.ok(d.arm(p0.id));
    assert.equal(d.state(), 'awaiting');
    assert.equal(d.take('v99'), null);
    assert.ok(d.matches('set_standby', {frequenz: '119.155'}));
    assert.ok(!d.matches('set_standby', {frequenz: '118.505'}));
    const q = d.propose('set_standby', {stelle: 'Langen', frequenz: '119.155'}, 'L');
    d.arm(q.id);
    assert.ok(d.matches('set_standby', {frequenz: '119.155', stelle: 'Langen'}), 'field order is irrelevant');
    const p2 = d.propose('set_standby', {frequenz: '119.155'}, 'Langen Information ins Standby');
    d.arm(p2.id);
    const p = p2;
    assert.equal(d.take(p.id).label, 'Langen Information ins Standby');
    assert.equal(d.take(p.id), null, 'single use');
});

test('an armed proposal expires and a newer one replaces it', () => {
    let t = 0;
    const d = createDialogState({now: () => t});
    const a = d.propose('x', {}, 'A');
    d.arm(a.id);
    const b = d.propose('y', {}, 'B');
    assert.equal(d.pending(), null, 'replaced, new one not yet asked');
    assert.equal(d.arm(a.id), false);
    d.arm(b.id);
    t += PROPOSAL_TTL_MS;
    assert.equal(d.pending(), null);
});

test('history keeps eight turns and is forgotten after a long silence; quiet is a separate flag', () => {
    let t = 0;
    const d = createDialogState({now: () => t});
    for (let i = 0; i < 10; i++) { t += 1000; d.remember('u' + i, 'm' + i); }
    assert.equal(d.recent().length, 8);
    assert.equal(d.recent()[0].user, 'u2');
    d.setQuiet(true);
    assert.equal(d.state(), 'quiet');
    t += QUIET_MS - 1;
    assert.equal(d.quiet(), true);
    d.clear();
    assert.equal(d.quiet(), false);
    t += HISTORY_IDLE_MS + 1;
    assert.deepEqual(d.recent(), []);
});

test('quiet ends on its own after ten minutes (field test v732)', () => {
    let t = 0;
    const d = createDialogState({now: () => t});
    d.setQuiet(true);
    t += QUIET_MS - 1;
    assert.equal(d.state(), 'quiet');
    t += 1;
    assert.equal(d.quiet(), false);
    assert.equal(d.state(), 'free');
    d.setQuiet(true);
    d.setQuiet(false);
    assert.equal(d.quiet(), false);
});
