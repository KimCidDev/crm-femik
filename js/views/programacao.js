// Programação da Equipe — substitui a lista "Correrias da Semana" do WhatsApp.
// Quadro com 5 colunas curtas (Fazendo · Próxima · De olho · Quem pega? · Feito),
// arrastar e soltar, criação rápida, "Eu pego", e ponte com o WhatsApp (colar / copiar).

import { store } from '../store.js';
import { esc, icon, opts, field, openModal, closeModal, toast, confirmDialog, formData, todayStr, addDays, fmtDate, relDays, avatar, $, $$ } from '../ui.js';
import { enableBoardDrag } from '../drag.js';

export const COLS = [
  { id: 'fazendo',   label: 'Fazendo',    hint: 'Trabalhando nisso agora' },
  { id: 'proxima',   label: 'Próxima',    hint: 'A seguir na minha fila' },
  { id: 'de_olho',   label: 'De olho',    hint: 'Atrasada, mas no radar' },
  { id: 'quem_pega', label: 'Quem pega?', hint: 'Alguém pode assumir?' },
  { id: 'feito',     label: 'Feito',      hint: 'Concluída' },
];
const colLabel = (id) => (COLS.find((c) => c.id === id) || {}).label || id;
const DONE_DAYS = 7; // "Feito" mostra a última semana; o resto fica em "ver anteriores"
const VIEW_KEY = 'femik-crm-prog-view';

const state = { person: '', showOld: false, addCol: 'proxima', view: null };
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } };

const me = () => store.user.id;
const firstName = (p) => (p ? p.name.split(/\s+/)[0] : '');
const people = () => store.all('profiles').filter((p) => p.active !== false);
const canEditItem = (it) => store.can('edit') || it.owner_id === me() || it.status === 'quem_pega';
const canDeleteItem = (it) => store.can('delete') || it.created_by === me();
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function sorted(list) {
  return list.slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || String(a.created_at).localeCompare(String(b.created_at)));
}
function nextPosition(col, exceptId) {
  const ps = store.all('team_items').filter((i) => i.status === col && i.id !== exceptId).map((i) => i.position ?? 0);
  return ps.length ? Math.max(...ps) + 1 : 1;
}
function doneCutoff() { return addDays(todayStr(), -DONE_DAYS); }
function isOldDone(it) { return it.status === 'feito' && it.done_at && it.done_at.slice(0, 10) < doneCutoff(); }

// muda de coluna (e de posição); cuida da data de conclusão
async function moveItem(it, col, position) {
  const patch = { status: col, position: position ?? nextPosition(col, it.id) };
  if (col === 'feito' && it.status !== 'feito') patch.done_at = new Date().toISOString();
  if (col !== 'feito' && it.status === 'feito') patch.done_at = null;
  // quem não é da Equipe só pode deixar a tarefa consigo
  if (!store.can('edit') && it.owner_id !== me()) patch.owner_id = me();
  return store.update('team_items', it.id, patch);
}
async function takeItem(it) {
  await store.update('team_items', it.id, { owner_id: me(), status: 'proxima', position: nextPosition('proxima', it.id) });
  toast('É sua: foi para "Próxima".');
}

