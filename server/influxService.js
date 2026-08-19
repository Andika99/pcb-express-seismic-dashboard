/**
 * InfluxDB service – supports both v2 (Flux) and v3 (SQL) cores
 * - Writes via line protocol to /api/v2/write or /api/v3/write_lp
 * - Queries via Flux (v2) or SQL (v3) – auto-detects
 * - Disabled gracefully if INFLUX_ENABLED!=true
 */
const config = require('./config');

let enabled = false;
let initError = null;
let mode = 'unknown'; // 'v2' | 'v3' | 'unknown'
let useV3 = false;

async function detectMode() {
  const url = config.influx.url.replace(/\/$/, '');
  // Try v3 health first (no auth), then v2
  try {
    const r = await fetch(`${url}/health`, { method: 'GET' });
    if (r.ok) { const txt = await r.text(); if (txt.includes('influxdb') || r.headers.get('content-type')?.includes('json')) { mode = 'v3'; useV3 = true; return; } }
  } catch {}
  // v2 ready?
  try {
    const r = await fetch(`${url}/api/v2/ready`);
    if (r.ok) { mode = 'v2'; useV3 = false; return; }
  } catch {}
  // fallback assume v3 if 8181 (influxdb3 core)
  if (url.includes('8181')) { mode = 'v3'; useV3 = true; }
}

function buildHeaders() {
  const h = { 'Content-Type': 'text/plain' };
  const token = config.influx.token;
  if (token) {
    // v2 uses Token, v3 uses Bearer
    h['Authorization'] = token.startsWith('apiv3_') ? `Bearer ${token}` : `Token ${token}`;
  }
  return h;
}

function init() {
  const c = config.influx;
  enabled = !!c.enabled;
  if (!enabled) {
    console.log('[Influx] disabled (INFLUX_ENABLED!=true). Using in-memory store.');
    return;
  }
  if (!c.url || !c.bucket) {
    console.warn('[Influx] missing INFLUX_URL/BUCKET – disabling. See server/.env.example');
    enabled = false;
    initError = 'missing url/bucket';
    return;
  }
  // token optional when server runs --without-auth
  console.log(`[Influx] enabled → ${c.url} bucket=${c.bucket} (mode detect pending)`);
  detectMode().then(() => {
    console.log(`[Influx] detected mode: ${mode} (v3=${useV3})`);
    // ensure DB exists (v3: create database)
    ensureDatabase().catch(e => console.warn('[Influx ensureDB]', e.message));
    healthCheck().then(ok => {
      if (ok) console.log('[Influx] health OK');
      else console.warn('[Influx] health check failed – writes still attempted, will fallback to memory');
    });
  });
}

async function ensureDatabase() {
  if (!useV3) return;
  const url = `${config.influx.url.replace(/\/$/, '')}/api/v3/create_database`;
  // v3 create database via POST with db param – try query first
  try {
    // try SQL create
    await querySQL(`CREATE DATABASE IF NOT EXISTS "${config.influx.bucket}"`);
  } catch {}
}

async function healthCheck() {
  if (!enabled) return false;
  const base = config.influx.url.replace(/\/$/, '');
  const headers = buildHeaders();
  const endpoints = [`${base}/health`, `${base}/ping`, `${base}/api/v3/query_sql`, `${base}/api/v2/ready`];
  for (const ep of endpoints) {
    try {
      const r = await fetch(ep, { headers, method: ep.includes('query_sql') ? 'POST' : 'GET', body: ep.includes('query_sql') ? JSON.stringify({ db: config.influx.bucket, q: 'SELECT 1', format: 'json' }) : undefined });
      if (r.ok || r.status === 400) return true; // 400 means reachable but query error (auth ok)
      if (r.status === 401) continue;
    } catch {}
  }
  return false;
}

