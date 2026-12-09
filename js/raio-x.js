// Raio-X digital (formulário femik.ca/form) no CRM:
//  - código de acesso único por lead (gerar, trocar com histórico, preencher os que faltam)
//  - textos do convite (e-mail PT/EN/ES iguais aos do site; WhatsApp curto)
//  - importação do JSON "Dados brutos" do e-mail de resposta, com a avaliação recalculada

import { store } from './store.js';
import { FemikCode } from './access-code.js';
import { evaluate } from './vendor/raiox-evaluate.js';

export const FORM_URL = 'femik.ca/form';
// Convite em EN/ES abre o formulário já nesse idioma, seja qual for o idioma do celular do cliente
const formUrl = (lang) => (lang === 'pt' ? FORM_URL : `${FORM_URL}?lang=${lang}`);
export const raioxReady = () => store.hasTable('lead_codes') && store.hasTable('form_responses');

// --- códigos -----------------------------------------------------------------------
function usedCodes() {
  const s = new Set(store.all('lead_codes').map((c) => c.code));
  store.all('leads').forEach((l) => l.access_code && s.add(l.access_code));
  return s;
}
export function codesOf(leadId) {
  return store.all('lead_codes').filter((c) => c.lead_id === leadId).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
}
export function leadByCode(code) {
  const c = FemikCode.format(code);
  const row = store.all('lead_codes').find((x) => x.code === c);
  return store.get('leads', row ? row.lead_id : (store.all('leads').find((l) => l.access_code === c) || {}).id) || null;
}

// Gera um código que nunca foi usado e passa a ser o código do lead.
// O código anterior continua guardado (lead_codes) e identifica o lead se ele responder com ele.
export async function assignCode(lead, { log = true } = {}) {
  if (!raioxReady()) throw new Error('Falta rodar supabase/raio-x.sql no Supabase.');
  const old = lead.access_code || '';
  const prev = store.all('lead_codes').find((c) => c.lead_id === lead.id && c.active);
  if (prev) await store.update('lead_codes', prev.id, { active: false, replaced_at: new Date().toISOString() });
  let code = '';
  for (let attempt = 0; attempt < 6; attempt++) {
    const used = usedCodes();
    do { code = FemikCode.generate(); } while (used.has(code));
    try { await store.insert('lead_codes', { code, lead_id: lead.id, active: true, replaced_at: null }); break; }
    catch (err) {
      code = '';
      if (!/duplicate|unique|23505/i.test(err.message) || attempt === 5) throw err; // colisão rara: tenta outro
    }
  }
  await store.update('leads', lead.id, { access_code: code });
  if (log) {
    await store.insert('interactions', {
      lead_id: lead.id, type: 'nota', at: new Date().toISOString(), user_id: store.user.id,
      summary: old ? `Raio-X: código de acesso trocado — ${old} → ${code}` : `Raio-X: código de acesso gerado — ${code}`,
    });
  }
  return code;
}
// Para leads cadastrados antes do Raio-X
export async function fillMissingCodes() {
  const missing = store.all('leads').filter((l) => !l.access_code);
  for (const l of missing) await assignCode(l, { log: false });
  return missing.length;
}

