import { html, icon, initials, dateTime, date, num, one, rand, daysUntil } from '../util.js';
import { workQueue, visibleAssessments, visibleProperties, userName, ratedAssessment, latestAssessment, certStatus, can, savings, BANDS } from '../domain.js';
import { FRAMEWORKS } from '../seed.js';
import { sig, grade } from './properties.js';

// Overview: the portfolio's energy position. The home screen of the system.
export const title = () => 'Overview';
const ASSESS_TONE = { Draft: 'idle', Submitted: 'info', 'Under Review': 'info', 'Revision Required': 'bad', Approved: 'ok' };
const CERT_TONE = { Active: 'ok', 'Draft (Pending SANEDI)': 'warn', Expired: 'idle', Revoked: 'bad' };
const state = { sort: 'eui' };

export function view({ ws, me }) {
  const buildings = visibleProperties(ws, me).filter(p => p.nfa);
  const visible = new Set(buildings.map(p => p.id));
  const rows = buildings.map(p => {
    const r = ratedAssessment(ws, p.id), l = latestAssessment(ws, p.id);
    const c = ws.certificates.filter(x => x.propertyId === p.id && x.orgId === me.orgId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return { p, r, l, c, st: c && certStatus(c), ratio: r ? r.result.eui / r.data.benchmark : null };
  });
  const sorters = { eui: (a, b) => (b.r?.result.eui ?? -1) - (a.r?.result.eui ?? -1), name: (a, b) => a.p.name.localeCompare(b.p.name), expiry: (a, b) => String(a.c?.expires || '9').localeCompare(String(b.c?.expires || '9')) };
  rows.sort(sorters[state.sort]);
  const rated = rows.filter(x => x.r);
  const area = rated.reduce((t, x) => t + x.r.result.assessedArea, 0), energy = rated.reduce((t, x) => t + x.r.result.net, 0);
  const certs = ws.certificates.filter(c => c.orgId === me.orgId && visible.has(c.propertyId)).map(c => ({ c, st: certStatus(c) }));
  const expiring = certs.filter(x => x.st === 'Active' && daysUntil(x.c.expires) <= 90);
  const as = new Set(visibleAssessments(ws, me).map(a => a.id));
  const saved = ws.initiatives.filter(i => i.orgId === me.orgId && as.has(i.assessmentId) && i.status !== 'Rejected').reduce((t, i) => t + savings(i).zar, 0);
  const dist = BANDS.map(([g, , color], i) => ({ g, color, n: rated.filter(x => x.r.result.grade === g).length, w: 34 + i * 11 }));
  const tasks = workQueue(ws, me);
  const comp = ws.compliance.filter(c => c.orgId === me.orgId);
  const feed = ws.audit.filter(e => e.orgId === me.orgId).slice(-6).reverse();

  return html`<div class="page">
    <div class="page-head">
      <div><div class="crumbs">${me.org.name}</div><h1>Portfolio overview</h1><p class="sub">Energy performance and EPC status across ${buildings.length} building${buildings.length === 1 ? '' : 's'}, as at ${date(new Date().toISOString())}.</p></div>
      <div class="actions"><a class="btn" href="#/report/portfolio">${icon('printer')}Portfolio report</a>${can(me, 'property.edit') ? html`<a class="btn primary" href="#/properties/new">${icon('plus')}Register property</a>` : ''}</div>
    </div>

    <div class="kpis">
      <a href="#/properties"><small>Buildings</small><b>${buildings.length}</b><span>${rated.length} with an approved rating</span></a>
      <div><small>Rated floor area</small><b>${num(area)} <i>m²</i></b><span>Vacancy-adjusted</span></div>
      <div><small>Portfolio intensity</small><b>${area ? one(energy / area) : '—'} <i>kWh/m²·a</i></b><span>Area-weighted, net energy</span></div>
      <a href="#/register"><small>Active certificates</small><b>${certs.filter(x => x.st === 'Active').length}</b><span>${certs.filter(x => x.st === 'Draft (Pending SANEDI)').length} pending SANEDI</span></a>
      <a href="#/register" class="${expiring.length ? 'warn' : ''}"><small>Expiring in 90 days</small><b>${expiring.length}</b><span>${expiring.length ? 'Plan renewals now' : 'None due'}</span></a>
      <a href="#/savings"><small>Savings identified</small><b>${rand(saved)}</b><span>Per year, excluding rejected</span></a>
    </div>

    <div class="overview">
      <div class="ov-main">
        <div class="ov-pair">
          <section class="panel">
            <div class="panel-head"><h2>Rating distribution</h2><span class="sub">Approved predicted ratings</span></div>
            <div class="panel-body"><div class="eplabel" role="img" aria-label="${dist.map(d => `${d.g}: ${d.n}`).join(', ')}">${dist.map(d => html`<div class="${d.n ? '' : 'zero'}"><span style="width:${d.w}%;background:${d.color}">${d.g}</span><b>${d.n || ''}</b></div>`)}</div></div>
          </section>
          <section class="panel">
            <div class="panel-head"><h2>Assessment status</h2><span class="sub">${as.size} assessments</span></div>
            <div class="panel-body"><ul class="stat-list">${[['Draft', 'Draft'], ['Submitted', 'Submitted'], ['Under Review', 'Under review'], ['Revision Required', 'Revision required'], ['Approved', 'Approved']].map(([s, label]) => { const n = visibleAssessments(ws, me).filter(a => a.status === s).length; return html`<li><a href="#/assessments?status=${encodeURIComponent(s)}">${sig(label, ASSESS_TONE[s])}<b>${n}</b></a></li>`; })}</ul></div>
          </section>
        </div>

        <section class="panel">
          <div class="panel-head"><h2>Buildings</h2><div class="actions"><div class="seg" role="group" aria-label="Sort">${[['eui', 'Highest intensity'], ['expiry', 'Expiry'], ['name', 'Name']].map(([k, l]) => html`<button data-sort="${k}" aria-pressed="${state.sort === k}">${l}</button>`)}</div></div></div>
          <div class="table-wrap"><table class="table"><thead><tr><th>Building</th><th>Rating</th><th class="num">EUI</th><th style="width:150px">Against reference</th><th>Assessment</th><th>Certificate</th></tr></thead><tbody>
            ${rows.map(({ p, r, l, c, st, ratio }) => html`<tr data-href="#/properties/${p.id}" tabindex="0">
              <td><div class="title-cell"><b>${p.name}</b><small>${p.ref} · ${p.municipality || p.province}</small></div></td>
              <td>${grade(r?.result.grade)}</td>
              <td class="num">${r ? one(r.result.eui) : html`<span class="muted">—</span>`}</td>
              <td>${ratio != null ? html`<div class="refbar" title="${one(ratio * 100)}% of the reference intensity"><i style="width:${Math.min(ratio / 1.8, 1) * 100}%;background:${BANDS.find(b => b[0] === r.result.grade)?.[2]}"></i><em style="left:${1 / 1.8 * 100}%"></em></div>` : html`<span class="muted" style="font-size:0.75rem">Not rated</span>`}</td>
              <td>${l ? sig(l.status, ASSESS_TONE[l.status]) : html`<span class="muted">None</span>`}</td>
              <td>${c ? html`<div class="title-cell">${sig(st === 'Draft (Pending SANEDI)' ? 'Pending SANEDI' : st, CERT_TONE[st])}<small>${c.expires ? `Expires ${date(c.expires)}` : c.internalNo}</small></div>` : html`<span class="muted">—</span>`}</td>
            </tr>`)}
          </tbody></table></div>
          <p class="muted" style="padding:10px 16px;font-size:0.75rem;border-top:1px solid var(--line)">Ratings are predictions from approved assessments of metered data, not Energy Performance Certificates. The marker on each bar is the reference intensity (100%).</p>
        </section>
      </div>

      <aside class="ov-side">
        <section class="panel">
          <div class="panel-head"><h2>Needs your attention</h2><div class="actions"><a class="btn ghost sm" href="#/work">All tasks${tasks.length ? ` (${tasks.length})` : ''}</a></div></div>
          ${tasks.length ? html`<ul class="mini-tasks">${tasks.slice(0, 4).map(t => html`<li><a href="${t.href}"><b>${t.title}</b><small>${t.detail}</small></a><span class="tag ${t.priority === 0 ? 'bad' : t.priority === 1 ? 'accent' : ''}">${t.action}</span></li>`)}</ul>` : html`<p class="panel-body muted">Nothing is waiting on you.</p>`}
        </section>
        <section class="panel">
          <div class="panel-head"><h2>Compliance</h2><div class="actions"><a class="btn ghost sm" href="#/compliance">Open</a></div></div>
          <div class="panel-body" style="display:grid;gap:12px">${Object.keys(FRAMEWORKS).map(f => { const list = comp.filter(i => i.framework === f), done = list.filter(i => ['Compliant', 'Not applicable'].includes(i.status)).length; return html`<a class="comp-row" href="#/compliance/${encodeURIComponent(f)}"><span>${f}</span><small>${done}/${list.length}</small><div class="progress"><i style="width:${list.length ? done / list.length * 100 : 0}%"></i></div></a>`; })}</div>
        </section>
        <section class="panel">
          <div class="panel-head"><h2>Recent activity</h2>${can(me, 'audit.read') ? html`<div class="actions"><a class="btn ghost sm" href="#/admin/audit">Audit log</a></div>` : ''}</div>
          <ul class="panel-body feed">${feed.map(e => html`<li><span class="avatar">${initials(userName(ws, e.userId))}</span><div>${e.action}<small>${userName(ws, e.userId)} · ${dateTime(e.at)}</small></div></li>`)}</ul>
        </section>
      </aside>
    </div>
  </div>`;
}

export function bind(main, { go, render }) {
  main.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { state.sort = b.dataset.sort; render(); });
  main.querySelectorAll('tr[data-href]').forEach(tr => { tr.onclick = () => go(tr.dataset.href); tr.onkeydown = e => e.key === 'Enter' && go(tr.dataset.href); });
}
