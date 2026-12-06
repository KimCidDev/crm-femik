// =============================================================================
// CRM FEMIK × Zoho Calendar — Edge Function "zoho-calendar" (Supabase, Deno)
//
// Uma função só, com várias ações:
//   GET  ?code=…&state=…        callback do OAuth (o Zoho volta aqui depois do "Aceitar")
//   POST { action: 'status' }    quem está ligado e o estado da sincronização
//   POST { action: 'connect' }   devolve o endereço de autorização do Zoho para quem pediu
//   POST { action: 'disconnect' }
//   POST { action: 'calendars' } lista os calendários da conta de quem pediu (para escolher o Femik Planning)
//   POST { action: 'set_calendar', uid, name }   só o administrador
//   POST { action: 'sync' }      Zoho → CRM e CRM → Zoho (o cron chama a cada 5 min com x-cron-secret)
//   POST { action: 'push', task_id }             envia uma tarefa agora (depois de gravar no CRM)
//   POST { action: 'delete_event', task_id }     apaga o evento antes de excluir a tarefa
//
// Os tokens ficam só na tabela zoho_connections (sem acesso pelo navegador).
// Publicar com "Verify JWT" DESLIGADO: o callback do Zoho não traz sessão; a
// própria função confere a sessão (JWT) do usuário ou o x-cron-secret.
//
// Secrets (Edge Functions → Secrets):
//   ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET   da Zoho API Console (cliente "Server-based")
//   ZOHO_ACCOUNTS_URL   https://accounts.zohocloud.ca   (data center do Canadá)
//   CRM_URL             https://kimciddev.github.io/crm-femik/
//   CRON_SECRET         senha longa aleatória (a mesma do zoho-cron.sql)
//   ZOHO_STATE_SECRET   outra senha longa aleatória (assina o pedido de autorização)
//   ZOHO_CALENDAR_API   opcional: força a base da API (ex.: https://calendar.zohocloud.ca/api/v1)
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem em todas as funções.
// =============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string, d = '') => Deno.env.get(k) ?? d;
const SB_URL = env('SUPABASE_URL');
const SERVICE_KEY = env('SUPABASE_SERVICE_ROLE_KEY');
const CLIENT_ID = env('ZOHO_CLIENT_ID');
const CLIENT_SECRET = env('ZOHO_CLIENT_SECRET');
const ACCOUNTS = env('ZOHO_ACCOUNTS_URL', 'https://accounts.zohocloud.ca').replace(/\/+$/, '');
const CAL_API_OVERRIDE = env('ZOHO_CALENDAR_API').replace(/\/+$/, '');
const CRM_URL = env('CRM_URL', 'https://kimciddev.github.io/crm-femik/');
const CRON_SECRET = env('CRON_SECRET');
const STATE_SECRET = env('ZOHO_STATE_SECRET') || CLIENT_SECRET;
const REDIRECT_URI = env('ZOHO_REDIRECT_URI', `${SB_URL}/functions/v1/zoho-calendar`);
const DEFAULT_CAL_NAME = 'Femik Planning';
const SCOPES = 'ZohoCalendar.calendar.READ,ZohoCalendar.event.ALL';
const ADMIN_EMAIL = 'kim@femik.ca';
const PAST_DAYS = 30;
const FUTURE_DAYS = 90;
const DAY = 86400000;

// Base da API do Calendar por data center (location devolvido pelo callback).
// O do Canadá (ca) NÃO está na documentação: a função testa os candidatos e guarda o que respondeu.
const API_BY_LOCATION: Record<string, string> = {
  us: 'https://calendar.zoho.com/api/v1',
  eu: 'https://calendar.zoho.eu/api/v1',
  in: 'https://calendar.zoho.in/api/v1',
  au: 'https://calendar.zoho.com.au/api/v1',
  jp: 'https://calendar.zoho.jp/api/v1',
  ca: 'https://calendar.zohocloud.ca/api/v1',
  sa: 'https://calendar.zoho.sa/api/v1',
  uk: 'https://calendar.zoho.uk/api/v1',
};

const admin = createClient(SB_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

class HttpError extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}
class ZohoError extends Error {
  constructor(public status: number, public body: unknown, msg: string) { super(msg); }
}

// --- tipos ------------------------------------------------------------------------
type Row = Record<string, any>;
type Conn = {
  user_id: string; zoho_email: string; accounts_server: string; location: string; api_base: string;
  auth_scheme: string; refresh_token: string; access_token: string | null; access_expires_at: string | null;
  calendar_uid: string | null; last_error: string;
};
type ZEvent = {
  uid: string; title: string; description: string; has_description: boolean; all_day: boolean;
  start_at: string | null; end_at: string | null; start_date: string | null; end_date: string | null;
  tz: string; etag: string | null; modified_at: string | null; organizer: string; recurring: boolean;
  deleted: boolean; marker: { lead_id: string | null; task_id: string | null } | null;
};
type Stats = { events: number; applied: number; removed: number; pushed: number; linked: number; errors: string[] };

// =============================================================================
// Datas e fusos
// =============================================================================
const pad = (n: number) => String(n).padStart(2, '0');
const fmtUtc = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
const compact = (isoDate: string) => isoDate.slice(0, 10).replace(/-/g, '');
const ymd = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const ms = (v: string | null | undefined) => (v ? Date.parse(v) : NaN);
const sameInstant = (a: string | null | undefined, b: string | null | undefined) =>
  (!a && !b) || (!!a && !!b && ms(a) === ms(b));