// --- render ------------------------------------------------------------------
export function render(el, { refresh }) {
  if (!store.hasTable('team_items')) {
    el.innerHTML = `
      <header class="page-head phead"><div><h1>Programação da Equipe</h1></div></header>
      <div class="card notice"><p>${store.can('admin')
        ? 'Falta criar a tabela no Supabase: rode o arquivo <b>supabase/programacao.sql</b> no SQL Editor e depois exponha a tabela <b>team_items</b> em Settings → Data API. Em seguida recarregue o CRM.'
        : 'A Programação da Equipe ainda está a ser ligada pelo Kim. Volte daqui a pouco.'}</p></div>`;
    return;
  }
  if (!state.view) state.view = lsGet(VIEW_KEY) || (window.matchMedia('(max-width: 700px)').matches ? 'lista' : 'quadro');

  const all = store.all('team_items');
  const byPerson = (it) => !state.person || (state.person === 'none' ? !it.owner_id : it.owner_id === state.person);
  const visible = all.filter(byPerson);
  const oldDone = visible.filter(isOldDone);
  const shown = visible.filter((it) => state.showOld || !isOldDone(it));
  const today = todayStr();
  const mineOpen = all.filter((i) => i.owner_id === me() && i.status !== 'feito').length;
  const askHelp = all.filter((i) => i.status === 'quem_pega').length;

  const card = (it) => {
    const owner = store.profile(it.owner_id);
    const lead = it.lead_id ? store.get('leads', it.lead_id) : null;
    const late = it.due_date && it.status !== 'feito' && it.due_date < today;
    const edit = canEditItem(it);
    return `<article class="kcard pcard pc-${it.status} ${it.owner_id === me() ? 'is-mine' : ''}" data-id="${it.id}" tabindex="0" aria-label="${esc(it.title)}">
      <div class="pcard-top">
        ${edit ? `<button type="button" class="pcheck" data-act="done" aria-label="${it.status === 'feito' ? 'Reabrir' : 'Marcar como feita'}">${it.status === 'feito' ? icon('check') : ''}</button>` : `<span class="pcheck off">${it.status === 'feito' ? icon('check') : ''}</span>`}
        <strong class="pcard-title">${esc(it.title)}</strong>
      </div>
      <div class="pcard-meta">
        ${owner ? `<span class="pwho">${avatar(owner, 'sm')}${esc(firstName(owner))}</span>` : '<span class="pwho none">Sem dono</span>'}
        ${it.due_date ? `<span class="${late ? 'late-text' : 'muted'}">${icon('calendar')}${esc(fmtDate(it.due_date, false))}${late ? ' · ' + esc(relDays(it.due_date)) : ''}</span>` : ''}
        ${lead ? `<a href="#/lead/${lead.id}" class="plead">${esc(lead.company)}</a>` : ''}
        ${it.notes ? `<span class="muted" title="Tem anotações">${icon('file')}</span>` : ''}
      </div>
      ${it.status === 'quem_pega' && it.owner_id !== me() ? `<button type="button" class="btn btn-sm btn-take" data-act="take">${icon('plus')}Eu pego</button>` : ''}
    </article>`;
  };

  const colHtml = (c) => {
    const items = sorted(shown.filter((i) => i.status === c.id));
    return `<section class="kcol pcol pcol-${c.id}" data-col="${c.id}">
      <header class="kcol-head"><span>${esc(c.label)}</span><span class="pcol-actions"><b>${items.length}</b>${c.id !== 'feito' ? `<button type="button" class="icon-btn sm" data-add="${c.id}" aria-label="Adicionar em ${esc(c.label)}">${icon('plus')}</button>` : ''}</span></header>
      <div class="kcol-sum">${esc(c.hint)}</div>
      <div class="kcol-body">${items.map(card).join('') || '<div class="kcol-empty">—</div>'}
        ${c.id === 'feito' && oldDone.length ? `<button type="button" class="link small" data-act="old">${state.showOld ? 'Esconder as anteriores' : `Ver anteriores (${oldDone.length})`}</button>` : ''}
      </div>
    </section>`;
  };

  // vista em lista: uma secção por pessoa, como a mensagem do grupo
  const listHtml = () => {
    const groups = [];
    const owners = state.person ? [state.person] : [...people().map((p) => p.id), 'none'];
    for (const pid of owners) {
      const its = shown.filter((i) => (pid === 'none' ? !i.owner_id : i.owner_id === pid));
      if (!its.length) continue;
      const order = (i) => COLS.findIndex((c) => c.id === i.status);
      its.sort((a, b) => order(a) - order(b) || (a.position ?? 0) - (b.position ?? 0));
      const p = store.profile(pid);
      groups.push(`<section class="card plist">
        <h2 class="plist-head">${p ? avatar(p, 'sm') + esc(p.name) : 'Sem dono'}<span class="muted small">${its.filter((i) => i.status !== 'feito').length} em aberto</span></h2>
        <ul class="plist-items">${its.map((it) => {
          const late = it.due_date && it.status !== 'feito' && it.due_date < today;
          const lead = it.lead_id ? store.get('leads', it.lead_id) : null;
          return `<li class="pitem pc-${it.status}" data-id="${it.id}">
            ${canEditItem(it) ? `<button type="button" class="pcheck" data-act="done" aria-label="${it.status === 'feito' ? 'Reabrir' : 'Marcar como feita'}">${it.status === 'feito' ? icon('check') : ''}</button>` : `<span class="pcheck off">${it.status === 'feito' ? icon('check') : ''}</span>`}
            <button type="button" class="pitem-main" data-act="open">
              <span class="pcard-title">${esc(it.title)}</span>
              <span class="pitem-meta">${it.due_date ? `<span class="${late ? 'late-text' : ''}">${esc(fmtDate(it.due_date, false))}</span>` : ''}${lead ? `<span>${esc(lead.company)}</span>` : ''}</span>
            </button>
            ${it.status === 'quem_pega' && it.owner_id !== me() ? `<button type="button" class="btn btn-sm btn-take" data-act="take">Eu pego</button>`
              : `<button type="button" class="pstat pstat-${it.status}" data-act="status" ${canEditItem(it) ? '' : 'disabled'}>${esc(colLabel(it.status))}</button>`}
          </li>`;
        }).join('')}</ul>
      </section>`);
    }
    return groups.join('') || `<div class="empty">Nada por aqui. Escreva a primeira tarefa acima.</div>`;
  };

  const chips = [{ id: '', label: 'Todos' }, ...people().map((p) => ({ id: p.id, label: firstName(p) })), { id: 'none', label: 'Sem dono' }];

  el.innerHTML = `
    <header class="page-head phead">
      <div><h1>Programação da Equipe</h1><p class="muted">As correrias da semana, num só lugar e em tempo real.${mineOpen ? ` Você tem <b>${mineOpen}</b> em aberto.` : ''}${askHelp ? ` <b>${askHelp}</b> ${askHelp === 1 ? 'pede' : 'pedem'} ajuda em "Quem pega?".` : ''}</p></div>
      <div class="head-actions">
        <button class="btn btn-ghost" id="wa-copy" title="Copiar a lista no formato do grupo do WhatsApp">${icon('whatsapp')}<span>Copiar</span></button>
        <button class="btn btn-ghost" id="wa-paste" title="Importar a lista do WhatsApp">${icon('upload')}<span>Colar lista</span></button>
      </div>
    </header>
    <form class="pquick card" id="pquick" autocomplete="off">
      <input name="title" placeholder="O que precisa ser feito?" maxlength="300" aria-label="Nova tarefa" required>
      <select name="owner_id" aria-label="Quem">${opts([...people().map((p) => ({ id: p.id, label: firstName(p) + (p.id === me() ? ' (eu)' : '') })), { id: '', label: 'Sem dono' }], me())}</select>
      <select name="status" aria-label="Coluna">${opts(COLS.filter((c) => c.id !== 'feito').map((c) => ({ id: c.id, label: c.label })), state.addCol)}</select>
      <button class="btn btn-primary" type="submit">${icon('plus')}<span>Adicionar</span></button>
    </form>
    <div class="filters pfilters">
      <div class="pchips" role="group" aria-label="Filtrar por pessoa">${chips.map((c) => `<button type="button" class="pchip ${state.person === c.id ? 'on' : ''}" data-person="${c.id}">${esc(c.label)}</button>`).join('')}</div>
      <div class="seg" role="group" aria-label="Vista"><button type="button" data-view="quadro" class="${state.view === 'quadro' ? 'on' : ''}">Quadro</button><button type="button" data-view="lista" class="${state.view === 'lista' ? 'on' : ''}">Por pessoa</button></div>
    </div>
    ${state.view === 'quadro'
      ? `<div class="board pboard" id="board">${COLS.map(colHtml).join('')}</div>
         <p class="muted small phelp">Arraste os cards entre as colunas (no celular, toque e segure). Toque num card para editar.</p>`
      : `<div class="plists">${listHtml()}</div>`}`;

  // criação rápida
  const quick = $('#pquick', el);
  if (!store.can('edit')) { quick.owner_id.value = me(); quick.owner_id.disabled = true; }
  quick.status.addEventListener('change', () => { state.addCol = quick.status.value; });
  quick.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = quick.title.value.trim();
    if (!title) { quick.title.focus(); return; }
    const status = quick.status.value;
    try {
      await store.insert('team_items', {
        title, notes: '', status, owner_id: store.can('edit') ? (quick.owner_id.value || null) : me(),
        lead_id: null, due_date: null, position: nextPosition(status), done_at: null,
      });
      state.addCol = status;
      refresh();
      const inp = $('#pquick input[name=title]', el); if (inp) inp.focus();
    } catch (err) { toast(err.message, 'err'); }
  });

  $$('[data-person]', el).forEach((b) => b.addEventListener('click', () => { state.person = b.dataset.person; refresh(); }));
  $$('[data-view]', el).forEach((b) => b.addEventListener('click', () => { state.view = b.dataset.view; lsSet(VIEW_KEY, state.view); refresh(); }));
  $$('[data-add]', el).forEach((b) => b.addEventListener('click', () => {
    state.addCol = b.dataset.add === 'feito' ? 'proxima' : b.dataset.add;
    const f = $('#pquick', el); f.status.value = state.addCol; f.title.focus();
    f.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }));
  $('#wa-copy', el).addEventListener('click', () => copyForWhatsApp());
  $('#wa-paste', el).addEventListener('click', () => pasteDialog(refresh));

  // cliques nos cards / itens
  let suppressClick = false;
  const root = $('#board', el) || $('.plists', el);
  root.addEventListener('click', async (e) => {
    const holder = e.target.closest('[data-id]');
    const actBtn = e.target.closest('[data-act]');
    if (actBtn && actBtn.dataset.act === 'old') { state.showOld = !state.showOld; refresh(); return; }
    if (!holder) return;
    if (e.target.closest('a')) return;
    if (suppressClick) { suppressClick = false; return; }
    const it = store.get('team_items', holder.dataset.id);
    if (!it) return;
    const act = actBtn ? actBtn.dataset.act : 'open';
    try {
      if (act === 'done') {
        await moveItem(it, it.status === 'feito' ? 'proxima' : 'feito');
        if (it.status === 'feito') toast('Feito! ✓');
        refresh();
      } else if (act === 'take') { await takeItem(it); refresh(); }
      else if (act === 'status') statusPicker(it, refresh);
      else itemForm(it, refresh);
    } catch (err) { toast(err.message, 'err'); }
  });
  root.addEventListener('keydown', (e) => {
    const c = e.target.closest('.kcard');
    if (c && e.key === 'Enter' && e.target === c) { const it = store.get('team_items', c.dataset.id); if (it) itemForm(it, refresh); }
  });

  const board = $('#board', el);
  if (board) enableBoardDrag(board, async (id, col, beforeId) => {
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 400);
    const it = store.get('team_items', id);
    if (!it) return;
    if (!canEditItem(it)) { toast('Só quem está com a tarefa (ou a Equipe) pode movê-la.', 'err'); refresh(); return; }
    // posição: entre o card anterior e o card de destino
    const colItems = sorted(store.all('team_items').filter((i) => i.status === col && i.id !== id));
    let pos;
    if (beforeId) {
      const idx = colItems.findIndex((i) => i.id === beforeId);
      const after = colItems[idx];
      const prev = colItems[idx - 1];
      pos = prev ? ((prev.position ?? 0) + (after.position ?? 0)) / 2 : (after.position ?? 0) - 1;
    }
    if (it.status === col && pos === undefined && colItems.length && (it.position ?? 0) > Math.max(...colItems.map((i) => i.position ?? 0))) { refresh(); return; }
    try {
      await moveItem(it, col, pos);
      if (col === 'feito' && it.status === 'feito') toast('Feito! ✓');
    } catch (err) { toast(err.message, 'err'); }
    refresh();
  });
}