// --- convites -------------------------------------------------------------------------
// Mesmo texto da página femik.ca/form/codigo (que foi retirada do site).
export const INVITE = {
  pt: (n, c, s) => `Olá${n ? ', ' + n : ''}!\n\nObrigado pela conversa de hoje. Como combinamos, aqui está o acesso ao nosso briefing online. Ele substitui a reunião de diagnóstico, leva de 10 a 20 minutos e pode ser pausado e retomado no mesmo aparelho.\n\n👉 ${FORM_URL}\n🔑 Código de acesso: ${c}\n\nCom as suas respostas, preparamos uma proposta sob medida e entramos em contato para apresentá-la.\n\nQualquer dúvida, é só responder este e-mail.\n\nAbraço,\n${s} — Femik`,
  en: (n, c, s) => `Hi${n ? ' ' + n : ''},\n\nThanks for the chat today. As promised, here's access to our online brief. It replaces the discovery meeting, takes 10 to 20 minutes, and you can pause and pick up where you left off on the same device.\n\n👉 ${formUrl('en')}\n🔑 Access code: ${c}\n\nWith your answers, we'll put together a tailored proposal and get in touch to walk you through it.\n\nAny questions, just reply to this email.\n\nBest,\n${s} — Femik`,
  es: (n, c, s) => `¡Hola${n ? ', ' + n : ''}!\n\nGracias por la conversación de hoy. Como acordamos, aquí tienes el acceso a nuestro briefing online. Reemplaza la reunión de diagnóstico, toma de 10 a 20 minutos y puedes pausarlo y retomarlo en el mismo dispositivo.\n\n👉 ${formUrl('es')}\n🔑 Código de acceso: ${c}\n\nCon tus respuestas preparamos una propuesta a medida y te contactamos para presentarla.\n\nCualquier duda, responde a este email.\n\nUn abrazo,\n${s} — Femik`,
};
export const INVITE_SUBJECT = { pt: 'Femik — acesso ao briefing online', en: 'Femik — access to our online brief', es: 'Femik — acceso al briefing online' };
// Versão curta para WhatsApp: o essencial do convite, no mesmo tom.
export const INVITE_WA = {
  pt: (n, c, s) => `Olá${n ? ', ' + n : ''}! Aqui é ${s}, da Femik. Como combinamos, segue o acesso ao nosso briefing online (10 a 20 min, dá para pausar e retomar):\n\n👉 https://${FORM_URL}\n🔑 Código: ${c}\n\nCom as respostas, preparamos uma proposta sob medida. Qualquer dúvida, é só responder aqui.`,
  en: (n, c, s) => `Hi${n ? ' ' + n : ''}! It's ${s} from Femik. As promised, here's access to our online brief (10 to 20 min, you can pause and come back):\n\n👉 https://${formUrl('en')}\n🔑 Code: ${c}\n\nWith your answers we'll put together a tailored proposal. Any questions, just reply here.`,
  es: (n, c, s) => `¡Hola${n ? ', ' + n : ''}! Soy ${s}, de Femik. Como acordamos, aquí tienes el acceso a nuestro briefing online (10 a 20 min, puedes pausarlo y retomarlo):\n\n👉 https://${formUrl('es')}\n🔑 Código: ${c}\n\nCon tus respuestas preparamos una propuesta a medida. Cualquier duda, responde aquí.`,
};
export const defaultLang = (lead) => (lead.country === 'Espanha' ? 'es' : lead.country === 'Canadá' ? 'en' : 'pt');
export const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || '';