function validTz(tz: string | null | undefined): tz is string {
  if (!tz) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
}
function tzParts(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, sec: Number(p.second) };
}
function tzOffsetMs(d: Date, tz: string) {
  const p = tzParts(d, tz);
  const asUtc = Date.UTC(+p.date.slice(0, 4), +p.date.slice(5, 7) - 1, +p.date.slice(8, 10), +p.time.slice(0, 2), +p.time.slice(3, 5), p.sec);
  return asUtc - Math.floor(d.getTime() / 1000) * 1000;
}
// "2026-12-10" + "14:00" no fuso "America/Edmonton" → instante UTC
function zonedToUtc(date: string, time: string, tz: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const off = tzOffsetMs(new Date(guess), tz);
  let t = guess - off;
  const off2 = tzOffsetMs(new Date(t), tz);
  if (off2 !== off) t = guess - off2;
  return new Date(t);
}
// Formatos do Zoho: "20221130T233000+0530", "20221130T061401Z", "20170718T205000" (hora do fuso), "20221130", epoch ms
function parseZoho(v: unknown, tz?: string): { date?: string; at?: Date } {
  if (v === null || v === undefined || v === '') return {};
  const s = String(v);
  if (/^\d{12,13}$/.test(s)) return { at: new Date(Number(s)) };
  let m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return { date: `${m[1]}-${m[2]}-${m[3]}` };
  m = s.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z|[+-]\d{4})?$/);
  if (!m) { const d = new Date(s); return isNaN(+d) ? {} : { at: d }; }
  const [, y, mo, d, h, mi, sec = '00', zone] = m;
  if (zone === 'Z') return { at: new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec)) };
  if (zone) {
    const sign = zone[0] === '-' ? -1 : 1;
    const off = sign * (+zone.slice(1, 3) * 60 + +zone.slice(3, 5));
    return { at: new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec) - off * 60000) };
  }
  return { at: zonedToUtc(`${y}-${mo}-${d}`, `${h}:${mi}`, validTz(tz) ? tz : 'UTC') };
}
const human = (date: string, time: string, tz: string) =>
  `${date.split('-').reverse().join('/')}${time ? ' ' + time : ''}${tz ? ` (${tz})` : ''}`;

// =============================================================================
// Marcador na descrição: [CRM:FEMIK lead_id=… task_id=…]
// =============================================================================
const MARKER_RE = /\[CRM:FEMIK lead_id=([0-9a-f-]*) task_id=([0-9a-f-]*)\]/i;
const MARKER_RE_G = /\s*\[CRM:FEMIK[^\]]*\]\s*/gi;
const stripMarker = (s: string) => s.replace(MARKER_RE_G, '\n').trim();
// compara textos ignorando diferenças de espaço/quebra de linha que o Zoho possa introduzir
const sameText = (a: string, b: string) =>
  String(a || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim() === String(b || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim();
const markerFor = (t: Row) => `[CRM:FEMIK lead_id=${t.lead_id || ''} task_id=${t.id}]`;

function normEvent(e: Row): ZEvent {
  const dt = e.dateandtime || {};
  const tz = String(dt.timezone || e.timezone || '');
  const allDay = e.isallday === true || e.isallday === 'true';
  const s = parseZoho(dt.start ?? e.start, tz);
  const en = parseZoho(dt.end ?? e.end, tz);
  const desc = String(e.description ?? '');
  const mk = desc.match(MARKER_RE);
  const dateOf = (p: { date?: string; at?: Date }) => p.date || (p.at ? tzParts(p.at, validTz(tz) ? tz : 'UTC').date : null);
  return {
    uid: e.uid ? String(e.uid) : '',
    title: String(e.title ?? ''),
    description: desc,
    has_description: Object.prototype.hasOwnProperty.call(e, 'description'),
    all_day: allDay,
    start_at: !allDay && s.at ? s.at.toISOString() : null,
    end_at: !allDay && en.at ? en.at.toISOString() : null,
    start_date: allDay ? dateOf(s) : null,
    end_date: allDay ? dateOf(en) : null,
    tz,
    etag: e.etag !== undefined && e.etag !== null ? String(e.etag) : null,
    modified_at: parseZoho(e.lastmodifiedtime).at?.toISOString() ?? null,
    organizer: String(e.organizer ?? ''),
    recurring: !!(e.rrule || e.recurrenceid || e.isrepeat === true),
    deleted: e.estatus === 'deleted',
    marker: mk ? { lead_id: mk[1] || null, task_id: mk[2] || null } : null,
  };
}

// =============================================================================
// OAuth: estado assinado, troca do código, renovação do token
// =============================================================================
const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
async function hmac(data: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(STATE_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function makeState(userId: string) {
  const payload = b64url(enc.encode(JSON.stringify({ u: userId, t: Date.now(), n: crypto.randomUUID() })));
  return `${payload}.${await hmac(payload)}`;
}
async function readState(state: string | null): Promise<{ u: string } | null> {
  if (!state || !state.includes('.')) return null;
  const [payload, sig] = state.split('.');
  if (!safeEqual(sig, await hmac(payload))) return null;
  try {
    const o = JSON.parse(fromB64url(payload));
    if (!o.u || Date.now() - o.t > 20 * 60000) return null;
    return o;
  } catch { return null; }
}

function zohoMsg(body: any): string {
  if (!body) return '';
  if (Array.isArray(body.error)) return body.error.map((x: any) => x.description || x.message || x.code || JSON.stringify(x)).join('; ');
  if (body.error && typeof body.error === 'object') return body.error.description || body.error.message || JSON.stringify(body.error);
  return body.message || body.error || body.raw || '';
}

async function saveConn(conn: Conn, patch: Partial<Conn>) {
  Object.assign(conn, patch);
  const { error } = await admin.from('zoho_connections').update(patch).eq('user_id', conn.user_id);
  dbCheck(error, 'gravar zoho_connections');
}

async function accessToken(conn: Conn): Promise<string> {
  if (conn.access_token && conn.access_expires_at && ms(conn.access_expires_at) > Date.now() + 60000) return conn.access_token;
  const q = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: conn.refresh_token, client_id: CLIENT_ID, client_secret: CLIENT_SECRET });
  const res = await fetch(`${conn.accounts_server}/oauth/v2/token?${q}`, { method: 'POST' });
  const b = await res.json().catch(() => ({}));
  if (!res.ok || !b.access_token) {
    const msg = b.error === 'invalid_code'
      ? 'A ligação ao Zoho expirou ou foi revogada: ligue de novo.'
      : `O Zoho recusou renovar o acesso (${b.error || res.status}).`;
    await saveConn(conn, { last_error: msg });
    throw new Error(msg);
  }
  await saveConn(conn, {
    access_token: b.access_token,
    access_expires_at: new Date(Date.now() + (Number(b.expires_in) || 3600) * 1000).toISOString(),
    last_error: '',
  });
  return b.access_token;
}

// Chamada à API do Calendar. eventdata/range vão como query param URL-encoded.
// Cabeçalho: a documentação não mostra o formato; testa "Zoho-oauthtoken" e depois "Bearer"
// e guarda o que funcionou na ligação.
async function zfetch(conn: Conn, method: string, path: string, opts: { query?: Row; headers?: Row } = {}) {
  const token = await accessToken(conn);
  const qs = Object.entries(opts.query || {})
    .map(([k, v]) => `${k}=${encodeURIComponent(typeof v === 'string' ? v : JSON.stringify(v))}`).join('&');
  const url = `${conn.api_base}${path}${qs ? '?' + qs : ''}`;
  const schemes = conn.auth_scheme ? [conn.auth_scheme] : ['Zoho-oauthtoken', 'Bearer'];
  let lastErr: ZohoError | null = null;
  for (const scheme of schemes) {
    const res = await fetch(url, { method, headers: { Authorization: `${scheme} ${token}`, Accept: 'application/json', ...(opts.headers || {}) } });
    const text = await res.text();
    let body: any;
    try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text.slice(0, 300) }; }
    if (!res.ok || (body && body.error && !body.events && !body.calendars)) {
      lastErr = new ZohoError(res.status, body, zohoMsg(body) || `HTTP ${res.status}`);
      if (res.status === 401 && !conn.auth_scheme) continue;
      throw lastErr;
    }
    if (!conn.auth_scheme) await saveConn(conn, { auth_scheme: scheme });
    return body;
  }
  throw lastErr ?? new Error('Falha na chamada ao Zoho.');
}
const isNotFound = (e: unknown) =>
  e instanceof ZohoError && (e.status === 404 || /not\s*found|does not exist|no such|invalid.*event|NOT_FOUND/i.test(e.message));

