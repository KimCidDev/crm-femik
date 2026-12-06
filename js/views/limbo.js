// Limbo de Leads — leads com potencial que saíram do funil ativo (sem resposta, sem
// interesse agora ou sem data). Ficam guardados com o histórico até um novo contexto.

import { store } from '../store.js';
import { COUNTRIES, LIMBO_REASONS } from '../data.js';
import { esc, icon, opts, fmtDate, relDays, todayStr, avatar, money, $, $$ } from '../ui.js';
import { openEventDialog } from '../flow.js';

const filters = { country: '', reason: '' };

export function render(el, { navigate, refresh }) {
  const today = todayStr();
  const all = store.all('leads').filter((l) => l.stage === 'limbo');
  const list = all
    .filter((l) => (!filters.country || l.country === filters.country) && (!filters.reason || l.lost_reason === filters.reason))
    .sort((a, b) => (a.next_action_date || '9999').localeCompare(b.next_action_date || '9999') || (b.stage_changed_at || '').localeCompare(a.stage_changed_at || ''));
  const due = all.filter((l) => l.next_action_date && l.next_action_date <= today).length;
  el.innerHTML = `
    <header class="page-head">
      <div><h1>Limbo</h1><p class="muted">Leads que ainda têm potencial, mas não responderam, não mostraram interesse agora ou não quiseram marcar uma data. Não estão cancelados: ficam aqui com o histórico, prontos para quando um novo contexto justificar outro contato ou proposta.</p></div>
    </header>
    <div class="kpis kpis-3">
      <div class="kpi"><div class="kpi-label">No Limbo</div><div class="kpi-value">${all.length}</div></div>
      <div class="kpi"><div class="kpi-label">Para revisitar</div><div class="kpi-value ${due ? 'late-text' : ''}">${due}</div></div>
      <div class="kpi"><div class="kpi-label">Valor estimado parado</div><div class="kpi-value kpi-money">${esc(totals(all))}</div></div>
    </div>
    <div class="filters">
      <select id="f-country" aria-label="País">${opts(COUNTRIES, filters.country, { empty: 'Todos os países' })}</select>
      <select id="f-reason" aria-label="Motivo">${opts(LIMBO_REASONS, filters.reason, { empty: 'Todos os motivos' })}</select>
    </div>
    <div class="limbo-list">
      ${list.map((l) => {
        const late = l.next_action_date && l.next_action_date <= today;
        return `<article class="card limbo-card" data-id="${l.id}">
          <div class="limbo-top">
            <div><h2 class="limbo-name">${esc(l.company)}</h2><div class="muted small">${esc([l.contact_name, l.city, l.country].filter(Boolean).join(' · '))}</div></div>
            ${avatar(store.profile(l.owner_id), 'sm')}
          </div>
          <dl class="limbo-facts">
            <div><dt>Motivo</dt><dd>${esc(l.lost_reason || '—')}</dd></div>
            <div><dt>No Limbo desde</dt><dd>${fmtDate(l.stage_changed_at)}</dd></div>
            <div><dt>Último contato</dt><dd>${l.last_contact_at ? esc(relDays(l.last_contact_at)) : '—'}</dd></div>
            <div><dt>Revisitar</dt><dd class="${late ? 'late-text' : ''}">${l.next_action_date ? `${fmtDate(l.next_action_date, false)} · ${esc(relDays(l.next_action_date))}` : '—'}</dd></div>
            ${l.value_estimate ? `<div><dt>Valor estimado</dt><dd>${money(l.value_estimate, l.currency)}</dd></div>` : ''}
            ${l.service_interest ? `<div><dt>Interesse</dt><dd>${esc(l.service_interest)}</dd></div>` : ''}
          </dl>
          <div class="row-btns">
            <a class="btn btn-ghost btn-sm" href="#/lead/${l.id}">Abrir lead</a>
            ${store.can('edit') ? `<button class="btn btn-primary btn-sm" data-act="retomar">${icon('back')}<span>Retomar</span></button>` : ''}
          </div>
        </article>`;
      }).join('') || `<div class="empty">${all.length ? 'Nenhum lead com esses filtros.' : 'O Limbo está vazio. Para mandar um lead para cá, use Registrar evento → "Mover para o Limbo" (disponível a partir do primeiro contato).'}</div>`}
    </div>`;

  $('#f-country', el).addEventListener('change', (e) => { filters.country = e.target.value; refresh(); });
  $('#f-reason', el).addEventListener('change', (e) => { filters.reason = e.target.value; refresh(); });
  $$('[data-act=retomar]', el).forEach((b) => b.addEventListener('click', () => {
    const id = b.closest('[data-id]').dataset.id;
    openEventDialog(id, { preset: 'retomar', onDone: () => navigate(`#/lead/${id}`) });
  }));
}

function totals(leads) {
  const by = {};
  leads.forEach((l) => { if (l.value_estimate) by[l.currency || 'BRL'] = (by[l.currency || 'BRL'] || 0) + Number(l.value_estimate); });
  const parts = Object.entries(by).map(([c, v]) => money(v, c));
  return parts.join(' + ') || '—';
}