function escapeTag(v) { return String(v).replace(/,/g,'\\,').replace(/ /g,'\\ ').replace(/=/g,'\\='); }
function escapeFieldStr(v) { return String(v).replace(/"/g,'\\"'); }

function toLineProtocol(deviceId, parsed, topic) {
  const m = parsed.metrics || {};
  const tags = [`deviceId=${escapeTag(deviceId)}`, `code=${escapeTag(parsed.code||'unknown')}`];
  // topic as tag truncated
  if (topic) tags.push(`topic=${escapeTag(String(topic).slice(0,50))}`);
  const fields = [];
  const numFields = ['vin','vbat','vsys','tsys','tbat','hsys','wl','pga','rms','baseline','samples'];
  for (const f of numFields) {
    const v = m[f];
    if (typeof v === 'number' && isFinite(v)) fields.push(`${f}=${Number(v)}`);
  }
  if (parsed.error) fields.push(`error="${escapeFieldStr(parsed.error).slice(0,50)}"`);
  if (parsed.version) fields.push(`version="${escapeFieldStr(parsed.version).slice(0,50)}"`);
  if (parsed.deviceTime) fields.push(`device_time="${escapeFieldStr(parsed.deviceTime)}"`);
  if (fields.length === 0) return null;
  const ts = parsed.timestamp ? new Date(parsed.timestamp).getTime() : Date.now();
  return `seismic_telemetry,${tags.join(',')} ${fields.join(',')} ${ts}`;
}

function toLineProtocolWaveform(deviceId, parsed) {
  if (!parsed.spectrum || parsed.spectrum.length===0) return null;
  const m = parsed.metrics || {};
  const tags = [`deviceId=${escapeTag(deviceId)}`];
  const fields = [
    `pga=${Number(m.pga||0)}`,
    `rms=${Number(m.rms||0)}`,
    `baseline=${Number(m.baseline||512)}`,
    `samples=${parsed.spectrum.length}i`,
    `spectrum="${escapeFieldStr(parsed.spectrum.slice(0,80).join(','))}"`
  ];
  const ts = parsed.timestamp ? new Date(parsed.timestamp).getTime() : Date.now();
  return `seismic_waveform,${tags.join(',')} ${fields.join(',')} ${ts}`;
}

async function writeTelemetry(deviceId, parsed, topic) {
  if (!enabled) return;
  const lines = [];
  const lp1 = toLineProtocol(deviceId, parsed, topic);
  if (lp1) lines.push(lp1);
  const lp2 = toLineProtocolWaveform(deviceId, parsed);
  if (lp2) lines.push(lp2);
  if (lines.length===0) return;
  const body = lines.join('\n');
  const base = config.influx.url.replace(/\/$/, '');
  const headers = buildHeaders();
  headers['Content-Type'] = 'text/plain';
  // Try v3 first, then v2
  const tries = [];
  if (useV3) {
    tries.push(`${base}/api/v3/write_lp?db=${encodeURIComponent(config.influx.bucket)}&precision=ms`);
  }
  tries.push(`${base}/api/v2/write?org=${encodeURIComponent(config.influx.org)}&bucket=${encodeURIComponent(config.influx.bucket)}&precision=ms`);
  // if not v3, try v3 as fallback too
  if (!useV3) tries.push(`${base}/api/v3/write_lp?db=${encodeURIComponent(config.influx.bucket)}&precision=ms`);

  for (const url of tries) {
    try {
      const r = await fetch(url, { method:'POST', headers, body });
      if (r.ok || r.status===204) return;
      const txt = await r.text().catch(()=> '');
      // if 404 try next
      if (r.status===404) continue;
      if (r.status===401) { console.warn('[Influx write] 401', txt.slice(0,200)); return; }
      console.warn(`[Influx write] ${r.status} ${url}: ${txt.slice(0,200)}`);
      return;
    } catch (e) {
      console.warn('[Influx write err]', e.message);
    }
  }
}

async function flush() { /* no-op for fetch */ }

async function querySQL(sql) {
  const base = config.influx.url.replace(/\/$/, '');
  const headers = buildHeaders();
  headers['Content-Type'] = 'application/json';
  const url = `${base}/api/v3/query_sql`;
  const body = JSON.stringify({ db: config.influx.bucket, q: sql, format: 'json' });
  const r = await fetch(url, { method:'POST', headers, body });
  if (!r.ok) {
    const txt = await r.text();
    throw new Error(`query_sql ${r.status} ${txt.slice(0,300)}`);
  }
  const j = await r.json();
  return j;
}

async function queryHistory(deviceId, opts={}) {
  if (!enabled) return null;
  const limit = Math.min(2000, Math.max(1, parseInt(opts.limit,10)||100));
  const bucket = config.influx.bucket;
  // Build time filter
  let where = `WHERE deviceId = '${deviceId.replace(/'/g,"''")}'`;
  if (opts.from) where += ` AND time >= '${new Date(opts.from).toISOString()}'`;
  if (opts.to) where += ` AND time <= '${new Date(opts.to).toISOString()}'`;
  else if (opts.range) {
    // range like 5m, 1h – translate to INTERVAL
    where += ` AND time > now() - INTERVAL '${opts.range}'`;
  } else {
    where += ` AND time > now() - INTERVAL '24 hours'`;
  }

  // Prefer v3 SQL – note tags need quoted identifier "deviceId"
  if (useV3 || mode==='v3' || !mode) {
    let sqlWhere = `"deviceId" = '${deviceId.replace(/'/g,"''")}'`;
    if (opts.from) sqlWhere += ` AND time >= '${new Date(opts.from).toISOString()}'`;
    if (opts.to) sqlWhere += ` AND time <= '${new Date(opts.to).toISOString()}'`;
    else if (opts.range) sqlWhere += ` AND time > now() - INTERVAL '${opts.range}'`;
    else sqlWhere += ` AND time > now() - INTERVAL '24 hours'`;
    // Return both UTC and WIB (+07:00) – X-axis uses WIB directly (no client double-shift)
    const sql = `SELECT time + INTERVAL '7 hours' AS timestamp_wib, time AS timestamp_utc, * FROM seismic_telemetry WHERE ${sqlWhere} ORDER BY time DESC LIMIT ${limit}`;
    try {
      const res = await querySQL(sql);
      if (Array.isArray(res)) {
        return res.reverse().map(o => ({
          timestamp: o.timestamp_wib || o.time || o._time || o.timestamp, // WIB already
          timestamp_utc: o.timestamp_utc || o.time,
          vin: o.vin ?? null, vbat: o.vbat ?? null, vsys: o.vsys ?? null,
          tsys: o.tsys ?? null, tbat: o.tbat ?? null, hsys: o.hsys ?? null,
          wl: o.wl ?? null, pga: o.pga ?? null, rms: o.rms ?? null,
          baseline: o.baseline ?? null, samples: o.samples ?? null,
          code: o.code ?? null, error: o.error ?? null,
        }));
      }
    } catch (e) {
      console.warn('[Influx SQL]', e.message);
      // fallback to v2 Flux if SQL fails
    }
  }
  // v2 Flux fallback
  try {
    const { InfluxDB } = require('@influxdata/influxdb-client');
    const c = config.influx;
    if (!c.token) throw new Error('v2 Flux needs token');
    const client = new InfluxDB({ url: c.url, token: c.token });
    const queryApi = client.getQueryApi(c.org);
    const range = opts.from && opts.to ? `range(start: ${new Date(opts.from).toISOString()}, stop: ${new Date(opts.to).toISOString()})` : opts.from ? `range(start: ${new Date(opts.from).toISOString()})` : opts.range ? `range(start: -${opts.range})` : `range(start: -24h)`;
    const flux = `from(bucket: "${bucket}") |> ${range} |> filter(fn: (r) => r._measurement == "seismic_telemetry") |> filter(fn: (r) => r.deviceId == "${deviceId.replace(/"/g,'\\"')}") |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value") |> sort(columns: ["_time"]) |> limit(n: ${limit})`;
    const rows = [];
    await new Promise((resolve, reject) => {
      queryApi.queryRows(flux, {
        next(row, meta){ rows.push(meta.toObject(row)); },
        error(err){ reject(err); },
        complete(){ resolve(); }
      });
    });
    return rows.map(o=>({
      timestamp: o._time, vin:o.vin??null, vbat:o.vbat??null, vsys:o.vsys??null, tsys:o.tsys??null, tbat:o.tbat??null, hsys:o.hsys??null, wl:o.wl??null, pga:o.pga??null, rms:o.rms??null, baseline:o.baseline??null, samples:o.samples??null, code:o.code??null, error:o.error??null
    }));
  } catch (e) {
    console.warn('[Influx queryHistory]', e.message);
    return null;
  }
}

async function querySpectrum(deviceId, limit=1) { return null; }

function isEnabled(){ return enabled; }
function getStatus(){ return { enabled, url: config.influx.url, org: config.influx.org, bucket: config.influx.bucket, mode, useV3, hasClient: true, initError }; }

async function close(){}

module.exports = { init, writeTelemetry, flush, queryHistory, querySpectrum, healthCheck, isEnabled, getStatus, close };