async function listCalendars(conn: Conn): Promise<Row[]> {
  try {
    const b = await zfetch(conn, 'GET', '/calendars', { query: { category: 'all' } });
    if (Array.isArray(b.calendars)) return b.calendars;
  } catch (e) { if (!(e instanceof ZohoError) || e.status >= 500 || e.status === 401) throw e; }
  // sem "category=all": junta os próprios e os partilhados
  const out: Row[] = [];
  for (const category of ['own', 'others', 'group']) {
    try {
      const b = await zfetch(conn, 'GET', '/calendars', { query: { category } });
      for (const c of b.calendars || []) if (!out.some((x) => x.uid === c.uid)) out.push(c);
    } catch { /* categoria não suportada */ }
  }
  return out;
}

// Descobre a base da API do Calendar deste data center.
async function discoverApi(conn: Conn): Promise<Row[]> {
  const host = new URL(conn.accounts_server).hostname;
  const cands = [
    CAL_API_OVERRIDE,
    API_BY_LOCATION[conn.location],
    `https://${host.replace(/^accounts\./, 'calendar.')}/api/v1`,
  ].filter((v, i, a) => v && a.indexOf(v) === i);
  const errs: string[] = [];
  for (const base of cands) {
    conn.api_base = base;
    try {
      const b = await zfetch(conn, 'GET', '/calendars');
      if (Array.isArray(b.calendars)) return await listCalendars(conn);
      errs.push(`${base}: resposta sem calendários`);
    } catch (e) { errs.push(`${base}: ${(e as Error).message}`); }
  }
  conn.api_base = '';
  throw new Error(`Não encontrei a API do Zoho Calendar. Tentativas: ${errs.join(' | ')}`);
}

const norm = (s: string) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
// Erro do banco = erro de verdade (antes passava em silêncio e a ligação parecia feita)
function dbCheck(error: { message: string } | null, what: string) {
  if (error) {
    console.error(`DB ${what}:`, error.message);
    throw new Error(`Banco (${what}): ${error.message}`);
  }
}
async function getSettings(): Promise<Row> {
  const { data, error } = await admin.from('calendar_settings').select('*').eq('id', 1).maybeSingle();
  dbCheck(error, 'ler calendar_settings');
  if (data) return data;
  const ins = await admin.from('calendar_settings').insert({ id: 1 });
  dbCheck(ins.error, 'criar calendar_settings');
  return { id: 1, calendar_uid: null, calendar_name: DEFAULT_CAL_NAME, owner_user_id: null };
}

