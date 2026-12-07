// Raio-X digital no cadastro do lead: cartão do código (Resumo) e aba "Raio-X" com o painel
// da avaliação, as respostas por seção e a importação do JSON do e-mail.

import { LOCALE, LANG } from '../i18n.js';
import { store } from '../store.js';
import { esc, icon, openModal, closeModal, toast, confirmDialog, fmtDate, fmtDateTime, waLink, $, $$ } from '../ui.js';
import {
  raioxReady, assignCode, codesOf, INVITE, INVITE_SUBJECT, INVITE_WA, defaultLang, firstName, checkImport, importResponse, FORM_URL,
} from '../raio-x.js';
import { evaluate, stars, FORM, SPEND_STOPS, CURRENCIES } from '../vendor/raiox-evaluate.js';
import { availableEvents } from '../flow-rules.js';
import { openMandatory, openEventDialog } from '../flow.js';

const LANG_LABEL = { pt: 'PT', en: 'EN', es: 'ES' };
const senderName = () => firstName(store.user && store.user.name) || 'Femik';
export const responsesOf = (leadId) => store.all('form_responses').filter((r) => r.lead_id === leadId)
  .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
// "Novo": respostas que esta pessoa ainda não abriu (guardado por aparelho; na 1.ª vez, tudo conta como visto)
const seenKey = () => `femik-rx-seen-${store.user ? store.user.id : ''}`;
function seenSet() {
  try {
    const raw = localStorage.getItem(seenKey());
    if (raw === null) { const all = store.all('form_responses').map((r) => r.id); localStorage.setItem(seenKey(), JSON.stringify(all)); return new Set(all); }
    return new Set(JSON.parse(raw));
  } catch { return new Set(store.all('form_responses').map((r) => r.id)); }
}
export const isNewResponse = (r) => !seenSet().has(r.id);
export const hasNewResponse = (leadId) => { const s = seenSet(); return responsesOf(leadId).some((r) => !s.has(r.id)); };
function markSeen(leadId) {
  const s = seenSet(); let changed = false;
  responsesOf(leadId).forEach((r) => { if (!s.has(r.id)) { s.add(r.id); changed = true; } });
  if (changed) try { localStorage.setItem(seenKey(), JSON.stringify([...s].slice(-2000))); } catch { /* sem armazenamento */ }
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

// --- cartão no Resumo ---------------------------------------------------------------------
export function codeCardHtml(lead) {
  if (!raioxReady()) {
    return store.can('admin') ? `<section class="card"><h2 class="sec-title">${icon('compass')}<span>Raio-X digital</span></h2>
      <p class="muted small">Falta rodar <b>supabase/raio-x.sql</b> no Supabase e expor as tabelas <b>lead_codes</b> e <b>form_responses</b> no Data API.</p></section>` : '';
  }
  const last = responsesOf(lead.id)[0];
  const fresh = hasNewResponse(lead.id);
  const ev = last ? evaluate(last.answers, { skipped: last.skipped || [] }) : null;
  const canEdit = store.can('edit');
  return `<section class="card rx-card">
    <h2 class="sec-title">${icon('compass')}<span>Raio-X digital</span></h2>
    ${lead.access_code ? `<div class="rx-code"><strong>${esc(lead.access_code)}</strong>
        <button class="icon-btn sm" id="rx-copy-code" title="Copiar o código" aria-label="Copiar o código">${icon('file')}</button></div>
      <p class="muted small">Formulário: ${esc(FORM_URL)} · o código identifica este lead na resposta.</p>`
      : `<p class="muted small">Este lead ainda não tem código de acesso.</p>`}
    ${canEdit ? `<div class="row-btns">
      ${lead.access_code ? `<button class="btn btn-primary btn-sm" id="rx-invite">${icon('mail')}<span>Copiar convite</span></button>
        <button class="btn btn-ghost btn-sm" id="rx-wa">${icon('whatsapp')}<span>Enviar por WhatsApp</span></button>` : ''}
      <button class="btn btn-ghost btn-sm" id="rx-new">${lead.access_code ? 'Gerar novo código' : 'Gerar código'}</button>
    </div>` : ''}
    ${ev ? `<a class="rx-last" href="#/lead/${lead.id}/raiox">${fresh ? '<span class="rx-new">Nova resposta</span>' : ''}<span class="rx-temp-chip">${esc(ev.tempLabel)}${ev.temp !== null ? ` · ${ev.temp}` : ''}</span>
      <span class="muted small">Resposta de ${fmtDate(last.created_at)} · completude ${ev.completeness}% →</span></a>`
      : lead.access_code ? '<p class="muted small">Sem resposta ainda. Quando o cliente responder, ela aparece aqui sozinha.</p>' : ''}
  </section>`;
}

export function bindCodeCard(body, lead, { refresh }) {
  const cc = $('#rx-copy-code', body);
  if (cc) cc.addEventListener('click', async () => toast(await copy(lead.access_code) ? 'Código copiado.' : lead.access_code));
  const nb = $('#rx-new', body);
  if (nb) nb.addEventListener('click', async () => {
    if (lead.access_code && !(await confirmDialog('Gerar novo código',
      `O código ${lead.access_code} deixa de ser o atual (fica no histórico e ainda identifica este lead se ele responder com ele). Use quando o cliente tiver problema com o código. Gerar um novo?`, { label: 'Gerar novo', danger: false }))) return;
    try { const c = await assignCode(lead); toast(`Novo código: ${c}`); refresh(); } catch (err) { toast(err.message, 'err'); }
  });
  const ib = $('#rx-invite', body);
  if (ib) ib.addEventListener('click', () => inviteDialog(store.get('leads', lead.id) || lead));
  const wb = $('#rx-wa', body);
  if (wb) wb.addEventListener('click', () => waDialog(store.get('leads', lead.id) || lead));
}

function inviteDialog(lead) {
  let lang = defaultLang(lead);
  const name = () => $('#inv-name').value.trim();
  const text = () => INVITE[lang](name(), lead.access_code, $('#inv-sender').value.trim() || senderName());
  openModal({
    title: 'Convite para o Raio-X',
    wide: true,
    body: `<div class="grid2">
        <label class="field"><span>Nome do cliente</span><input id="inv-name" value="${esc(firstName(lead.contact_name))}"></label>
        <label class="field"><span>Quem envia</span><input id="inv-sender" value="${esc(senderName())}"></label>
      </div>
      <div class="seg rx-langs" role="group" aria-label="Idioma">${Object.keys(INVITE).map((l) => `<button type="button" data-l="${l}" class="${l === lang ? 'on' : ''}">${LANG_LABEL[l]}</button>`).join('')}</div>
      <pre class="rx-pre" id="inv-text"></pre>
      <div class="row-btns">
        <button type="button" class="btn btn-primary" id="inv-copy">${icon('file')}<span>Copiar e-mail</span></button>
        ${lead.email ? `<a class="btn btn-ghost" id="inv-mail" href="#">${icon('mail')}<span>Abrir no e-mail</span></a>` : ''}
      </div>`,
    onOpen: (f) => {
      const paint = () => {
        $('#inv-text', f).textContent = text();
        const m = $('#inv-mail', f);
        if (m) m.href = `mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(INVITE_SUBJECT[lang])}&body=${encodeURIComponent(text())}`;
      };
      $$('[data-l]', f).forEach((b) => b.addEventListener('click', () => { lang = b.dataset.l; $$('[data-l]', f).forEach((x) => x.classList.toggle('on', x === b)); paint(); }));
      $('#inv-name', f).addEventListener('input', paint); $('#inv-sender', f).addEventListener('input', paint);
      $('#inv-copy', f).addEventListener('click', async () => toast(await copy(text()) ? 'Convite copiado. É só colar no e-mail.' : 'Selecione o texto e copie.'));
      paint();
    },
  });
}

function waDialog(lead) {
  const num = lead.whatsapp || lead.phone;
  let lang = defaultLang(lead);
  const text = () => INVITE_WA[lang](firstName(lead.contact_name), lead.access_code, senderName());
  openModal({
    title: 'Enviar por WhatsApp',
    body: `${num ? '' : '<p class="late-text small">Este lead não tem WhatsApp nem telefone. O link abre o WhatsApp para você escolher o contato.</p>'}
      <div class="seg rx-langs" role="group" aria-label="Idioma">${Object.keys(INVITE_WA).map((l) => `<button type="button" data-l="${l}" class="${l === lang ? 'on' : ''}">${LANG_LABEL[l]}</button>`).join('')}</div>
      <pre class="rx-pre" id="wa-text"></pre>
      <div class="row-btns"><a class="btn btn-primary" id="wa-go" target="_blank" rel="noopener">${icon('whatsapp')}<span>Abrir no WhatsApp</span></a>
        <button type="button" class="btn btn-ghost" id="wa-copy">Copiar texto</button></div>`,
    onOpen: (f) => {
      const paint = () => {
        $('#wa-text', f).textContent = text();
        $('#wa-go', f).href = num ? waLink(num, text()) : `https://wa.me/?text=${encodeURIComponent(text())}`;
      };
      $$('[data-l]', f).forEach((b) => b.addEventListener('click', () => { lang = b.dataset.l; $$('[data-l]', f).forEach((x) => x.classList.toggle('on', x === b)); paint(); }));
      $('#wa-copy', f).addEventListener('click', async () => toast(await copy(text()) ? 'Texto copiado.' : 'Selecione o texto e copie.'));
      $('#wa-go', f).addEventListener('click', () => setTimeout(closeModal, 300));
      paint();
    },
  });
}

// --- aba Raio-X ---------------------------------------------------------------------------
const DIMS = [
  ['maturity', 'Maturidade digital', 'Ferramentas, canais, presença online e satisfação com o que já tem'],
  ['brand', 'Clareza de marca', 'Missão, slogan, valores e público definidos'],
  ['urgency', 'Urgência', 'Quando quer começar'],
  ['invest', 'Capacidade de investimento', 'Pelo gasto com ferramentas digitais no último ano'],
  ['pain', 'Nível de insatisfação', 'Quanto está insatisfeito com o que tem hoje (dor = oportunidade)'],
];

function meter(ev) {
  const pos = ev.temp === null ? null : ev.temp;
  return `<div class="rx-meter" role="img" aria-label="Temperatura ${ev.temp === null ? 'inconclusiva' : ev.temp + ' de 100'}">
    <div class="rx-meter-track">
      <span class="rx-zone" style="left:0;width:45%"></span><span class="rx-zone" style="left:45%;width:25%"></span><span class="rx-zone" style="left:70%;width:30%"></span>
      ${pos === null ? '' : `<span class="rx-meter-fill" style="width:${pos}%"></span><span class="rx-meter-dot" style="left:${pos}%" title="${pos}/100"></span>`}
    </div>
    <div class="rx-meter-scale"><span style="left:0">0</span><span style="left:22%">Frio</span><span style="left:45%">45</span><span style="left:57%">Morno</span><span style="left:70%">70</span><span style="left:85%">Quente</span><span style="left:100%">100</span></div>
  </div>`;
}

function barRow(label, hint, v, extra = '') {
  return `<li class="rx-bar ${v === null || v === undefined ? 'nodata' : ''}" title="${esc(hint)}${v === null || v === undefined ? ' · sem dado' : ` · ${v}/100`}">
    <span class="rx-bar-label">${esc(label)}${extra}</span>
    <span class="rx-bar-track">${v === null || v === undefined ? '' : `<span class="rx-bar-fill" style="width:${Math.max(v, 1.5)}%"></span>`}</span>
    <b class="rx-bar-val">${v === null || v === undefined ? 'sem dado' : v}</b>
  </li>`;
}

// resposta em português, como no e-mail do site
function answerText(q, a) {
  const lab = (list, id) => { const x = (list || []).find((o) => o.id === id); return x ? (x.t[LANG] || x.t.pt) : id; };
  if (a === undefined || a === null || a === '') return null;
  if (q.type === 'text') return String(a).trim() || null;
  if (q.type === 'contact') {
    const c = a || {};
    const country = (FORM().COUNTRIES.find((x) => x.id === c.country) || { t: { pt: c.country } }).t; const countryName = country[LANG] || country.pt;
    return [c.company, c.name, c.email, c.whatsapp, c.website, c.instagram, countryName].filter(Boolean).join(' · ') || null;
  }
  if (q.type === 'single') return a.v ? (a.v === 'other' ? `${LANG === 'en' ? 'Other' : 'Outro'}: ${a.other || '—'}` : lab(q.options, a.v)) : null;
  if (q.type === 'multi') {
    const ex = a.extra && String(a.extra).trim() ? `${LANG === 'en' ? 'Details' : ((q.extra && q.extra.report) || 'Evitar')}: ${String(a.extra).trim()}` : '';
    if (!a.v || !a.v.length) return ex || null;
    let s = a.v.map((id) => (id === 'other' ? `${LANG === 'en' ? 'Other' : 'Outro'}: ${a.other || '—'}` : lab(q.options, id))).join(' · ');
    if (ex) s += ` | ${ex}`;
    return s;
  }
  if (q.type === 'scale') {
    const parts = q.items.filter((it) => a[it.id] !== undefined).map((it) => `${it.t[LANG] || it.t.pt}: ${a[it.id] === 0 ? (LANG === 'en' ? 'don’t have it' : 'não tem') : a[it.id] + '/5'}`);
    return parts.length ? parts.join(' · ') : null;
  }
  if (q.type === 'spend') {
    if (a.notSay) return LANG === 'en' ? 'Preferred not to say' : 'Preferiu não dizer';
    if (a.idx === undefined) return null;
    const sym = CURRENCIES[a.cur] || '';
    const v = a.idx === 0 ? (LANG === 'en' ? 'Nothing' : 'Nada') : a.idx === SPEND_STOPS.length - 1 ? `${sym} ${SPEND_STOPS[a.idx].toLocaleString(LOCALE)}+` : `${LANG === 'en' ? 'Up to' : 'Até'} ${sym} ${SPEND_STOPS[a.idx].toLocaleString(LOCALE)}`;
    return v + (a.cats && a.cats.length ? ` — ${LANG === 'en' ? 'on' : 'em'}: ${a.cats.map((c) => lab(q.categories, c)).join(', ')}` : '');
  }
  return null;
}

function answersHtml(r) {
  const { SECTIONS, QUESTIONS } = FORM();
  const qs = QUESTIONS.filter((q) => !q.showIf || q.showIf(r.answers));
  const skipped = new Set(Array.isArray(r.skipped) ? r.skipped : []);
  return Object.entries(SECTIONS).map(([key, sec], i) => {
    const list = qs.filter((q) => q.section === key);
    if (!list.length) return '';
    const rows = list.map((q) => ({ q, t: answerText(q, r.answers[q.id]) }));
    const n = rows.filter((x) => x.t).length;
    return `<details class="rx-sec" ${i === 0 ? 'open' : ''}><summary><span>${sec.emoji} ${esc(sec.t[LANG] || sec.t.pt)}</span><span class="muted small">${n} de ${rows.length} respondidas</span></summary>
      <dl>${rows.map(({ q, t }) => `<div class="${t ? '' : 'rx-skip'}"><dt>${esc(q.title[LANG] || q.title.pt)}</dt><dd>${t ? esc(t) : skipped.has(q.id) ? (LANG === 'en' ? 'skipped' : 'pulou') : (LANG === 'en' ? 'no answer' : 'sem resposta')}</dd></div>`).join('')}</dl>
    </details>`;
  }).join('');
}

function dashboardHtml(r) {
  const ev = evaluate(r.answers, { skipped: r.skipped || [] });
  const conf = { alta: 'Confiança alta', 'média': 'Confiança média', baixa: 'Confiança baixa' }[ev.confidence];
  const old = r.evaluation && r.evaluation.version !== 2 && r.evaluation.tempLabel && r.evaluation.tempLabel !== ev.tempLabel
    ? `<p class="muted small">O e-mail original dizia "${esc(r.evaluation.tempLabel)}${r.evaluation.temp !== undefined ? ` — ${esc(r.evaluation.temp)}/100` : ''}" (regra antiga). Aqui vale a avaliação atual.</p>` : '';
  return `<div class="rx-dash">
    <section class="card rx-hero">
      <div class="rx-hero-top">
        <div><span class="kpi-label">Temperatura do lead</span>
          <div class="rx-temp">${esc(ev.tempLabel)}${ev.temp !== null ? ` <b>${ev.temp}</b><small>/100</small>` : ''}</div>
          ${ev.temp === null ? `<p class="muted small">Faltam respostas sobre ${esc(ev.missing.map((k) => ({ urgency: 'prazo', invest: 'investimento', pain: 'satisfação' })[k]).join(', '))}. A temperatura precisa de pelo menos 2 desses 3 sinais.</p>` : ''}
        </div>
        <div class="rx-compl"><span class="kpi-label">Completude</span><b>${ev.completeness}%</b><span class="muted small">${conf}</span></div>
      </div>
      ${meter(ev)}
      ${old}
    </section>
    <section class="card">
      <h3 class="sub-title">Notas (0 a 100)</h3>
      <ul class="rx-bars">${DIMS.map(([k, label, hint]) => barRow(label, hint, ev[k])).join('')}</ul>
      <p class="muted small">"Sem dado" = a pessoa não respondeu as perguntas dessa nota. Nada é preenchido com valor médio.</p>
    </section>
    <section class="card">
      <h3 class="sub-title">Serviços sugeridos</h3>
      ${ev.services.length ? `<ul class="rx-bars rx-svc">${ev.services.map((s) => `<li class="rx-bar" title="${s.score} ${s.score === 1 ? 'ponto' : 'pontos'} pelas respostas">
          <span class="rx-bar-label">${esc(s.name)}</span>
          <span class="rx-bar-track"><span class="rx-bar-fill" style="width:${Math.min(100, (s.score / 10) * 100)}%"></span></span>
          <b class="rx-bar-val" aria-label="${s.stars} de 3">${stars(s.stars)}</b></li>`).join('')}</ul>`
        : '<p class="muted small">Nenhum serviço se destacou pelas respostas.</p>'}
      ${ev.spendText !== '—' ? `<p class="small"><span class="muted">Gasto no último ano:</span> ${esc(ev.spendText)}</p>` : ''}
    </section>
    <section class="card rx-alerts">
      <h3 class="sub-title">${icon('alert')}<span>Pontos de atenção</span></h3>
      ${ev.alerts.length ? `<ul>${ev.alerts.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '<p class="muted small">Nenhum.</p>'}
    </section>
    <section class="card rx-answers">
      <h3 class="sub-title">Respostas</h3>
      <p class="muted small">Recebida em ${fmtDateTime(r.created_at)} · ${r.origin === 'site' ? 'visitante do site' : `código ${esc(r.code)}`} · formulário em ${esc(LANG_LABEL[r.lang] || r.lang)} · ${r.received_via === 'edge' ? 'chegou direto no CRM' : 'importada do e-mail'}</p>
      ${answersHtml(r)}
    </section>
  </div>`;
}

export function tabRaioX(body, lead, { refresh }) {
  if (!raioxReady()) { body.innerHTML = codeCardHtml(lead) || '<p class="muted">O Raio-X ainda não está ligado.</p>'; return; }
  const list = responsesOf(lead.id);
  const sel = list.find((r) => r.id === tabRaioX.sel) || list[0];
  const codes = codesOf(lead.id);
  markSeen(lead.id);
  body.innerHTML = `
    ${list.length > 1 ? `<div class="seg rx-pick" role="group" aria-label="Respostas">${list.map((r, i) => `<button type="button" data-r="${r.id}" class="${r === sel ? 'on' : ''}">${i === 0 ? 'Última' : fmtDate(r.created_at, false)}</button>`).join('')}</div>` : ''}
    ${sel ? dashboardHtml(sel) : `<div class="card empty">Ainda não há resposta do Raio-X para este lead.${lead.access_code ? ` Código atual: <b>${esc(lead.access_code)}</b>.` : ''}</div>`}
    ${store.can('edit') ? `<section class="card rx-import">
      <details ${list.length ? '' : 'open'}><summary class="sub-title">${icon('upload')}<span>Plano B: importar resposta do e-mail</span></summary>
      <p class="muted small">As respostas chegam aqui sozinhas. Só se o CRM estiver fora do ar no momento do envio, o e-mail chega <b>completo</b>: aí copie o campo <b>Dados brutos (JSON — para importar no CRM)</b> inteiro e cole aqui. O CRM confere o código, recalcula a avaliação e só preenche campos vazios do lead.</p>
      <textarea id="rx-json" rows="4" placeholder='{"code":"FMK-…","origin":"lead","lang":"pt","answers":{…},"evaluation":{…}}'></textarea>
      <div id="rx-check"></div>
      <div class="row-btns"><button class="btn btn-primary btn-sm" id="rx-import" disabled>Importar</button></div>
      </details>
    </section>` : ''}
    ${codes.length ? `<section class="card"><h3 class="sub-title">Códigos de acesso deste lead</h3>
      <ul class="rx-codes">${codes.map((c) => `<li><code>${esc(c.code)}</code> <span class="muted small">${c.active ? 'atual' : `trocado em ${fmtDate(c.replaced_at)}`} · gerado por ${esc(store.profileName(c.created_by) || '—')} em ${fmtDate(c.created_at)}</span></li>`).join('')}</ul></section>` : ''}`;

  $$('[data-r]', body).forEach((b) => b.addEventListener('click', () => { tabRaioX.sel = b.dataset.r; refresh(); }));
  const ta = $('#rx-json', body);
  if (!ta) return;
  let checked = null;
  const out = $('#rx-check', body), btn = $('#rx-import', body);
  const run = async () => {
    checked = null; btn.disabled = true;
    if (!ta.value.trim()) { out.innerHTML = ''; return; }
    try {
      const c = await checkImport(lead, ta.value);
      checked = c;
      out.innerHTML = `<div class="rx-preview">
        <b>${esc(c.ev.tempLabel)}${c.ev.temp !== null ? ` · ${c.ev.temp}/100` : ''}</b> · completude ${c.ev.completeness}% · ${esc((c.payload.answers.contact || {}).company || 'empresa não informada')}
        ${c.problems.map((p) => `<p class="late-text small">✗ ${esc(p)}</p>`).join('')}
        ${c.warnings.map((w) => `<p class="warn-text small">! ${esc(w)}</p>`).join('')}
      </div>`;
      btn.disabled = c.problems.length > 0;
      btn.textContent = c.warnings.length ? 'Confirmar e importar' : 'Importar';
    } catch (err) { out.innerHTML = `<p class="late-text small">✗ ${esc(err.message)}</p>`; }
  };
  ta.addEventListener('input', run);
  btn.addEventListener('click', async () => {
    if (!checked || checked.problems.length) return;
    btn.disabled = true;
    try {
      const { filled } = await importResponse(store.get('leads', lead.id) || lead, checked);
      tabRaioX.sel = null;
      toast(`Raio-X importado.${filled.length ? ` Preenchido: ${filled.join(', ')}.` : ''}`);
      refresh();
      // Etapa 05: oferece registrar "Formulário R3 recebido"
      const cur = store.get('leads', lead.id);
      const ev = availableEvents(cur, openMandatory(lead.id)[0]).find((e) => e.id === 'form_recebido');
      if (ev && store.can('edit') && await confirmDialog('Registrar no fluxo', 'Registrar o evento "Formulário R3 recebido" para este lead?', { label: 'Registrar', danger: false })) {
        openEventDialog(lead.id, { preset: 'form_recebido', onDone: refresh });
      }
    } catch (err) { toast(err.message, 'err'); btn.disabled = false; }
  });
}
