// Arrastar e soltar cards entre colunas (rato e toque), com posição dentro da coluna.
// Usado pela Programação da Equipe. Colunas: .kcol[data-col]; cards: .kcard[data-id].
// onDrop(id, col, beforeId) — beforeId = card antes do qual soltou (ou null = fim da coluna).

import { $, $$ } from './ui.js';

let ctrl = null;
export function enableBoardDrag(board, onDrop) {
  if (ctrl) ctrl.abort();
  ctrl = new AbortController();
  const signal = ctrl.signal;
  let st = null;
  let raf = 0;

  const clearMarks = () => {
    $$('.kcol.drop', board).forEach((c) => c.classList.remove('drop'));
    $$('.kcard.drop-before', board).forEach((c) => c.classList.remove('drop-before'));
    $$('.kcol-body.drop-end', board).forEach((c) => c.classList.remove('drop-end'));
  };
  const cleanup = () => {
    if (st) {
      clearTimeout(st.timer);
      if (st.ghost) st.ghost.remove();
      if (st.card) st.card.classList.remove('dragging');
    }
    clearMarks();
    document.body.classList.remove('is-dragging');
    cancelAnimationFrame(raf);
    st = null;
  };
  const activate = () => {
    if (!st) return;
    st.active = true;
    const r = st.card.getBoundingClientRect();
    const g = st.card.cloneNode(true);
    g.classList.add('ghost');
    g.style.width = r.width + 'px';
    st.offX = st.x - r.left; st.offY = st.y - r.top;
    document.body.appendChild(g);
    st.ghost = g;
    st.card.classList.add('dragging');
    document.body.classList.add('is-dragging');
    if (navigator.vibrate) navigator.vibrate(12);
    position();
    loop();
  };
  const position = () => {
    if (!st || !st.ghost) return;
    st.ghost.style.transform = `translate(${st.x - st.offX}px, ${st.y - st.offY}px) rotate(2deg)`;
    const under = document.elementFromPoint(st.x, st.y);
    const col = under && under.closest('.kcol');
    clearMarks();
    st.col = col; st.before = null;
    if (!col) return;
    col.classList.add('drop');
    // card antes do qual vai entrar: o primeiro cujo meio está abaixo do dedo
    const cards = $$('.kcard', col).filter((c) => c !== st.card);
    const next = cards.find((c) => { const r = c.getBoundingClientRect(); return st.y < r.top + r.height / 2; });
    if (next) { next.classList.add('drop-before'); st.before = next.dataset.id; }
    else { const body = $('.kcol-body', col); if (body) body.classList.add('drop-end'); }
  };
  const loop = () => {
    if (!st || !st.active) return;
    const br = board.getBoundingClientRect();
    const edge = 56;
    if (st.x < br.left + edge) board.scrollLeft -= 12;
    else if (st.x > br.right - edge) board.scrollLeft += 12;
    if (st.col) {
      const body = $('.kcol-body', st.col);
      const cr = body.getBoundingClientRect();
      if (st.y < cr.top + 40) body.scrollTop -= 8; else if (st.y > cr.bottom - 40) body.scrollTop += 8;
    }
    position();
    raf = requestAnimationFrame(loop);
  };

  board.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.kcard');
    if (!card || e.target.closest('button, a, input, select') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    cleanup();
    st = { card, id: card.dataset.id, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', active: false };
    if (st.touch) st.timer = setTimeout(activate, 280);
  }, { signal });
  window.addEventListener('pointermove', (e) => {
    if (!st) return;
    st.x = e.clientX; st.y = e.clientY;
    if (!st.active) {
      const moved = Math.hypot(st.x - st.x0, st.y - st.y0);
      if (st.touch && moved > 10) cleanup();        // o dedo está a rolar a tela
      else if (!st.touch && moved > 6) activate();
      return;
    }
    position();
  }, { signal });
  window.addEventListener('pointerup', () => {
    if (!st) return;
    const { active, col, id, before } = st;
    cleanup();
    if (active && col) onDrop(id, col.dataset.col, before);
  }, { signal });
  window.addEventListener('pointercancel', () => { if (st && !st.active) cleanup(); }, { signal });
  // No iOS, depois de ativar o arraste é preciso travar a rolagem da página.
  board.addEventListener('touchmove', (e) => { if (st && st.active) e.preventDefault(); }, { passive: false, signal });
  board.addEventListener('contextmenu', (e) => { if (e.target.closest('.kcard')) e.preventDefault(); }, { signal });
}