// Encontra o uid do Femik Planning visto por esta conta (pelo uid guardado; senão, pelo nome).
async function resolveCalendar(conn: Conn, cals?: Row[]): Promise<string | null> {
  const s = await getSettings();
  const list = cals || await listCalendars(conn);
  const byUid = s.calendar_uid ? list.find((c) => c.uid === s.calendar_uid) : null;
  const byName = list.find((c) => norm(c.name) === norm(s.calendar_name || DEFAULT_CAL_NAME));
  const hit = byUid || byName;
  if (!hit) { await saveConn(conn, { calendar_uid: null }); return null; }
  await saveConn(conn, { calendar_uid: hit.uid });
  if (!s.calendar_uid) {
    const { error } = await admin.from('calendar_settings').update({
      calendar_uid: hit.uid, calendar_name: hit.name || DEFAULT_CAL_NAME, owner_user_id: conn.user_id, api_base: conn.api_base, updated_at: new Date().toISOString(),
    }).eq('id', 1);
    dbCheck(error, 'gravar calendar_settings');
  }
  return hit.uid;
}

async function allConns(): Promise<Conn[]> {
  const { data, error } = await admin.from('zoho_connections').select('*');
  dbCheck(error, 'ler zoho_connections');
  return (data || []) as Conn[];
}
// Conta usada na sincronização automática: a que escolheu o calendário, a do Kim, ou qualquer uma.
async function syncConn(): Promise<Conn | null> {
  const s = await getSettings();
  const conns = await allConns();
  const order = [
    ...conns.filter((c) => c.user_id === s.owner_user_id),
    ...conns.filter((c) => c.zoho_email === ADMIN_EMAIL && c.user_id !== s.owner_user_id),
    ...conns.filter((c) => c.user_id !== s.owner_user_id && c.zoho_email !== ADMIN_EMAIL),
  ];
  for (const c of order) {
    if (c.last_error && /ligue de novo/.test(c.last_error)) continue;
    if (c.calendar_uid) return c;
    try { if (await resolveCalendar(c)) return c; } catch { /* tenta a próxima */ }
  }
  return null;
}
async function connFor(userId: string | null | undefined): Promise<Conn | null> {
  if (userId) {
    const { data } = await admin.from('zoho_connections').select('*').eq('user_id', userId).maybeSingle();
    const c = data as Conn | null;
    if (c && !/ligue de novo/.test(c.last_error || '')) {
      if (c.calendar_uid) return c;
      try { if (await resolveCalendar(c)) return c; } catch { /* usa a da sincronização */ }
    }
  }
  return syncConn();
}

// =============================================================================
// Espelho, aplicação Zoho → CRM, envio CRM → Zoho
// =============================================================================
const calPath = (conn: Conn) => `/calendars/${encodeURIComponent(conn.calendar_uid || '')}/events`;

function mirrorRow(ev: ZEvent, task: Row | null, now: string) {
  return {
    id: ev.uid, title: ev.title, description: stripMarker(ev.description), all_day: ev.all_day,
    start_at: ev.start_at, end_at: ev.end_at, start_date: ev.start_date, end_date: ev.end_date, tz: ev.tz,
    etag: ev.etag, modified_at: ev.modified_at, organizer: ev.organizer, recurring: ev.recurring,
    task_id: task?.id || null, lead_id: task?.lead_id || null, seen_at: now,
  };
}

async function addInteraction(leadId: string | null, summary: string) {
  if (!leadId) return;
  await admin.from('interactions').insert({ lead_id: leadId, type: 'nota', summary, at: new Date().toISOString(), user_id: null });
}

// Zoho → CRM: aplica título, descrição, data/hora e duração do evento na tarefa.
async function applyZohoToTask(task: Row, ev: ZEvent, stats: Stats) {
  const now = new Date().toISOString();
  const patch: Row = {
    zoho_event_uid: ev.uid, zoho_etag: ev.etag, zoho_modified_at: ev.modified_at,
    cal_status: 'ok', cal_error: '', cal_synced_at: now,
  };
  const changes: string[] = [];
  if (ev.title && !sameText(ev.title, task.title)) { patch.title = ev.title.trim(); changes.push('título'); }
  if (ev.has_description) {
    const notes = stripMarker(ev.description);
    if (!sameText(notes, task.notes || '')) { patch.notes = notes; changes.push('descrição'); }
  }
  let moved = false;
  if (ev.all_day && ev.start_date) {
    if (task.start_at || task.due_date !== ev.start_date) {
      Object.assign(patch, { due_date: ev.start_date, due_time: '', start_at: null });
      moved = true;
    }
  } else if (ev.start_at) {
    const dur = ev.end_at ? Math.max(5, Math.round((ms(ev.end_at) - ms(ev.start_at)) / 60000)) : task.duration_min;
    if (!sameInstant(ev.start_at, task.start_at)) {
      const tz = validTz(ev.tz) ? ev.tz : (validTz(task.tz) ? task.tz : 'UTC');
      const p = tzParts(new Date(ev.start_at), tz);
      Object.assign(patch, { start_at: ev.start_at, due_date: p.date, due_time: p.time, tz, duration_min: dur });
      moved = true;
    } else if (dur && dur !== task.duration_min) {
      patch.duration_min = dur; changes.push(`duração ${task.duration_min || '—'} → ${dur} min`);
    }
  }
  const from = human(task.due_date, task.due_time || '', task.tz || '');
  const to = moved ? human(patch.due_date, patch.due_time || '', patch.tz || task.tz || '') : '';
  if (moved) changes.unshift(`data/hora ${from} → ${to}`);
  if (changes.length) {
    patch.history = [...(task.history || []), {
      at: now, by: 'zoho', action: moved ? 'due_changed' : 'edited', due_from: task.due_date, due: patch.due_date ?? task.due_date,
      note: `Alterada no Zoho Calendar: ${changes.join('; ')}`,
    }];
  }
  const { error } = await admin.from('tasks').update(patch).eq('id', task.id);
  dbCheck(error, 'atualizar tarefa');
  Object.assign(task, patch);
  if (changes.length) stats.applied++;
  if (task.lead_id && (moved || patch.title)) {
    if (task.mandatory && !task.done) {
      const lp: Row = { next_action_date: task.due_date };
      if (patch.title) lp.next_action = task.title;
      await admin.from('leads').update(lp).eq('id', task.lead_id);
    }
    if (moved) await addInteraction(task.lead_id, `Reunião reagendada no Zoho Calendar: ${task.title}\n${from} → ${to}`);
  }
}

