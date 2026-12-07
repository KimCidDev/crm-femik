// =============================================================================
// CRM FEMIK — Edge Function "raio-x" (Supabase, Deno)
//
// Recebe o envio do formulário femik.ca/form direto no banco, sem passar pelo e-mail:
//   POST { code, origin: 'lead'|'site', lang, answers, skipped, evaluation, website: '' }
//
//   origin 'lead' → confere o código (mesmo algoritmo do site) e liga a resposta ao lead
//                   dono do código (também códigos antigos, em lead_codes)
//   origin 'site' → cria um lead novo na etapa 01 (origem "Site Femik", responsável Isabel,
//                   tarefa obrigatória da etapa e código de acesso próprio) e liga a resposta
//
// Segurança:
//   - A chave de serviço (SUPABASE_SERVICE_ROLE_KEY) existe só aqui dentro do Supabase;
//     o site não recebe chave nenhuma.
//   - Aceita só pedidos vindos de ALLOWED_ORIGINS; corpo até 64 KB; campo-isca "website"
//     (robôs preenchem); no máximo RATE_MAX envios por IP a cada 10 minutos por instância.
//   - Código de convite inválido ou desconhecido não cria nada (responde saved:false, e o
//     formulário manda o e-mail completo, como cópia de segurança).
//
// Resposta: { ok, saved, lead_id?, company?, created? } — com saved:true o formulário manda só
// um e-mail curto de aviso (com o link do lead no CRM); com saved:false, o e-mail completo.
//   - Duplicados (mesmo envio) são ignorados pelo payload_hash.
//
// Publicar com "Verify JWT" DESLIGADO (o formulário é público). Secrets opcionais:
//   ALLOWED_ORIGINS   padrão: https://femik.ca,https://www.femik.ca
//   SITE_LEAD_OWNER   e-mail do responsável pelos leads do site (padrão isabel@femik.ca)
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem em todas as funções.
// Passo a passo para ativar: README do crm-femik → "Raio-X: ativar o envio direto".
// =============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const env = (k: string, d = '') => Deno.env.get(k) ?? d;
const ALLOWED = env('ALLOWED_ORIGINS', 'https://femik.ca,https://www.femik.ca').split(',').map((s) => s.trim()).filter(Boolean);
const OWNER_EMAIL = env('SITE_LEAD_OWNER', 'isabel@femik.ca').toLowerCase();
const MAX_BYTES = 64 * 1024;
const RATE_MAX = 5;
const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

// --- código de acesso: CÓPIA do algoritmo de femik-site/form/code.js ------------------------
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SALT = 'femik-r2|';
function fnv(str: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
const check = (body: string) => { const h = fnv(SALT + body); return ALPH[h % 32] + ALPH[(h >>> 5) % 32]; };
function normalize(input: unknown) {
  let s = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.length > 6 && s.startsWith('FMK')) s = s.slice(3);
  return s;
}
function isValid(input: unknown) {
  const s = normalize(input);
  return s.length === 6 && [...s].every((c) => ALPH.includes(c)) && check(s.slice(0, 4)) === s.slice(4);
}
const format = (input: unknown) => { const s = normalize(input).slice(0, 6); return `FMK-${s.slice(0, 4)}-${s.slice(4)}`; };
function generate() {
  const r = new Uint32Array(4); crypto.getRandomValues(r);
  const body = [...r].map((n) => ALPH[n % 32]).join('');
  return `FMK-${body}-${check(body)}`;
}

// --- utilidades -----------------------------------------------------------------------------
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now); hits.set(ip, list);
  return list.length > RATE_MAX;
}
async function sha256(txt: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const cors = (origin: string) => ({
  'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0] || '',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
  Vary: 'Origin',
});
const reply = (origin: string, status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });
const str = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);
function addBusinessDays(d: Date, n: number) {
  const x = new Date(d); let left = n;
  while (left > 0) { x.setUTCDate(x.getUTCDate() + 1); const w = x.getUTCDay(); if (w !== 0 && w !== 6) left--; }
  return x.toISOString().slice(0, 10);
}
const COUNTRY: Record<string, [string, string]> = { BR: ['Brasil', 'BRL'], CA: ['Canadá', 'CAD'], ES: ['Espanha', 'EUR'], PT: ['Portugal', 'EUR'], US: ['Estados Unidos', 'CAD'] };