// --- trocar de coluna (lista / celular) ------------------------------------------
function statusPicker(it, refresh) {
  openModal({
    title: 'Mover para',
    body: `<p class="muted small">${esc(it.title)}</p>
      <div class="pmove">${COLS.map((c) => `<button type="button" class="pmove-btn pstat-${c.id} ${it.status === c.id ? 'on' : ''}" data-col="${c.id}"><strong>${esc(c.label)}</strong><span>${esc(c.hint)}</span></button>`).join('')}</div>`,
    onOpen: (form) => {
      $$('.pmove-btn', form).forEach((b) => b.addEventListener('click', async () => {
        try { if (b.dataset.col !== it.status) await moveItem(it, b.dataset.col); closeModal(); refresh(); }
        catch (err) { toast(err.message, 'err'); }
      }));
    },
  });
}

// --- editar / criar com detalhes ---------------------------------------------------
export function itemForm(it, refresh) {
  const editable = canEditItem(it);
  const leads = store.all('leads').filter((l) => !l.closed_at || l.id === it.lead_id).sort((a, b) => a.company.localeCompare(b.company));
  const ownerOpts = [...people().map((p) => ({ id: p.id, label: p.name })), { id: '', label: 'Sem dono (alguém pega)' }];
  const created = store.profile(it.created_by);
  const form = openModal({
    title: editable ? 'Editar tarefa' : 'Tarefa',
    submitLabel: 'Salvar',
    onSubmit: editable ? async (f) => {
      const d = formData(f);
      const patch = {
        title: d.title.trim(), notes: (d.notes || '').trim(), due_date: d.due_date || null, lead_id: d.lead_id || null,
        owner_id: store.can('edit') ? (d.owner_id || null) : me(),
      };
      // um só pedido ao servidor: dados + coluna (antes eram dois seguidos)
      if (d.status !== it.status) {
        Object.assign(patch, { status: d.status, position: nextPosition(d.status, it.id) });
        if (d.status === 'feito') patch.done_at = new Date().toISOString();
        if (it.status === 'feito') patch.done_at = null;
      }
      await store.update('team_items', it.id, patch);
      toast('Salvo.');
      refresh();
    } : null,
    body: `
      ${field('Tarefa *', `<input name="title" required maxlength="300" value="${esc(it.title)}" ${editable ? '' : 'disabled'}>`, { full: true })}
      <fieldset class="pmove pmove-radio" ${editable ? '' : 'disabled'}><legend class="small muted">Coluna</legend>
        ${COLS.map((c) => `<label class="pmove-btn pstat-${c.id}"><input type="radio" name="status" value="${c.id}" ${it.status === c.id ? 'checked' : ''}><strong>${esc(c.label)}</strong><span>${esc(c.hint)}</span></label>`).join('')}
      </fieldset>
      <div class="grid2">
        ${field('Quem', `<select name="owner_id" ${editable && store.can('edit') ? '' : 'disabled'}>${opts(ownerOpts, it.owner_id || '')}</select>`)}
        ${field('Prazo', `<input name="due_date" type="date" value="${esc(it.due_date || '')}" ${editable ? '' : 'disabled'}>`)}
      </div>
      ${field('Lead (opcional)', `<select name="lead_id" ${editable ? '' : 'disabled'}>${opts(leads.map((l) => ({ id: l.id, label: l.company })), it.lead_id || '', { empty: '—' })}</select>`, { full: true })}
      ${field('Anotações', `<textarea name="notes" rows="3" maxlength="2000" ${editable ? '' : 'disabled'}>${esc(it.notes || '')}</textarea>`, { full: true })}
      <p class="muted small">Criada por ${esc(created ? created.name : '—')}${it.created_at ? ' em ' + esc(fmtDate(it.created_at)) : ''}${it.done_at ? ' · feita em ' + esc(fmtDate(it.done_at)) : ''}</p>
      <div class="pform-actions">
        ${it.status === 'quem_pega' && it.owner_id !== me() ? `<button type="button" class="btn btn-primary" data-act="take">${icon('plus')}Eu pego</button>` : ''}
        ${canDeleteItem(it) ? `<button type="button" class="btn btn-ghost btn-del" data-act="del">${icon('trash')}Excluir</button>` : ''}
      </div>`,
    onOpen: (f) => {
      const take = $('[data-act=take]', f);
      if (take) take.addEventListener('click', async () => { try { await takeItem(it); closeModal(); refresh(); } catch (err) { toast(err.message, 'err'); } });
      const del = $('[data-act=del]', f);
      if (del) del.addEventListener('click', async () => {
        closeModal();
        if (!(await confirmDialog('Excluir tarefa', `Excluir "${it.title}" da programação?`, { label: 'Excluir' }))) return;
        try { await store.remove('team_items', it.id); toast('Excluída.'); } catch (err) { toast(err.message, 'err'); }
        refresh();
      });
    },
  });
  return form;
}