// Evento apagado no Zoho: a tarefa continua; avisa para reagendar.
async function markRemoved(task: Row, stats: Stats) {
  const now = new Date().toISOString();
  await admin.from('tasks').update({
    zoho_event_uid: null, zoho_etag: null, cal_status: 'removed', cal_error: '', cal_synced_at: now,
    history: [...(task.history || []), { at: now, by: 'zoho', action: 'edited', note: 'Reunião removida do calendário — reagendar' }],
  }).eq('id', task.id);
  await admin.from('zoho_events').delete().eq('id', task.zoho_event_uid);
  if (!task.done) await addInteraction(task.lead_id, `Reunião removida do Zoho Calendar — reagendar: ${task.title}`);
  stats.removed++;
}

async function getEvent(conn: Conn, uid: string): Promise<ZEvent | null> {
  try {
    const b = await zfetch(conn, 'GET', `${calPath(conn)}/${encodeURIComponent(uid)}`, { headers: { Accept: 'application/json+large' } });
    const raw = (b.events || [])[0];
    if (!raw) return null;
    const ev = normEvent(raw);
    return ev.deleted ? null : ev;
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}
async function getEventRaw(conn: Conn, uid: string): Promise<Row | null> {
  try {
    const b = await zfetch(conn, 'GET', `${calPath(conn)}/${encodeURIComponent(uid)}`, { headers: { Accept: 'application/json+large' } });
    return (b.events || [])[0] || null;
  } catch (e) { if (isNotFound(e)) return null; throw e; }
}

// Campos do evento que o CRM não gere e que o PUT (substitui tudo) tem de manter.
const PRESERVE = ['location', 'isprivate', 'url', 'color', 'transparency', 'reminders', 'attendees'];

function eventData(task: Row) {
  const notes = String(task.notes || '').trim();
  const description = `${notes}${notes ? '\n\n' : ''}${markerFor(task)}`;
  const tz = validTz(task.tz) ? task.tz : 'America/Edmonton';
  if (task.start_at) {
    const s = new Date(task.start_at);
    const e = new Date(s.getTime() + (Number(task.duration_min) || 60) * 60000);
    return { title: task.title, description, isallday: false, dateandtime: { timezone: tz, start: fmtUtc(s), end: fmtUtc(e) } };
  }
  // dia inteiro (a documentação não diz se o fim é inclusivo: usa o mesmo dia, como nos exemplos)
  return { title: task.title, description, isallday: true, dateandtime: { timezone: tz, start: compact(task.due_date), end: compact(task.due_date) } };
}

// CRM → Zoho: cria ou atualiza o evento da tarefa (ler → alterar → enviar tudo, com etag).
async function pushTask(conn: Conn, task: Row, stats: Stats): Promise<string> {
  const now = new Date().toISOString();
  const base = eventData(task);
  let res: any;
  if (task.zoho_event_uid) {
    const raw = await getEventRaw(conn, task.zoho_event_uid);
    const cur = raw ? normEvent(raw) : null;
    if (!cur || cur.deleted) { await markRemoved(task, stats); return 'removed'; }
    // last-write-wins: mudou no Zoho depois da alteração no CRM → vence o Zoho
    if (cur.etag !== task.zoho_etag && cur.modified_at && task.cal_local_at && ms(cur.modified_at) > ms(task.cal_local_at)) {
      await applyZohoToTask(task, cur, stats);
      await admin.from('zoho_events').upsert(mirrorRow(cur, task, now));
      return 'zoho_won';
    }
    const extra: Row = {};
    for (const k of PRESERVE) if (raw![k] !== undefined && raw![k] !== null && raw![k] !== '') extra[k] = raw![k];
    const put = (data: Row) => zfetch(conn, 'PUT', `${calPath(conn)}/${encodeURIComponent(task.zoho_event_uid)}`, { query: { eventdata: data } });
    try {
      res = await put({ ...extra, ...base, etag: cur.etag });
    } catch (e) {
      if (!(e instanceof ZohoError) || e.status >= 500 || e.status === 401) throw e;
      // etag desatualizado ou campo preservado recusado: relê e tenta só com os campos do CRM
      const again = await getEvent(conn, task.zoho_event_uid);
      if (!again) { await markRemoved(task, stats); return 'removed'; }
      res = await put({ ...base, etag: again.etag });
    }
  } else {
    res = await zfetch(conn, 'POST', calPath(conn), { query: { eventdata: base } });
  }
  const raw = (res.events || [])[0];
  const ev = raw ? normEvent(raw) : null;
  if (!ev || !ev.uid) throw new Error('O Zoho não devolveu o evento criado.');
  // 1) liga sempre o evento (nunca criar duplicado); 2) só marca "ok" se ninguém mexeu entretanto
  await admin.from('tasks').update({ zoho_event_uid: ev.uid, zoho_etag: ev.etag, zoho_modified_at: ev.modified_at, cal_synced_at: now }).eq('id', task.id);
  let q = admin.from('tasks').update({ cal_status: 'ok', cal_error: '' }).eq('id', task.id);
  q = task.cal_local_at ? q.eq('cal_local_at', task.cal_local_at) : q.is('cal_local_at', null);
  await q;
  await admin.from('zoho_events').upsert(mirrorRow({ ...ev, title: base.title, description: base.description, has_description: true }, task, now));
  stats.pushed++;
  return task.zoho_event_uid ? 'updated' : 'created';
}

// Envia uma tarefa com trava (cron e navegador ao mesmo tempo não criam dois eventos).
async function pushOne(taskId: string, stats: Stats, preferUser?: string | null): Promise<string> {
  const now = new Date();
  const { data: claimed, error: claimErr } = await admin.from('tasks')
    .update({ cal_lock_until: new Date(now.getTime() + 90000).toISOString() })
    .eq('id', taskId)
    .or(`cal_lock_until.is.null,cal_lock_until.lt."${now.toISOString()}"`)
    .select('*');
  dbCheck(claimErr, 'travar tarefa');
  const task = claimed?.[0];
  if (!task) return 'busy';
  try {
    if (!task.cal_sync || !['pending', 'error'].includes(task.cal_status)) return 'nothing';
    const conn = await connFor(preferUser || task.updated_by || task.created_by);
    if (!conn) throw new Error('Ninguém tem o Zoho Calendar ligado com acesso ao Femik Planning.');
    return await pushTask(conn, task, stats);
  } catch (e) {
    const msg = (e as Error).message.slice(0, 300);
    await admin.from('tasks').update({ cal_status: 'error', cal_error: msg, cal_synced_at: new Date().toISOString() }).eq('id', taskId);
    stats.errors.push(`${task.title}: ${msg}`);
    return 'error';
  } finally {
    await admin.from('tasks').update({ cal_lock_until: null }).eq('id', taskId);
  }
}

// =============================================================================
// Sincronização completa
// =============================================================================
async function pull(conn: Conn, stats: Stats, t0: string) {
  const today = Date.parse(t0.slice(0, 10) + 'T00:00:00Z');
  const from = ymd(new Date(today - PAST_DAYS * DAY));
  const to = ymd(new Date(today + FUTURE_DAYS * DAY));
  // janelas de até 31 dias (limite da API)
  const seen = new Map<string, ZEvent>();
  for (let a = Date.parse(from + 'T00:00:00Z'); a <= Date.parse(to + 'T00:00:00Z'); a += 31 * DAY) {
    const b = Math.min(a + 30 * DAY, Date.parse(to + 'T00:00:00Z'));
    const body = await zfetch(conn, 'GET', calPath(conn), {
      query: { range: { start: compact(ymd(new Date(a))), end: compact(ymd(new Date(b))) } },
      headers: { Accept: 'application/json+large' },
    });
    for (const raw of body.events || []) {
      const ev = normEvent(raw);
      if (ev.uid && !ev.deleted) seen.set(ev.uid, ev);
    }
  }
  stats.events = seen.size;

  const { data: tasks, error: tErr } = await admin.from('tasks').select('*').or('zoho_event_uid.not.is.null,cal_sync.eq.true');
  dbCheck(tErr, 'ler tarefas');
  const byUid = new Map<string, Row>();
  const byId = new Map<string, Row>();
  for (const t of tasks || []) { byId.set(t.id, t); if (t.zoho_event_uid) byUid.set(t.zoho_event_uid, t); }

  const rows: Row[] = [];
  const handled = new Set<string>();
  for (const ev of seen.values()) {
    let task = byUid.get(ev.uid) || null;
    if (!task && ev.marker?.task_id && !ev.recurring) {
      const t = byId.get(ev.marker.task_id);
      if (t && !t.zoho_event_uid) {
        // evento criado pelo CRM cuja ligação não chegou a ser gravada: liga agora
        await admin.from('tasks').update({ zoho_event_uid: ev.uid, zoho_etag: ev.etag, zoho_modified_at: ev.modified_at, cal_synced_at: t0 }).eq('id', t.id);
        Object.assign(t, { zoho_event_uid: ev.uid, zoho_etag: ev.etag, zoho_modified_at: ev.modified_at });
        byUid.set(ev.uid, t);
        stats.linked++;
        task = t;
      }
    }
    if (task) {
      handled.add(task.id);
      if (ev.etag !== task.zoho_etag) {
        const localNewer = task.cal_status === 'pending' && task.cal_local_at && (!ev.modified_at || ms(task.cal_local_at) > ms(ev.modified_at));
        if (!localNewer) await applyZohoToTask(task, ev, stats);
      }
    }
    rows.push(mirrorRow(ev, task, t0));
  }
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await admin.from('zoho_events').upsert(rows.slice(i, i + 200));
    dbCheck(error, 'gravar zoho_events');
  }

  // eventos ligados que sumiram da janela: confirma um a um (apagado → aviso; movido → aplica)
  const inner = (d: string | null) => !!d && d > from && d < to;
  for (const t of tasks || []) {
    if (!t.zoho_event_uid || handled.has(t.id) || seen.has(t.zoho_event_uid)) continue;
    const when = t.start_at ? ymd(new Date(t.start_at)) : t.due_date;
    if (!inner(when)) continue;
    const ev = await getEvent(conn, t.zoho_event_uid);
    if (!ev) await markRemoved(t, stats);
    else {
      if (ev.etag !== t.zoho_etag) await applyZohoToTask(t, ev, stats);
      await admin.from('zoho_events').upsert(mirrorRow(ev, t, t0));
    }
  }

  // espelho: tira o que não veio nesta janela e o que já saiu dela
  const fromIso = from + 'T00:00:00Z';
  const toIso = to + 'T23:59:59Z';
  await admin.from('zoho_events').delete().lt('seen_at', t0).gte('start_at', fromIso).lte('start_at', toIso);
  await admin.from('zoho_events').delete().lt('seen_at', t0).gte('start_date', from).lte('start_date', to);
  await admin.from('zoho_events').delete().lt('start_at', fromIso);
  await admin.from('zoho_events').delete().lt('start_date', from);
}