// --- importação -------------------------------------------------------------------------
// Aceita o JSON puro ou o trecho do e-mail ("Dados brutos (JSON — para importar no CRM): {...}").
export function parsePayload(text) {
  const s = String(text || '');
  const start = s.indexOf('{'), end = s.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Não encontrei o JSON. Copie o campo "Dados brutos (JSON — para importar no CRM)" do e-mail.');
  let p;
  try { p = JSON.parse(s.slice(start, end + 1)); }
  catch { throw new Error('O JSON está incompleto ou foi alterado. Copie o campo inteiro de novo, do { ao }.'); }
  if (!p || typeof p !== 'object' || !p.answers || typeof p.answers !== 'object') throw new Error('Este JSON não parece ser uma resposta do Raio-X (falta "answers").');
  return {
    code: String(p.code || ''), origin: p.origin === 'site' ? 'site' : 'lead', lang: ['pt', 'en', 'es'].includes(p.lang) ? p.lang : 'pt',
    answers: p.answers, skipped: Array.isArray(p.skipped) ? p.skipped.filter((x) => typeof x === 'string').slice(0, 100) : [], evaluation: p.evaluation && typeof p.evaluation === 'object' ? p.evaluation : {},
  };
}
async function hashOf(p) {
  const txt = JSON.stringify({ code: p.code, origin: p.origin, answers: p.answers });
  if (globalThis.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 0; for (let i = 0; i < txt.length; i++) h = (Math.imul(31, h) + txt.charCodeAt(i)) | 0;
  return 'h' + (h >>> 0).toString(16) + txt.length;
}

// Confere o envio contra o lead antes de gravar. Devolve { payload, hash, ev, problems[], warnings[] }.
export async function checkImport(lead, text) {
  const payload = parsePayload(text);
  const evOpts = { skipped: payload.skipped };
  const hash = await hashOf(payload);
  const problems = [], warnings = [];
  if (store.all('form_responses').some((r) => r.payload_hash === hash)) problems.push('Esta resposta já foi importada.');
  if (payload.origin === 'lead') {
    const code = FemikCode.format(payload.code);
    if (!FemikCode.isValid(code)) problems.push(`O código "${payload.code}" não é um código válido.`);
    else {
      const owner = leadByCode(code);
      if (owner && owner.id !== lead.id) problems.push(`O código ${code} é de outro lead: ${owner.company}. Importe a resposta no cadastro dele.`);
      else if (!owner) warnings.push(`O código ${code} não está registrado em nenhum lead do CRM (pode ter sido gerado fora dele). Confirme que a resposta é deste lead.`);
      else if (code !== lead.access_code) warnings.push(`A resposta veio com um código antigo deste lead (${code}).`);
    }
  } else {
    warnings.push('Esta resposta veio de um visitante do site (sem código de convite). Confirme que é deste lead antes de importar.');
  }
  const contact = payload.answers.contact || {};
  const cmp = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  if (contact.company && lead.company && !cmp(contact.company, lead.company) && !lead.company.toLowerCase().includes(String(contact.company).toLowerCase().trim()))
    warnings.push(`No formulário a empresa aparece como "${contact.company}".`);
  return { payload, hash, ev: evaluate(payload.answers, evOpts), problems, warnings };
}

// Grava a resposta, preenche só os campos vazios do lead e anota no histórico.
export async function importResponse(lead, { payload, hash, ev }) {
  const c = payload.answers.contact || {};
  const rec = await store.insert('form_responses', {
    lead_id: lead.id, code: FemikCode.isValid(payload.code) ? FemikCode.format(payload.code) : payload.code, origin: payload.origin, lang: payload.lang,
    answers: payload.answers, skipped: payload.skipped, evaluation: payload.evaluation, temperature: ev.temp, temp_label: ev.tempLabel,
    company: String(c.company || '').slice(0, 200), received_via: 'manual', payload_hash: hash,
  });
  const fill = {};
  const empty = (k) => !String(lead[k] || '').trim();
  // só dados com cara de dado real (um teste com "s" ou "a@a" não entra no cadastro)
  const okName = (v) => String(v || '').trim().length >= 2;
  const okEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());
  const okPhone = (v) => String(v || '').replace(/\D/g, '').length >= 8;
  if (empty('contact_name') && okName(c.name)) fill.contact_name = String(c.name).trim();
  if (empty('email') && okEmail(c.email)) fill.email = String(c.email).trim();
  if (empty('whatsapp') && okPhone(c.whatsapp)) fill.whatsapp = String(c.whatsapp).trim();
  if (empty('website') && /^https?:\/\//i.test(String(c.website || '').trim())) fill.website = String(c.website).trim();
  else if (empty('website') && c.website && /\./.test(c.website)) fill.website = 'https://' + String(c.website).trim().replace(/^\/+/, '');
  if (empty('service_interest') && ev.services.length) fill.service_interest = ev.services.map((s) => s.name).join(', ');
  if (Object.keys(fill).length) await store.update('leads', lead.id, fill);
  const filled = Object.keys(fill).map((k) => ({ contact_name: 'contato', email: 'e-mail', whatsapp: 'WhatsApp', website: 'site', service_interest: 'serviços de interesse' }[k]));
  await store.insert('interactions', {
    lead_id: lead.id, type: 'nota', at: new Date().toISOString(), user_id: store.user.id,
    summary: `Raio-X recebido e importado — ${ev.tempLabel}${ev.temp !== null ? ` (${ev.temp}/100)` : ''} · completude ${ev.completeness}%`
      + (ev.services.length ? `\nServiços sugeridos: ${ev.services.map((s) => s.name).join(', ')}` : '')
      + (filled.length ? `\nCampos vazios preenchidos com o formulário: ${filled.join(', ')}` : ''),
  });
  return { rec, filled };
}
