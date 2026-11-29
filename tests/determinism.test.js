// Run: npm run test:engine
import assert from 'node:assert/strict';
import { MarketSimulator, wallTick } from '../src/engine/simulator';
import { AlertEngine } from '../src/engine/alertEngine';

const T0 = wallTick() - 1000;
const a = new MarketSimulator({ tick: T0 });
const cp = JSON.parse(JSON.stringify(a.checkpoint()));
const cps = [];
a.advanceTo(T0 + 300, (s) => cps.push(JSON.parse(JSON.stringify(s.checkpoint()))));

// 1) Replaying from a JSON checkpoint reproduces the exact same market.
const b = new MarketSimulator({ checkpoint: cp, tick: T0 + 300 });
for (const iso of Object.keys(a.countries)) {
  assert.deepEqual(b.countries[iso].cur, a.countries[iso].cur, `cur ${iso}`);
  assert.deepEqual(b.countries[iso].hist.stock, a.countries[iso].hist.stock.slice(-300), `hist ${iso}`);
}
assert.deepEqual(b.shocks, a.shocks);
assert.deepEqual(b.weather, a.weather, 'weather events');
assert.deepEqual(b.disruptions, a.disruptions, 'disruptions');
for (const id of Object.keys(a.commodities)) assert.equal(b.commodities[id].cur, a.commodities[id].cur, `commodity ${id}`);

// 2) Rebuilding from stored checkpoints (server cold start) matches without re-simulating.
const last31 = cps.slice(-31);
const c = new MarketSimulator({ checkpoint: last31[0], tick: last31[0].t, historyCap: 31 });
c.loadFromCheckpoints(last31);
assert.equal(c.tick, a.tick);
for (const iso of Object.keys(a.countries)) {
  assert.deepEqual(c.countries[iso].hist.inflation, a.countries[iso].hist.inflation.slice(-31));
  assert.deepEqual(c.countries[iso].sectorHist.retail, a.countries[iso].sectorHist.retail.slice(-31));
}
// ...and both keep producing identical ticks afterwards.
a.advanceTo(a.tick + 50); c.advanceTo(c.tick + 50);
assert.deepEqual(c.countries.PAK.cur, a.countries.PAK.cur);
assert.deepEqual(c.weather, a.weather, 'weather after cold start');
assert.deepEqual(c.disruptions, a.disruptions, 'disruptions after cold start');

// 3) Alerts agree between a full-history sim and a 31-tick server sim.
const ea = new AlertEngine(); const ec = new AlertEngine();
const ka = ea.evaluate(a, a.length - 1, 0).map((x) => `${x.key}:${x.severity}`).sort();
const kc = ec.evaluate(c, c.length - 1, 0).map((x) => `${x.key}:${x.severity}`).sort();
assert.deepEqual(kc, ka);

// 4) Default construction yields a full year of history.
const d = new MarketSimulator();
assert.equal(d.length, 365);
assert.equal(d.tick, wallTick());
console.log(`determinism OK — ${ka.length} active alerts agree; checkpoint ${JSON.stringify(cp).length} bytes`);