// --- ponte com o WhatsApp -------------------------------------------------------------
// Texto no formato da mensagem fixada do grupo: "🔷 Kim - tarefa;" e ~tachado~ para o que foi feito.
export function whatsappText(items = store.all('team_items')) {
  const recent = items.filter((i) => !isOldDone(i));
  const order = (i) => COLS.findIndex((c) => c.id === i.status);
  const line = (i, name) => {
    const t = i.status === 'feito' ? `~${i.title}~` : i.title;
    const tag = i.status === 'fazendo' ? ' _(fazendo)_' : i.status === 'de_olho' ? ' ⚠️' : '';
    return `🔷 ${name ? name + ' - ' : ''}${t}${tag};`;
  };
  const out = ['🟣 *Correrias da Semana:*', ''];
  for (const p of people()) {
    const its = recent.filter((i) => i.owner_id === p.id && i.status !== 'quem_pega')
      .sort((a, b) => order(a) - order(b) || (a.position ?? 0) - (b.position ?? 0));
    its.forEach((i) => out.push(line(i, firstName(p))));
  }
  const help = recent.filter((i) => i.status === 'quem_pega' || (!i.owner_id && i.status !== 'feito'));
  if (help.length) {
    out.push('', '🙋 *Quem pega?*');
    help.forEach((i) => { const p = store.profile(i.owner_id); out.push(`🔷 ${i.title}${p ? ` _(pedido: ${firstName(p)})_` : ''};`); });
  }
  out.push('', `CRM: ${location.origin}${location.pathname}#/programacao`);
  return out.join('\n');
}
async function copyForWhatsApp() {
  const text = whatsappText();
  try {
    await navigator.clipboard.writeText(text);
    toast('Lista copiada. É só colar no grupo.');
  } catch {
    openModal({
      title: 'Copiar para o WhatsApp',
      body: `<p class="muted small">Selecione o texto e copie.</p><textarea rows="12" readonly class="pwa-text">${esc(text)}</textarea>`,
      onOpen: (f) => { const t = $('textarea', f); t.focus(); t.select(); },
    });
  }
}