async function runSync(source: string) {
  const now = new Date();
  const { data: got, error: lockErr } = await admin.from('calendar_settings')
    .update({ sync_lock_until: new Date(now.getTime() + 140000).toISOString() })
    .eq('id', 1)
    .or(`sync_lock_until.is.null,sync_lock_until.lt."${now.toISOString()}"`)
    .select('id');
  dbCheck(lockErr, 'travar sincronização');
  if (!got?.length) return { ok: true, skipped: true, message: 'Já há uma sincronização a correr.' };

  const t0 = now.toISOString();
  const stats: Stats = { events: 0, applied: 0, removed: 0, pushed: 0, linked: 0, errors: [] };
  let ok = true;
  let message = '';
  try {
    const conn = await syncConn();
    if (!conn) throw new Error('Ninguém ligou o Zoho Calendar com acesso ao "Femik Planning" ainda.');
    await pull(conn, stats, t0);
    const { data: pend } = await admin.from('tasks').select('id, cal_status, cal_synced_at, updated_by').eq('cal_sync', true).in('cal_status', ['pending', 'error']);
    for (const t of pend || []) {
      // erro: tenta de novo a cada 30 minutos
      if (t.cal_status === 'error' && t.cal_synced_at && Date.now() - ms(t.cal_synced_at) < 30 * 60000) continue;
      await pushOne(t.id, stats, t.updated_by);
    }
    message = `${stats.events} eventos lidos · ${stats.applied} alterações do Zoho · ${stats.pushed} enviadas · ${stats.removed} removidas`;
    if (stats.errors.length) { ok = false; message += ` · ${stats.errors.length} erro(s): ${stats.errors.slice(0, 3).join(' | ')}`; }
  } catch (e) {
    ok = false;
    message = (e as Error).message;
  } finally {
    await admin.from('calendar_settings').update({
      sync_lock_until: null, last_sync_at: new Date().toISOString(), last_sync_ok: ok, last_sync_message: message.slice(0, 500),
    }).eq('id', 1);
  }
  return { ok, source, message, stats };
}

