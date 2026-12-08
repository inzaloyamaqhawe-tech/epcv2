import * as store from './store.js';
import { seedWorkspace } from './seed.js';
import { html, raw, mount, icon, $, $$, toast, initials, escape } from './util.js';
import { actor, membershipsOf, visibleProperties, visibleAssessments, workQueue, RuleError, can } from './domain.js';
import { ConflictError } from './store.js';
import * as overview from './views/overview.js';
import * as work from './views/work.js';
import * as properties from './views/properties.js';
import * as assessment from './views/assessment.js';
import * as register from './views/register.js';
import * as savingsView from './views/savings.js';
import * as compliance from './views/compliance.js';
import * as solar from './views/solar.js';
import * as reports from './views/reports.js';
import * as admin from './views/admin.js';
import * as verify from './views/verify.js';
import * as signin from './views/signin.js';

const MODULES = [
  { id: 'overview', label: 'Overview', icon: 'bolt', view: overview },
  { id: 'properties', label: 'Properties', icon: 'building', view: properties },
  { id: 'assessments', label: 'Assessments', icon: 'clipboard', view: assessment },
  { id: 'register', label: 'EPC register', icon: 'award', view: register },
  { id: 'savings', label: 'Savings', icon: 'coins', view: savingsView },
  { id: 'compliance', label: 'Compliance', icon: 'shield', view: compliance },
  { id: 'solar', label: 'Solar', icon: 'sun', view: solar },
  { id: 'reports', label: 'Reports', icon: 'file', view: reports },
  { id: 'admin', label: 'Team & audit', icon: 'users', view: admin, show: me => can(me, 'team.manage') || can(me, 'audit.read') },
];
const ROUTES = { assessment: assessment, report: reports, work };

const root = document.getElementById('root');
let current = { cleanup: null };

// ----- Actions: every change goes through here so errors surface consistently.
export async function act(mutate, success, opts) {
  try {
    const result = await store.commit(ws => { const me = actor(ws); if (!me) throw new RuleError('Sign in again'); return mutate(ws, me); }, opts);
    if (success) toast(typeof success === 'function' ? success(result) : success);
    return result;
  } catch (e) {
    toast(e instanceof RuleError || e instanceof ConflictError ? e.message : `Could not save: ${e.message}`, 'error');
    if (!(e instanceof RuleError || e instanceof ConflictError)) console.error(e);
    return undefined;
  }
}
export const go = hash => { if (location.hash === hash) render(); else location.hash = hash; };

