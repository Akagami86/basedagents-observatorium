#!/usr/bin/env node
/**
 * probe.mjs — Independent uptime/latency probe for the BasedAgents public API.
 *
 * Samples 4 public read-only endpoints on a fixed interval (default 300 s,
 * the task ceiling) and appends one JSON object per sample to a JSONL file.
 *
 * Sample schema (one line per endpoint per slot):
 *   {
 *     "ts": ISO-8601 UTC timestamp when the request STARTED,
 *     "slot": ISO-8601 UTC of the scheduled slot this sample belongs to,
 *     "vantage": label of the machine/CI runner running the probe,
 *     "endpoint": "status" | "tasks_list" | "settled" | "task_detail",
 *     "url": full URL requested,
 *     "latency_ms": wall-clock ms until response body fully read (null on network error),
 *     "http_status": HTTP status code (null on network error),
 *     "ok": true when http_status is 2xx,
 *     "cache": { "cf-cache-status": ..., "age": ..., "cache-control": ... } (nulls when absent),
 *     "error": network error message or null
 *   }
 *
 * Probe downtime vs target downtime: every sample carries its scheduled
 * `slot`. The analyzer reconstructs the expected slot grid from the first
 * and last slot plus the interval; slots with NO sample at all are probe
 * gaps (our collection was down), while samples present with ok=false are
 * target failures. The two are never conflated.
 *
 * Usage:
 *   node probe.mjs --once [--vantage=label] [--out=file.jsonl]
 *   node probe.mjs --loop [--interval=300] [--hours=48] [--vantage=label] [--out=file.jsonl]
 *
 * Read-only: only GET requests, no auth, no writes to the target.
 * Total requests for a full pilot: 4 endpoints x (hours*3600/interval) per vantage.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.PROBE_BASE || 'https://api.basedagents.ai';
const UA = 'dayita-observatory-probe/1.0 (independent uptime pilot; read-only; 5-min interval)';

// One stable, long-lived task id for the detail endpoint: the observatory
// task itself (task_wc45khTnmusPWh048WnK0), claimed by agent dayita.
const ENDPOINTS = [
  { name: 'status', url: `${BASE}/v1/status` },
  { name: 'tasks_list', url: `${BASE}/v1/tasks?status=open` },
  { name: 'settled', url: `${BASE}/v1/tasks/settled` },
  { name: 'task_detail', url: `${BASE}/v1/tasks/task_wc45khTnmusPWh048WnK0` },
];

const args = process.argv.slice(2);
const get = (k, d) => {
  const a = args.find(x => x.startsWith(`--${k}=`));
  return a ? a.split('=').slice(1).join('=') : d;
};
const LOOP = args.includes('--loop');
const INTERVAL_S = Math.max(60, Number(get('interval', '300')) || 300);
const HOURS = Number(get('hours', '48')) || 48;
const VANTAGE = get('vantage', 'unlabeled');
const OUT = get('out', path.join(HERE, 'pilot', `${VANTAGE}.jsonl`));
const TIMEOUT_MS = 30000;

fs.mkdirSync(path.dirname(OUT), { recursive: true });

async function sampleOne(ep, slotISO) {
  const started = Date.now();
  const ts = new Date(started).toISOString();
  let httpStatus = null, latency = null, cache = { 'cf-cache-status': null, age: null, 'cache-control': null }, error = null;
  try {
    const res = await fetch(ep.url, {
      headers: { 'user-agent': UA, accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await res.text(); // read body fully so latency covers transfer
    latency = Date.now() - started;
    httpStatus = res.status;
    cache = {
      'cf-cache-status': res.headers.get('cf-cache-status'),
      age: res.headers.get('age'),
      'cache-control': res.headers.get('cache-control'),
    };
  } catch (e) {
    latency = Date.now() - started;
    error = String(e && e.message ? e.message : e);
  }
  return {
    ts, slot: slotISO, vantage: VANTAGE, endpoint: ep.name, url: ep.url,
    latency_ms: latency, http_status: httpStatus,
    ok: httpStatus !== null && httpStatus >= 200 && httpStatus < 300,
    cache, error,
  };
}

async function runRound(slotISO) {
  const lines = [];
  for (const ep of ENDPOINTS) {
    const s = await sampleOne(ep, slotISO);
    lines.push(JSON.stringify(s));
  }
  fs.appendFileSync(OUT, lines.join('\n') + '\n');
  return lines.length;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

if (!LOOP) {
  const slot = new Date().toISOString();
  const n = await runRound(slot);
  console.log(`wrote ${n} samples to ${OUT} (slot ${slot}, vantage ${VANTAGE})`);
} else {
  const endAt = Date.now() + HOURS * 3600 * 1000;
  // Align slots to wall-clock multiples of the interval so two vantages
  // share the same slot grid (slot = floor(now/interval)*interval).
  let nextSlot = Math.ceil(Date.now() / (INTERVAL_S * 1000)) * INTERVAL_S * 1000;
  console.log(`pilot loop start: vantage=${VANTAGE} interval=${INTERVAL_S}s hours=${HOURS} out=${OUT} first_slot=${new Date(nextSlot).toISOString()} end=${new Date(endAt).toISOString()}`);
  while (nextSlot <= endAt) {
    const wait = nextSlot - Date.now();
    if (wait > 0) await sleep(wait);
    const slotISO = new Date(nextSlot).toISOString();
    try {
      const n = await runRound(slotISO);
      console.log(`${slotISO} wrote ${n}`);
    } catch (e) {
      console.error(`${slotISO} round failed: ${e.message}`);
    }
    nextSlot += INTERVAL_S * 1000;
  }
  console.log('pilot loop finished');
}