// =============================================================================
// Quem chama
// =============================================================================
async function identify(req: Request): Promise<{ cron: boolean; user: Row | null }> {
  const cron = req.headers.get('x-cron-secret');
  if (cron && CRON_SECRET && safeEqual(cron, CRON_SECRET)) return { cron: true, user: null };
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) throw new HttpError(401, 'Sem sessão.');
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) throw new HttpError(401, 'Sessão inválida. Entre de novo no CRM.');
  const { data: prof } = await admin.from('profiles').select('*').eq('id', data.user.id).maybeSingle();
  if (!prof || prof.active === false) throw new HttpError(403, 'Conta sem acesso ao CRM.');
  return { cron: false, user: prof };
}

async function oauthCallback(url: URL) {
  const back = (status: string, msg = '') =>
    new Response(null, { status: 302, headers: { Location: `${CRM_URL}#/agenda?zoho=${status}${msg ? `&msg=${encodeURIComponent(msg.slice(0, 300))}` : ''}` } });
  const err = url.searchParams.get('error');
  if (err) return back('erro', err === 'access_denied' ? 'Autorização recusada no Zoho.' : `Zoho: ${err}`);
  const st = await readState(url.searchParams.get('state'));
  if (!st) return back('erro', 'O pedido expirou. Tente ligar de novo.');
  const code = url.searchParams.get('code');
  if (!code) return back('erro', 'O Zoho não devolveu o código de autorização.');
  let accounts = (url.searchParams.get('accounts-server') || ACCOUNTS).replace(/\/+$/, '');
  if (!/^https:\/\/accounts\.zoho(cloud)?\.[a-z.]{2,12}$/i.test(accounts)) accounts = ACCOUNTS;
  const location = (url.searchParams.get('location') || '').toLowerCase();

  const q = new URLSearchParams({ grant_type: 'authorization_code', client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: REDIRECT_URI, code });
  const res = await fetch(`${accounts}/oauth/v2/token?${q}`, { method: 'POST' });
  const b = await res.json().catch(() => ({}));
  if (!b.access_token) return back('erro', `O Zoho recusou a autorização (${b.error || res.status}).`);
  if (!b.refresh_token) return back('erro', 'O Zoho não devolveu o refresh token. Remova o acesso do CRM em accounts.zohocloud.ca e ligue de novo.');

  const { data: prof } = await admin.from('profiles').select('id, email').eq('id', st.u).maybeSingle();
  if (!prof) return back('erro', 'Usuário do CRM não encontrado.');
  const conn: Conn = {
    user_id: prof.id, zoho_email: prof.email || '', accounts_server: accounts, location, api_base: '', auth_scheme: '',
    refresh_token: b.refresh_token, access_token: b.access_token,
    access_expires_at: new Date(Date.now() + (Number(b.expires_in) || 3600) * 1000).toISOString(),
    calendar_uid: null, last_error: '',
  };
  const up = await admin.from('zoho_connections').upsert({ ...conn, connected_at: new Date().toISOString() });
  if (up.error) {
    console.error('DB gravar ligação:', up.error.message);
    return back('erro', `Autorizado no Zoho, mas o banco recusou gravar a ligação: ${up.error.message}`);
  }
  try {
    const cals = await discoverApi(conn);
    await saveConn(conn, { api_base: conn.api_base, auth_scheme: conn.auth_scheme });
    const uid = await resolveCalendar(conn, cals);
    if (!uid) return back('sem_calendario');
  } catch (e) {
    await saveConn(conn, { last_error: (e as Error).message.slice(0, 300) });
    return back('erro', (e as Error).message);
  }
  return back('ok');
}