function parse() {
  const [path, search = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [name = 'overview', ...params] = path.split('/').map(decodeURIComponent);
  return { name: name || 'overview', params, query: Object.fromEntries(new URLSearchParams(search)) };
}

function shell(ws, me, active) {
  const orgs = membershipsOf(ws, me.id);
  const tasks = workQueue(ws, me).filter(i => i.priority <= 1).length;
  return html`
  <div class="app">
    <header class="bar">
      <a class="brand" href="#/overview" aria-label="Bolide Energy Pro home"><img src="brand/bolide-mark.jpg" alt=""><b>Energy Pro</b><small>EPC OPS</small></a>
      <button class="org-switch" id="org-btn" aria-haspopup="menu" title="Switch organisation">${icon('building')}<span>${me.org.name}</span>${orgs.length > 1 ? icon('chevron') : ''}</button>
      <button class="cmd" id="cmd-btn" aria-label="Search or jump to (Ctrl K)">${icon('search')}<span>Search properties, assessments, actions…</span><kbd>Ctrl K</kbd></button>
      <div class="bar-actions">
        <a class="bar-task" href="#/work" ${raw(active === '' ? 'aria-current="page"' : '')} title="Tasks waiting on you">${icon('inbox')}<span>My tasks</span>${tasks ? html`<b>${tasks}</b>` : ''}</a>
        <button class="bar-btn" id="theme-btn" title="Switch light or dark" aria-label="Switch light or dark">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>
        <button class="who" id="who-btn" aria-haspopup="menu"><span class="avatar">${initials(me.name)}</span><span class="who-text"><b>${me.name}</b><small>${me.role}${me.scope === 'properties' ? ' · selected properties' : ''}</small></span></button>
      </div>
    </header>
    <nav class="tabs" aria-label="Modules">
      ${MODULES.filter(m => !m.show || m.show(me)).map(m => { const n = m.count?.(ws, me); return html`<a href="#/${m.id}" ${raw(active === m.id ? 'aria-current="page"' : '')}>${icon(m.icon)}${m.label}${n ? html`<span class="count">${n}</span>` : ''}</a>`; })}
    </nav>
    <main id="main-content" tabindex="-1"></main>
  </div>`;
}

export function render() {
  const ws = store.get();
  const { name, params, query } = parse();
  current.cleanup?.(); current.cleanup = null;
  if (name === 'verify') { mount(root, verify.view({ ws, params })); return; }
  const me = actor(ws);
  if (!me || name === 'signin') { mount(root, signin.view({ ws })); signin.bind(root, { ws, store, render }); return; }
  const mod = MODULES.find(m => m.id === name);
  const view = ROUTES[name] || mod?.view || overview;
  const activeTab = name === 'assessment' ? 'assessments' : name === 'report' ? 'reports' : name === 'work' ? '' : (mod?.id || 'overview');
  const ctx = { ws, me, params, query, name, act, go, render, store };
  const draw = () => {
    mount(root, shell(ws, me, activeTab));
    const main = $('#main-content');
    const out = view.view(ctx);
    mount(main, out);
    document.title = `${view.title?.(ctx) || 'Bolide Energy Pro'} · Bolide Energy Pro`;
    current.cleanup = view.bind?.(main, ctx) || null;
    bindShell(ws, me);
  };
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches && root.dataset.ready) {
    // A newer navigation skips the running transition; that is expected, not an error.
    const t = document.startViewTransition(() => { try { draw(); } catch (e) { console.error(e); throw e; } });
    for (const p of [t.ready, t.finished, t.updateCallbackDone]) p?.catch(() => {});
  } else draw();
  root.dataset.ready = '1';
}

// ----- Menus
function openMenu(anchor, content, onClick) {
  $$('.menu').forEach(m => m.remove());
  const el = document.createElement('div');
  el.className = 'menu'; el.setAttribute('role', 'menu'); el.popover = 'auto';
  mount(el, content); document.body.append(el);
  const r = anchor.getBoundingClientRect();
  el.showPopover?.();
  const w = el.offsetWidth;
  el.style.top = `${r.bottom + 6}px`; el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
  el.addEventListener('toggle', e => { if (e.newState === 'closed') el.remove(); });
  el.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { el.hidePopover?.(); el.remove(); onClick(b.dataset.v); } });
  el.querySelector('button,a')?.focus();
}

function bindShell(ws, me) {
  $('#theme-btn').onclick = () => {
    const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    localStorage.setItem('epc-v2-theme', document.documentElement.dataset.theme);
    render();
  };
  $('#org-btn').onclick = e => {
    const orgs = membershipsOf(ws, me.id);
    openMenu(e.currentTarget, html`<div class="menu-label">Organisations you belong to</div>${orgs.map(m => html`<button data-v="${m.orgId}" role="menuitemradio" aria-checked="${m.orgId === me.orgId}">${icon('building')}${m.org.name}<small>${m.role}</small></button>`)}`,
      id => store.commit(w => { w.session.orgId = id; }).then(() => { toast('Switched organisation'); go('#/overview'); }));
  };
  $('#who-btn').onclick = e => {
    const people = ws.users.filter(u => ws.memberships.some(m => m.userId === u.id && m.active));
    openMenu(e.currentTarget, html`
      <div class="menu-label">Act as (sample workspace)</div>
      ${people.map(u => { const m = ws.memberships.find(x => x.userId === u.id && x.orgId === me.orgId) || ws.memberships.find(x => x.userId === u.id); return html`<button data-v="as:${u.id}" role="menuitemradio" aria-checked="${u.id === me.id}"><span class="avatar" style="width:22px;height:22px;font-size: 0.5625rem">${initials(u.name)}</span>${u.name}<small>${m.role}</small></button>`; })}
      <hr><button data-v="signout">${icon('arrow')}Sign out</button>`,
      v => {
        if (v === 'signout') return store.commit(w => { w.session.userId = null; }).then(() => go('#/signin'));
        const id = v.slice(3);
        store.commit(w => { w.session.userId = id; if (!w.memberships.some(m => m.userId === id && m.orgId === w.session.orgId && m.active)) w.session.orgId = w.memberships.find(m => m.userId === id && m.active).orgId; })
          .then(() => { toast(`Now acting as ${ws.users.find(u => u.id === id).name}`); render(); });
      });
  };
  $('#cmd-btn').onclick = () => palette(ws, me);
}

