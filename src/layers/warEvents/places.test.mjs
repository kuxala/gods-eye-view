import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveRowPlaces } from './places.js';
import { createIranWarTimelineSource } from './source.js';

const KHAMENEI = {
  date: 'Feb 28, 2026',
  title: 'Khamenei killed in opening strikes',
  description: 'd',
};

test('site-provided places win over the fork table and map precision to H/A/U', () => {
  const resolved = resolveRowPlaces({
    ...KHAMENEI,
    id: '2026-02-28-khamenei-killed-in-opening-strikes',
    kind: 'israel-strike',
    places: [
      { name: 'Tehran (site)', lat: 35.7, lon: 51.4, precision: 'exact' },
      { name: 'Isfahan', lat: 32.65, lon: 51.67, precision: 'region', kind: 'us-strike' },
    ],
  });
  assert.deepEqual(resolved, {
    key: '2026-02-28-khamenei-killed-in-opening-strikes',
    kind: 'israel-strike',
    places: [
      { name: 'Tehran (site)', at: [35.7, 51.4], c: 'H' },
      { name: 'Isfahan', at: [32.65, 51.67], c: 'U', kind: 'us-strike' },
    ],
  });
});

// Review Focus #5
test('an explicit empty places array is not placeable, not unplaced', () => {
  assert.deepEqual(
    resolveRowPlaces({ id: '2026-09-25-dcas', date: 'Sep 25, 2026', title: 't', description: 'd', kind: 'loss', places: [] }),
    { key: '2026-09-25-dcas', kind: 'loss', places: [] },
  );
});

// Review Focus #5
test('malformed site places are skipped and a missing kind becomes unattributed', () => {
  const resolved = resolveRowPlaces({
    id: '2026-09-01-x',
    date: 'Sep 1, 2026',
    title: 't',
    description: 'd',
    places: [null, { name: 'bad', lat: null, lon: 51 }, { name: 'ok', lat: 30, lon: 50, precision: 'weird' }],
  });
  assert.deepEqual(resolved, {
    key: '2026-09-01-x',
    kind: 'unattributed',
    places: [{ name: 'ok', at: [30, 50], c: 'U' }],
  });
});

test('rows without places fall back to the frozen table', () => {
  const resolved = resolveRowPlaces(KHAMENEI);
  assert.equal(resolved.key, 'Feb 28, 2026:khamenei killed in opening strikes');
  assert.equal(resolved.kind, 'us-strike');
  assert.equal(resolved.places[0].name, 'Tehran');
});

test('rows with neither site places nor a table entry are unplaced', () => {
  assert.equal(resolveRowPlaces({ date: 'Sep 29, 2026', title: 'Unknown', description: 'd' }), null);
});

test('the timeline source keeps id, kind and places and leaves legacy rows as-is', async () => {
  const payload = [
    { id: 'a', date: 'Feb 28, 2026', title: 't', description: 'd', kind: 'loss', places: [] },
    { date: 'Mar 1, 2026', title: 't2', description: 'd2' },
  ];
  const source = createIranWarTimelineSource({
    fetchImpl: async () => ({ ok: true, json: async () => payload }),
  });
  assert.deepEqual(await source.getSnapshot(), payload);
});