async function status(user: Row | null) {
  const s = await getSettings();
  const conns = await allConns();
  return {
    ok: true,
    settings: { calendar_uid: s.calendar_uid, calendar_name: s.calendar_name, owner_user_id: s.owner_user_id, last_sync_at: s.last_sync_at, last_sync_ok: s.last_sync_ok, last_sync_message: s.last_sync_message },
    connections: conns.map((c) => ({ user_id: c.user_id, zoho_email: c.zoho_email, connected_at: (c as Row).connected_at, has_calendar: !!c.calendar_uid, last_error: c.last_error })),
    me: user ? conns.some((c) => c.user_id === user.id) : false,
    redirect_uri: REDIRECT_URI,
  };
}

// =============================================================================
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  try {
    if (req.method === 'GET' && (url.searchParams.has('code') || url.searchParams.has('error'))) return await oauthCallback(url);
    if (req.method !== 'POST') return json({ ok: true, service: 'zoho-calendar' });
    if (!CLIENT_ID || !CLIENT_SECRET) throw new HttpError(500, 'Faltam os secrets ZOHO_CLIENT_ID / ZOHO_CLIENT_SECRET na função.');

    const body = await req.json().catch(() => ({}));
    const who = await identify(req);
    const action = String(body.action || '');
    if (who.cron && action !== 'sync') throw new HttpError(403, 'O cron só pode sincronizar.');
    const user = who.user!;
    const stats: Stats = { events: 0, applied: 0, removed: 0, pushed: 0, linked: 0, errors: [] };

    switch (action) {
      case 'status':
        return json(await status(user));

      case 'connect': {
        const q = new URLSearchParams({
          scope: SCOPES, client_id: CLIENT_ID, response_type: 'code', access_type: 'offline', prompt: 'consent',
          redirect_uri: REDIRECT_URI, state: await makeState(user.id),
        });
        return json({ ok: true, url: `${ACCOUNTS}/oauth/v2/auth?${q}` });
      }

      case 'disconnect': {
        const { data: c } = await admin.from('zoho_connections').select('*').eq('user_id', user.id).maybeSingle();
        if (c) {
          await fetch(`${c.accounts_server}/oauth/v2/token/revoke?token=${encodeURIComponent(c.refresh_token)}`, { method: 'POST' }).catch(() => {});
          await admin.from('zoho_connections').delete().eq('user_id', user.id);
          await admin.from('calendar_settings').update({ owner_user_id: null }).eq('id', 1).eq('owner_user_id', user.id);
        }
        return json({ ok: true });
      }

      case 'calendars': {
        const { data: c } = await admin.from('zoho_connections').select('*').eq('user_id', user.id).maybeSingle();
        if (!c) throw new HttpError(400, 'Ligue primeiro a sua conta Zoho.');
        const cals = await listCalendars(c as Conn);
        return json({ ok: true, calendars: cals.map((x) => ({ uid: x.uid, name: x.name, category: x.category || '', privilege: x.privilege || '' })) });
      }

      case 'set_calendar': {
        if (user.role !== 'admin') throw new HttpError(403, 'Só o administrador escolhe o calendário.');
        const { data: c } = await admin.from('zoho_connections').select('*').eq('user_id', user.id).maybeSingle();
        if (!c) throw new HttpError(400, 'Ligue primeiro a sua conta Zoho.');
        const cals = await listCalendars(c as Conn);
        const hit = cals.find((x) => x.uid === body.uid);
        if (!hit) throw new HttpError(400, 'Calendário não encontrado nesta conta.');
        await admin.from('calendar_settings').update({
          calendar_uid: hit.uid, calendar_name: hit.name || DEFAULT_CAL_NAME, owner_user_id: user.id, api_base: (c as Conn).api_base, updated_at: new Date().toISOString(),
        }).eq('id', 1);
        await admin.from('zoho_connections').update({ calendar_uid: null }).neq('user_id', user.id);
        await admin.from('zoho_connections').update({ calendar_uid: hit.uid }).eq('user_id', user.id);
        await admin.from('zoho_events').delete().neq('id', '');
        return json({ ok: true });
      }

      case 'sync':
        return json(await runSync(who.cron ? 'cron' : `user:${user.email}`));

      case 'push': {
        if (!body.task_id) throw new HttpError(400, 'task_id em falta.');
        const r = await pushOne(String(body.task_id), stats, user.id);
        return json({ ok: r !== 'error', result: r, errors: stats.errors });
      }

      case 'delete_event': {
        const { data: t } = await admin.from('tasks').select('*').eq('id', body.task_id).maybeSingle();
        if (!t || !t.zoho_event_uid) return json({ ok: true, result: 'nothing' });
        const allowed = user.role === 'admin' || (t.created_by === user.id && !t.mandatory);
        if (!allowed) throw new HttpError(403, 'Sem permissão para apagar este evento.');
        const conn = await connFor(user.id);
        if (!conn) throw new HttpError(400, 'Ninguém tem o Zoho Calendar ligado.');
        const cur = await getEvent(conn, t.zoho_event_uid);
        if (cur) await zfetch(conn, 'DELETE', `${calPath(conn)}/${encodeURIComponent(t.zoho_event_uid)}`, { headers: { etag: String(cur.etag ?? '') } });
        await admin.from('zoho_events').delete().eq('id', t.zoho_event_uid);
        return json({ ok: true, result: cur ? 'deleted' : 'already_gone' });
      }

      default:
        throw new HttpError(400, `Ação desconhecida: ${action}`);
    }
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    console.error(e);
    return json({ ok: false, error: (e as Error).message }, status);
  }
});
