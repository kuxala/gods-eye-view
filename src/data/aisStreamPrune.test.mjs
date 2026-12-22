import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AISSTREAM_CACHE_MAX,
  AISSTREAM_PRUNE_INTERVAL_MS,
  AISSTREAM_STALE_MS,
  aisStreamCacheSize,
  aisStreamRows,
  ingestAisStreamEnvelope,
  readAisTrack,
} from '../../server/providers/vessels/ais-store.js';

const report = (mmsi, latitude = 10) => ({
  MessageType: 'PositionReport',
  Message: { PositionReport: { UserID: Number(mmsi) } },
  MetaData: {
    MMSI: mmsi,
    latitude,
    longitude: 20,
    time_utc: new Date().toISOString(),
  },
});

const mmsis = () => aisStreamRows(AISSTREAM_CACHE_MAX).map((row) => row.mmsi);

// Cases share the store's module state and run in order.
test('stale vessels are hidden between scans and deleted by the next one', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) });
  ingestAisStreamEnvelope(report('100000001', 10));
  t.mock.timers.tick(60_000);
  ingestAisStreamEnvelope(report('100000001', 11));
  assert.equal(readAisTrack('100000001').length, 2);

  // Scan runs here, one millisecond before the first vessel expires.
  t.mock.timers.tick(AISSTREAM_STALE_MS);
  ingestAisStreamEnvelope(report('100000002'));
  t.mock.timers.tick(1);
  ingestAisStreamEnvelope(report('100000003'));

  assert.equal(aisStreamCacheSize(), 3);
  assert.deepEqual(mmsis().sort(), ['100000002', '100000003']);
  assert.deepEqual(readAisTrack('100000001'), []);

  t.mock.timers.tick(AISSTREAM_PRUNE_INTERVAL_MS);
  ingestAisStreamEnvelope(report('100000003'));
  assert.equal(aisStreamCacheSize(), 2);
});

test('a vessel returning before the scan does not inherit its old track', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 2) });
  ingestAisStreamEnvelope(report('100000004', 10));
  t.mock.timers.tick(60_000);
  ingestAisStreamEnvelope(report('100000004', 11));
  t.mock.timers.tick(AISSTREAM_STALE_MS);
  ingestAisStreamEnvelope(report('100000005'));
  t.mock.timers.tick(1);
  ingestAisStreamEnvelope(report('100000004', 12));
  assert.deepEqual(readAisTrack('100000004'), []);
});

test('the cap holds between scans and overflow evicts the oldest in a batch', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 3) });
  ingestAisStreamEnvelope(report('200000000'));
  assert.equal(aisStreamCacheSize(), 1);
  t.mock.timers.tick(1);
  for (let i = 1; i < AISSTREAM_CACHE_MAX; i++)
    ingestAisStreamEnvelope(report(String(200000000 + i)));
  assert.equal(aisStreamCacheSize(), AISSTREAM_CACHE_MAX);

  ingestAisStreamEnvelope(report('300000000'));
  const evictedTo = Math.floor(AISSTREAM_CACHE_MAX * 0.95);
  assert.equal(aisStreamCacheSize(), evictedTo);
  assert.equal(mmsis().includes('200000000'), false);
  assert.equal(mmsis().includes('300000000'), true);

  // Headroom means the next new vessel does not trigger another eviction.
  ingestAisStreamEnvelope(report('300000001'));
  assert.equal(aisStreamCacheSize(), evictedTo + 1);
});