// ----- Command palette (Ctrl/Cmd+K)
function palette(ws, me) {
  $$('dialog.palette').forEach(d => d.remove());
  const d = document.createElement('dialog'); d.className = 'palette';
  const props = visibleProperties(ws, me), as = visibleAssessments(ws, me);
  const items = [
    ...MODULES.filter(m => !m.show || m.show(me)).map(m => ({ group: 'Go to', label: m.label, icon: m.icon, href: `#/${m.id}` })), { group: 'Go to', label: 'My tasks', icon: 'inbox', href: '#/work' },
    ...(can(me, 'property.edit') ? [{ group: 'Actions', label: 'Register a property', icon: 'plus', href: '#/properties/new' }, { group: 'Actions', label: 'Import properties from CSV / Excel', icon: 'upload', href: '#/properties/import' }] : []),
    { group: 'Actions', label: 'Portfolio summary report', icon: 'printer', href: '#/report/portfolio' },
    ...props.map(p => ({ group: 'Properties', label: p.name, icon: 'building', hint: p.ref, href: `#/properties/${p.id}` })),
    ...as.map(a => ({ group: 'Assessments', label: `${a.data.name}`, icon: 'clipboard', hint: a.status, href: `#/assessment/${a.id}/details` })),
  ];
  d.innerHTML = `<div class="p-input">${icon('search')}<input type="search" placeholder="Type a property, assessment or action" aria-label="Search" autocomplete="off"></div><ul role="listbox"></ul><footer><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></footer>`;
  document.body.append(d); d.showModal();
  const input = d.querySelector('input'), list = d.querySelector('ul');
  let sel = 0, shown = [];
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    shown = items.filter(i => !q || `${i.label} ${i.hint || ''} ${i.group}`.toLowerCase().includes(q)).slice(0, 40);
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    let last = '';
    list.innerHTML = shown.length ? shown.map((i, n) => { const g = i.group !== last ? `<li class="group">${escape(i.group)}</li>` : ''; last = i.group; return `${g}<li><button role="option" data-n="${n}" aria-selected="${n === sel}">${icon(i.icon)}${escape(i.label)}${i.hint ? `<small>${escape(i.hint)}</small>` : ''}</button></li>`; }).join('') : '<li class="group">No matches</li>';
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  };
  const open = n => { const i = shown[n]; if (i) { d.close(); go(i.href); } };
  input.addEventListener('input', () => { sel = 0; draw(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, shown.length - 1); draw(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); }
    if (e.key === 'Enter') { open(sel); e.preventDefault(); }
  });
  list.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) open(Number(b.dataset.n)); });
  d.addEventListener('close', () => { d.remove(); $('#cmd-btn')?.focus(); });
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  draw(); input.focus();
}

addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { const ws = store.get(), me = ws && actor(ws); if (me) { e.preventDefault(); palette(ws, me); } }
});
// Skip link focuses content without changing the route.
document.addEventListener('click', e => { if (e.target.closest('[data-skip]')) { e.preventDefault(); $('#main-content')?.focus(); } });
addEventListener('hashchange', render);

try {
  await store.load(seedWorkspace);
  store.subscribe(() => render());
  render();
} catch (e) {
  root.innerHTML = `<div class="verify"><div class="panel panel-body"><h2>Could not open the workspace</h2><p class="muted">${escape(e.message)}</p><p class="muted">Private browsing or blocked site storage can cause this.</p></div></div>`;
}