// Lê a lista colada do WhatsApp. Devolve [{ title, notes, owner_id, status }].
export function parseWhatsApp(text) {
  const profs = people();
  const findPerson = (name) => {
    const n = norm(name).replace(/^@/, '');
    return profs.find((p) => norm(firstName(p)) === n || norm(p.name) === n) || null;
  };
  const out = [];
  for (let raw of String(text || '').split(/\r?\n/)) {
    // tira a data/hora de mensagens exportadas e marcadores (emoji, -, •, *)
    raw = raw.replace(/^\[?\d{1,2}\/\d{1,2}\/\d{2,4},? \d{1,2}:\d{2}[^\]-]*[\]-]\s*[^:]+:\s*/, '');
    let line = raw.replace(/^[\s\p{Extended_Pictographic}️‍•·*\-–—>]+/u, '').trim();
    if (!line) continue;
    const struck = /~[^~]+~/.test(line);
    line = line.replace(/~/g, '').replace(/[*_]/g, '').trim();
    if (/:$/.test(line) && !/\s[-–—]\s/.test(line)) continue;       // título, ex. "Correrias da Semana:"
    if (/^CRM:\s*https?:/i.test(line)) continue;
    const m = line.match(/^(.{1,40}?)\s+[-–—]\s+(.+)$/);
    const person = m ? findPerson(m[1]) : null;
    let title = (person ? m[2] : line).replace(/[;.]\s*$/, '').replace(/\s*\((fazendo)\)\s*$/i, '').replace(/\s*⚠️\s*$/, '').trim();
    if (!person && out.length && !m) {
      // continuação da linha anterior (ex.: a descrição do "Limbo de Leads")
      const prev = out[out.length - 1];
      prev.notes = (prev.notes ? prev.notes + '\n' : '') + line.replace(/[;]\s*$/, '');
      continue;
    }
    if (!title) continue;
    out.push({ title: title.slice(0, 300), notes: '', owner_id: person ? person.id : null, status: struck ? 'feito' : 'proxima' });
  }
  return out;
}
function pasteDialog(refresh) {
  openModal({
    title: 'Colar lista do WhatsApp',
    submitLabel: 'Importar',
    wide: true,
    body: `<p class="muted small">Copie a mensagem "Correrias da Semana" do grupo e cole aqui. Cada linha "Nome - tarefa" vira um card de quem foi citado; o que está ~tachado~ entra em "Feito". O que já existe não é duplicado.</p>
      <textarea name="text" rows="10" required placeholder="🔷 Kim - Criar feature de to do list no CRM;"></textarea>
      <p class="small" id="ppreview"></p>`,
    onOpen: (f) => {
      const ta = $('textarea', f);
      const upd = () => {
        const items = parseWhatsApp(ta.value);
        const by = {};
        items.forEach((i) => { const k = i.owner_id ? firstName(store.profile(i.owner_id)) : 'sem dono'; by[k] = (by[k] || 0) + 1; });
        $('#ppreview', f).textContent = items.length ? `${items.length} tarefa(s): ${Object.entries(by).map(([k, v]) => `${k} ${v}`).join(' · ')}` : '';
      };
      ta.addEventListener('input', upd);
    },
    onSubmit: async (f) => {
      const items = parseWhatsApp(formData(f).text);
      if (!items.length) { toast('Não encontrei tarefas nesse texto.', 'err'); return false; }
      const existing = new Set(store.all('team_items').map((i) => norm(i.title)));
      let n = 0;
      for (const i of items) {
        if (existing.has(norm(i.title))) {
          // já existe: se veio tachado, marca como feito
          const cur = store.all('team_items').find((x) => norm(x.title) === norm(i.title));
          if (cur && i.status === 'feito' && cur.status !== 'feito' && canEditItem(cur)) await moveItem(cur, 'feito');
          continue;
        }
        const owner = store.can('edit') ? i.owner_id : me();
        await store.insert('team_items', { ...i, owner_id: owner, lead_id: null, due_date: null, position: nextPosition(i.status), done_at: i.status === 'feito' ? new Date().toISOString() : null });
        existing.add(norm(i.title)); n++;
      }
      toast(n ? `${n} tarefa(s) importada(s).` : 'Nada novo: essas tarefas já estavam no quadro.');
      refresh();
    },
  });
}
