// Datas com fuso horário (sem dependências).
// Regra combinada (5 dez 2026): cada reunião é guardada como instante absoluto
// (start_at, UTC) + fuso IANA de origem (tz, o do aparelho de quem agenda).
// Cada pessoa vê no fuso atual do seu aparelho; quando o fuso de origem é
// diferente, o CRM mostra também o horário de origem.

export const deviceTz = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
};

// Fusos base da equipe, para mostrar a cidade em vez do nome técnico.
export const TZ_CITY = {
  'America/Edmonton': 'Calgary',
  'America/Bahia': 'Vitória da Conquista',
  'Europe/Madrid': 'Caudete',
  'America/Sao_Paulo': 'São Paulo',
};
export const tzLabel = (tz) => TZ_CITY[tz] || (tz || '').split('/').pop().replace(/_/g, ' ');

export function validTz(tz) {
  if (!tz) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
}

// Data e hora de um instante num fuso: { date: 'AAAA-MM-DD', time: 'HH:MM' }
export function partsInTz(at, tz) {
  const d = at instanceof Date ? at : new Date(at);
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: validTz(tz) ? tz : 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, sec: Number(p.second) };
}

function offsetMs(d, tz) {
  const p = partsInTz(d, tz);
  const asUtc = Date.UTC(+p.date.slice(0, 4), +p.date.slice(5, 7) - 1, +p.date.slice(8, 10), +p.time.slice(0, 2), +p.time.slice(3, 5), p.sec);
  return asUtc - Math.floor(d.getTime() / 1000) * 1000;
}

// "2026-12-10" + "14:00" no fuso tz → Date (instante absoluto)
export function zonedToUtc(date, time, tz) {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const zone = validTz(tz) ? tz : 'UTC';
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const off = offsetMs(new Date(guess), zone);
  let t = guess - off;
  const off2 = offsetMs(new Date(t), zone);
  if (off2 !== off) t = guess - off2;
  return new Date(t);
}

// Quando acontece a tarefa, no fuso deste aparelho.
// { date, time, start: Date|null, end: Date|null, origin: 'HH:MM em Cidade'|'', tz }
export function taskWhen(t) {
  if (t && t.start_at) {
    const start = new Date(t.start_at);
    if (!isNaN(start)) {
      const here = deviceTz();
      const local = partsInTz(start, here);
      let origin = '';
      if (t.tz && t.tz !== here && validTz(t.tz)) {
        const o = partsInTz(start, t.tz);
        if (o.time !== local.time || o.date !== local.date) {
          origin = `${o.time}${o.date !== local.date ? ` de ${o.date.slice(8, 10)}/${o.date.slice(5, 7)}` : ''} em ${tzLabel(t.tz)}`;
        }
      }
      const end = new Date(start.getTime() + (Number(t.duration_min) || 60) * 60000);
      return { date: local.date, time: local.time, start, end, origin, tz: t.tz || '' };
    }
  }
  return { date: t?.due_date || '', time: t?.due_time || '', start: null, end: null, origin: '', tz: t?.tz || '' };
}

// Duração padrão: R3 = 30 min, R4 = 60 min, outras reuniões = 60 min.
export function defaultDuration(stage) {
  return stage === 'r3' ? 30 : 60;
}

export const CAL_FIELDS = ['start_at', 'duration_min', 'tz', 'cal_sync', 'cal_status', 'cal_local_at', 'cal_error', 'zoho_event_uid', 'zoho_etag', 'zoho_modified_at'];

// Completa uma linha de tarefa (nova ou alteração) com start_at / tz / duração
// a partir de due_date + due_time. Sem hora → dia inteiro (start_at = null).
// Se a alteração não traz o fuso, usa o de origem da tarefa (ou o do aparelho).
export function withWhen(row, prev = null) {
  const out = { ...row };
  const touchesWhen = 'due_date' in row || 'due_time' in row || 'tz' in row;
  if (out.kind === 'reuniao') out.cal_sync = true;
  if (!prev && out.kind === 'reuniao' && !out.duration_min) out.duration_min = defaultDuration(out.stage);
  if (!touchesWhen && prev) return out;
  const date = row.due_date ?? prev?.due_date;
  const time = (row.due_time ?? prev?.due_time ?? '').trim();
  const tz = row.tz || prev?.tz || deviceTz();
  out.tz = tz;
  if (!date) return out;
  out.start_at = /^\d{2}:\d{2}$/.test(time) ? zonedToUtc(date, time, tz).toISOString() : null;
  return out;
}
