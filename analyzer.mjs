#!/usr/bin/env node
/**
 * analyzer.mjs — Turns probe JSONL samples into an availability/latency report.
 *
 * Usage:
 *   node analyzer.mjs [--interval=300] file1.jsonl [file2.jsonl ...]
 *
 * Output (stdout, JSON):
 *   {
 *     "generated_at", "interval_s", "total_requests",
 *     "window": { "first_slot", "last_slot", "expected_slots" },
 *     "per_endpoint": [ { "endpoint", "samples", "availability_pct",
 *                         "p50_ms", "p95_ms", "incidents": [...] } ],
 *     "probe_gaps": [ { "vantage", "from_slot", "to_slot", "missing_slots" } ],
 *     "vantages": [...]
 *   }
 *
 * Definitions:
 * - Expected slots: the grid first_slot..last_slot step interval_s, per vantage.
 * - Probe gap: an expected slot with no sample from that vantage at all
 *   (our collector was down) — reported separately, never counted as target downtime.
 * - Target failure: a sample present with ok=false (non-2xx or network error).
 * - Incident: a maximal run of consecutive failing slots for one endpoint
 *   (across vantages: a slot counts as failing when ANY vantage saw a failure;
 *   vantage_agreement records how many vantages failed in that window).
 * - availability_pct: ok samples / present samples per endpoint (probe gaps excluded).
 */
import fs from 'node:fs';

const args = process.argv.slice(2);
const intervalArg = args.find(a => a.startsWith('--interval='));
const INTERVAL_S = intervalArg ? Number(intervalArg.split('=')[1]) || 300 : 300;
const files = args.filter(a => !a.startsWith('--'));
if (!files.length) { console.error('usage: node analyzer.mjs [--interval=300] file.jsonl [...]'); process.exit(1); }

const samples = [];
for (const f of files) {
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { samples.push(JSON.parse(line)); } catch { /* skip torn line */ }
  }
}
samples.sort((a, b) => a.slot.localeCompare(b.slot));

const vantages = [...new Set(samples.map(s => s.vantage))];
const endpoints = [...new Set(samples.map(s => s.endpoint))];
const slotMs = s => Date.parse(s);
const firstSlot = samples[0]?.slot, lastSlot = samples[samples.length - 1]?.slot;
const expectedSlots = firstSlot ? Math.floor((slotMs(lastSlot) - slotMs(firstSlot)) / (INTERVAL_S * 1000)) + 1 : 0;

function pct(sorted, p) {
  if (!sorted.length) return null;
  const i = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[i];
}

// Probe gaps per vantage: expected slots with zero samples from that vantage.
const probeGaps = [];
for (const v of vantages) {
  const present = new Set(samples.filter(s => s.vantage === v).map(s => s.slot));
  let runStart = null, runLen = 0;
  for (let i = 0; i < expectedSlots; i++) {
    const slot = new Date(slotMs(firstSlot) + i * INTERVAL_S * 1000).toISOString();
    if (!present.has(slot)) { if (!runStart) runStart = slot; runLen++; }
    else if (runStart) {
      probeGaps.push({ vantage: v, from_slot: runStart, to_slot: new Date(slotMs(slot) - INTERVAL_S * 1000).toISOString(), missing_slots: runLen });
      runStart = null; runLen = 0;
    }
  }
  if (runStart) probeGaps.push({ vantage: v, from_slot: runStart, to_slot: lastSlot, missing_slots: runLen });
}

const perEndpoint = endpoints.map(ep => {
  const rows = samples.filter(s => s.endpoint === ep);
  const okRows = rows.filter(s => s.ok);
  const lat = okRows.map(s => s.latency_ms).filter(x => x !== null).sort((a, b) => a - b);
  // Incidents: consecutive failing slots (any vantage).
  const bySlot = new Map();
  for (const r of rows) {
    if (!bySlot.has(r.slot)) bySlot.set(r.slot, []);
    bySlot.get(r.slot).push(r);
  }
  const slotsSorted = [...bySlot.keys()].sort();
  const incidents = [];
  let cur = null;
  for (const slot of slotsSorted) {
    const rs = bySlot.get(slot);
    const failing = rs.filter(r => !r.ok);
    if (failing.length) {
      if (!cur) cur = { from_slot: slot, to_slot: slot, failing_slots: 0, vantages_failed: new Set(), responses_seen: new Set() };
      cur.to_slot = slot; cur.failing_slots++;
      failing.forEach(r => { cur.vantages_failed.add(r.vantage); cur.responses_seen.add(r.error ? `network: ${r.error}` : `HTTP ${r.http_status}`); });
    } else if (cur) { incidents.push(cur); cur = null; }
  }
  if (cur) incidents.push(cur);
  return {
    endpoint: ep,
    samples: rows.length,
    availability_pct: rows.length ? Math.round((okRows.length / rows.length) * 10000) / 100 : null,
    p50_ms: pct(lat, 50), p95_ms: pct(lat, 95),
    incidents: incidents.map(i => ({
      from_slot: i.from_slot, to_slot: i.to_slot, failing_slots: i.failing_slots,
      vantage_agreement: `${i.vantages_failed.size}/${vantages.length}`,
      responses_seen: [...i.responses_seen],
    })),
  };
});

console.log(JSON.stringify({
  generated_at: new Date().toISOString(),
  interval_s: INTERVAL_S,
  total_requests: samples.length,
  window: { first_slot: firstSlot, last_slot: lastSlot, expected_slots: expectedSlots },
  vantages, per_endpoint: perEndpoint, probe_gaps: probeGaps,
}, null, 2));