// Lead novo vindo do site: etapa 01, com a tarefa obrigatória e o código de acesso, como no CRM
async function createSiteLead(contact: Record<string, unknown>) {
  const { data: owner } = await sb.from('profiles').select('id').eq('email', OWNER_EMAIL).eq('active', true).maybeSingle();
  const [country, currency] = COUNTRY[str(contact.country, 4)] || ['', 'BRL'];
  const now = new Date();
  const title = 'Analisar site e preparar o E-mail de Apresentação Institucional';   // STAGE_TASK.novo (js/flow-rules.js)
  const due = addBusinessDays(now, 1);                                                  // urgência normal: 1 dia útil
  const site = str(contact.website, 300);
  const { data: lead, error } = await sb.from('leads').insert({
    company: str(contact.company) || 'Sem nome (Raio-X do site)', contact_name: str(contact.name), email: str(contact.email),
    whatsapp: str(contact.whatsapp, 40), website: site && !/^https?:\/\//i.test(site) ? `https://${site}` : site,
    country, currency, source: 'Site Femik', owner_id: owner?.id ?? null, stage: 'novo', status: 'lead', urgency: 'normal',
    consent: true, stage_changed_at: now.toISOString(), next_action: title, next_action_date: due,
    notes: 'Lead criado automaticamente pelo Raio-X digital do site (sem código de convite).',
  }).select().single();
  if (error) throw error;
  await sb.from('tasks').insert({
    lead_id: lead.id, title, kind: 'tarefa', assignee: 'isabel', owner_id: owner?.id ?? null, due_date: due, due_time: '',
    done: false, mandatory: true, stage: 'novo', event: 'cadastro',
    history: [{ at: now.toISOString(), by: null, action: 'created', to: 'isabel', due, note: 'Gatilho: Raio-X recebido pelo site' }],
  });
  for (let i = 0; i < 6; i++) {
    const code = generate();
    const { error: e } = await sb.from('lead_codes').insert({ code, lead_id: lead.id, active: true });
    if (!e) { await sb.from('leads').update({ access_code: code }).eq('id', lead.id); break; }
    if (e.code !== '23505') throw e;
  }
  return lead;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') || '';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== 'POST') return reply(origin, 405, { ok: false });
  if (!ALLOWED.includes(origin)) return reply(origin, 403, { ok: false });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'sem-ip';
  if (limited(ip)) return reply(origin, 429, { ok: false });

  const raw = await req.text();
  if (raw.length > MAX_BYTES) return reply(origin, 413, { ok: false });
  let p: Record<string, any>;
  try { p = JSON.parse(raw); } catch { return reply(origin, 400, { ok: false }); }
  if (p.website) return reply(origin, 200, { ok: true, saved: true });       // campo-isca: robô (finge que gravou)
  if (!p || typeof p.answers !== 'object' || !p.answers) return reply(origin, 400, { ok: false });

  const originKind = p.origin === 'site' ? 'site' : 'lead';
  const contact = (p.answers.contact || {}) as Record<string, unknown>;
  if (!str(contact.company) && !str(contact.email)) return reply(origin, 400, { ok: false });
  const hash = await sha256(JSON.stringify({ code: String(p.code || ''), origin: originKind, answers: p.answers }));
  const { data: dup } = await sb.from('form_responses').select('id, lead_id').eq('payload_hash', hash).maybeSingle();
  if (dup) return reply(origin, 200, { ok: true, saved: true, duplicate: true, lead_id: dup.lead_id });

  try {
    let leadId: string | null = null;
    let created = false;
    let code = str(p.code, 40);
    if (originKind === 'lead') {
      if (!isValid(code)) return reply(origin, 200, { ok: true, saved: false });
      code = format(code);
      const { data: row } = await sb.from('lead_codes').select('lead_id').eq('code', code).maybeSingle();
      if (!row) return reply(origin, 200, { ok: true, saved: false });       // código válido, mas não emitido pelo CRM
      leadId = row.lead_id;
    } else {
      leadId = (await createSiteLead(contact)).id;
      created = true;
    }
    const ev = p.evaluation && typeof p.evaluation === 'object' ? p.evaluation : {};
    const { error } = await sb.from('form_responses').insert({
      lead_id: leadId, code, origin: originKind, lang: ['pt', 'en', 'es'].includes(p.lang) ? p.lang : 'pt',
      answers: p.answers, skipped: Array.isArray(p.skipped) ? p.skipped.slice(0, 100) : [], evaluation: ev,
      temperature: typeof ev.temp === 'number' ? ev.temp : null, temp_label: str(ev.tempLabel, 40),
      company: str(contact.company), received_via: 'edge', payload_hash: hash,
    });
    if (error && error.code !== '23505') throw error;
    await sb.from('interactions').insert({
      lead_id: leadId, type: 'nota', at: new Date().toISOString(),
      summary: `Raio-X recebido direto do site${originKind === 'site' ? ' (visitante sem código: lead criado automaticamente)' : ` — código ${code}`}`,
    });
    const { data: lead } = await sb.from('leads').select('company').eq('id', leadId).maybeSingle();
    return reply(origin, 200, { ok: true, saved: true, lead_id: leadId, company: lead?.company ?? '', created });
  } catch (err) {
    console.error('raio-x:', err);
    return reply(origin, 500, { ok: false, saved: false });
  }
});
