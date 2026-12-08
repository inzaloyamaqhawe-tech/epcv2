// Safe HTML templating: every interpolated value is escaped unless it is
// already a SafeHTML fragment. Arrays are joined. null/undefined/false render
// nothing. This removes the "forgot to escape" class of bugs by default.
class SafeHTML { constructor(value) { this.value = value; } toString() { return this.value; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };
export const escape = value => String(value).replace(/[&<>"'`]/g, c => ESC[c]);
const render = value => value == null || value === false ? '' : value instanceof SafeHTML ? value.value : Array.isArray(value) ? value.map(render).join('') : escape(value);
export const html = (strings, ...values) => new SafeHTML(strings.reduce((out, s, i) => out + s + (i < values.length ? render(values[i]) : ''), ''));
export const raw = value => new SafeHTML(String(value));
export const mount = (el, fragment) => { el.innerHTML = render(fragment); };

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const uid = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();
export const today = () => new Date().toISOString().slice(0, 10);

const nf0 = new Intl.NumberFormat('en-ZA', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('en-ZA', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
export const num = (v, digits = 0) => v == null || !Number.isFinite(Number(v)) ? '—' : (digits ? new Intl.NumberFormat('en-ZA', { maximumFractionDigits: digits, minimumFractionDigits: digits }) : nf0).format(Number(v));
export const one = v => v == null || !Number.isFinite(Number(v)) ? '—' : nf1.format(Number(v));
export const rand = v => v == null || !Number.isFinite(Number(v)) ? '—' : 'R ' + nf0.format(Math.round(Number(v)));
export const date = v => v ? new Date(v.length === 10 ? v + 'T00:00:00' : v).toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
export const dateTime = v => v ? new Date(v).toLocaleString('en-ZA', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
export const monthLabel = m => m ? new Date(m + '-01T00:00:00').toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' }) : '—';
export const initials = name => String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('');
export const daysUntil = d => d ? Math.round((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 86400000) : null;
export const plural = (n, word, many = word + 's') => `${num(n)} ${n === 1 ? word : many}`;

export function download(filename, content, type = 'text/plain') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// CSV cells that start with = + - @ are neutralised so spreadsheets do not run them.
export function csv(rows) {
  const cell = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n');
}

const ICONS = {
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2|M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  building: 'M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z|M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2|M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2|M10 6h4|M10 10h4|M10 14h4|M10 18h4',
  clipboard: 'M9 2h6v4H9z|M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2|M9 12l2 2 4-4',
  award: 'M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14z|M8.21 13.89 7 23l5-3 5 3-1.21-9.12',
  coins: 'M12 2v20|M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z|M9 12l2 2 4-4',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M12 2v2|M12 20v2|m4.93 4.93 1.41 1.41|m17.66 17.66 1.41 1.41|M2 12h2|M20 12h2|m6.34 17.66-1.41 1.41|m19.07 4.93-1.41 1.41',
  moon: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6|M16 13H8|M16 17H8|M10 9H8',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M22 21v-2a4 4 0 0 0-3-3.87|M16 3.13a4 4 0 0 1 0 7.75',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z|m21 21-4.3-4.3',
  plus: 'M12 5v14|M5 12h14',
  check: 'M20 6 9 17l-5-5',
  x: 'M18 6 6 18|M6 6l12 12',
  alert: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z|M12 9v4|M12 17h.01',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M12 6v6l4 2',
  upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4|M17 8l-5-5-5 5|M12 3v12',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4|M7 10l5 5 5-5|M12 15V3',
  arrow: 'M5 12h14|m12 5 7 7-7 7',
  back: 'M19 12H5|m12 19-7-7 7-7',
  printer: 'M6 9V2h12v7|M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2|M6 14h12v8H6z',
  history: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8|M3 3v5h5|M12 7v5l4 2',
  link: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71|M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  command: 'M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3',
  flag: 'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z|M4 22v-7',
  bolt: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z',
  trash: 'M3 6h18|M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6|M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  key: 'M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0 3 3L22 7l-3-3m-3.5 3.5L19 4',
  chevron: 'm9 18 6-6-6-6',
  refresh: 'M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8|M3 3v5h5|M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16|M16 16h5v5',
};
export const icon = (name, cls = '') => raw(`<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${(ICONS[name] || '').split('|').map(d => `<path d="${d}"/>`).join('')}</svg>`);

// Small toast for confirmations and errors.
export function toast(message, tone = 'ok') {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast ${tone}`; el.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  el.textContent = message;
  host.append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, tone === 'error' ? 6000 : 3200);
}

// Form helper: reads named controls into an object (numbers stay strings; callers convert).
export const formData = form => Object.fromEntries(new FormData(form).entries());

// Styled confirmation dialog. Resolves to false when cancelled, true when
// confirmed, or the typed text when `input` is set.
export function ask({ title, body = '', confirm = 'Confirm', danger = false, input = null, placeholder = '' }) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog"><div class="d-head"><h2>${escape(title)}</h2></div><div class="d-body"><p class="muted">${escape(body)}</p>${input ? `<label class="field"><span>${escape(input)}</span><textarea rows="3" required placeholder="${escape(placeholder)}"></textarea></label>` : ''}</div><div class="d-foot"><button type="button" class="btn" value="cancel">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" value="ok">${escape(confirm)}</button></div></form>`;
    document.body.append(d);
    let result = false;
    d.querySelector('[value=cancel]').onclick = () => d.close();
    d.querySelector('form').addEventListener('submit', e => { const t = d.querySelector('textarea'); if (t && !t.value.trim()) { e.preventDefault(); t.focus(); return; } result = t ? t.value.trim() : true; });
    d.addEventListener('close', () => { d.remove(); resolve(result); });
    d.showModal();
    (d.querySelector('textarea') || d.querySelector('[value=ok]')).focus();
  });
}
