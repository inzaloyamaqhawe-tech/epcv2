import { html, icon, num, one, date, csv, download, formData, toast, mount, initials } from '../util.js';
import { visibleProperties, ratedAssessment, latestAssessment, certificateFor, certStatus, can, PROVINCES, OCCUPANCIES, ZONES, createProperty, startAssessment, gateChecks, userName, log, BANDS } from '../domain.js';
import { openImportDialog } from '../importer.js';
import { normalizeAssessment } from '../../shared/engine/normalization.js';
import { calculate } from '../../shared/engine/scoringEngine.js';

export const title = () => 'Properties';
const state = { q: '', province: '', grade: '', status: '', sort: 'name', dir: 1, tab: 'overview' };

const statusTone = s => ({ Approved: 'ok', 'Under Review': 'warn', Submitted: 'info', 'Revision Required': 'bad', Draft: 'idle' }[s] || 'idle');
const certTone = s => ({ Active: 'ok', 'Draft (Pending SANEDI)': 'warn', Expired: 'idle', Revoked: 'bad' }[s] || 'idle');
export const sig = (s, tone) => html`<span class="sig ${tone}">${s}</span>`;
export const grade = g => g ? html`<span class="grade ${g}" title="Predicted EPC rating ${g}">${g}</span>` : html`<span class="grade none" title="Not rated">–</span>`;

function rows(ws, me) {
  return visibleProperties(ws, me).map(p => {
    const latest = latestAssessment(ws, p.id), rated = ratedAssessment(ws, p.id), cert = rated && certificateFor(ws, rated.id);
    return { p, latest, rated, cert, grade: rated?.result?.grade || null, eui: rated?.result?.eui ?? null, status: latest?.status || 'Profile only', certStatus: cert ? certStatus(cert) : null };
  });
}

export function view(ctx) {
  const { ws, me, params } = ctx;
  // Dialog routes open once, then the address returns to the list so re-renders do not reopen them.
  if (params[0] === 'new' || params[0] === 'import') { const which = params[0]; history.replaceState(null, '', '#/properties'); params.length = 0; queueMicrotask(() => which === 'new' ? registerDialog(ctx) : importDialog(ctx)); }
  const all = rows(ws, me);
  const q = state.q.toLowerCase();
  const list = all.filter(r => (!q || `${r.p.name} ${r.p.ref} ${r.p.address} ${r.p.municipality}`.toLowerCase().includes(q)) && (!state.province || r.p.province === state.province) && (!state.grade || r.grade === state.grade) && (!state.status || r.status === state.status))
    .sort((a, b) => { const k = state.sort; const va = k === 'name' ? a.p.name : k === 'eui' ? a.eui ?? Infinity : k === 'nfa' ? a.p.nfa ?? 0 : a[k] ?? ''; const vb = k === 'name' ? b.p.name : k === 'eui' ? b.eui ?? Infinity : k === 'nfa' ? b.p.nfa ?? 0 : b[k] ?? ''; return (va > vb ? 1 : va < vb ? -1 : 0) * state.dir; });
  const selected = params[0] && !['new', 'import'].includes(params[0]) ? all.find(r => r.p.id === params[0]) : null;
  const th = (key, label, cls = '') => html`<th class="${cls}" ${state.sort === key ? html`aria-sort="${state.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button data-sort="${key}">${label}${state.sort === key ? (state.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`;
  return html`<div class="page">
    <div class="page-head">
      <div><h1>Properties</h1><p class="sub">${all.length} buildings in ${me.org.name}${me.scope === 'properties' ? ' shared with you' : ''}</p></div>
      <div class="actions">
        <button class="btn" data-export>${icon('download')}Export CSV</button>
        ${can(me, 'property.edit') ? html`<a class="btn" href="#/properties/import">${icon('upload')}Import CSV / Excel</a><a class="btn primary" href="#/properties/new">${icon('plus')}Register property</a>` : ''}
      </div>
    </div>
    <div class="split ${selected ? '' : 'closed'}">
      <section class="panel">
        <div class="toolbar">
          <label class="search">${icon('search')}<input type="search" placeholder="Name, reference, address" value="${state.q}" data-filter="q" aria-label="Search properties"></label>
          <select data-filter="province" aria-label="Province"><option value="">All provinces</option>${PROVINCES.map(p => html`<option ${state.province === p ? 'selected' : ''}>${p}</option>`)}</select>
          <select data-filter="grade" aria-label="Predicted rating"><option value="">All ratings</option>${BANDS.map(([g]) => html`<option ${state.grade === g ? 'selected' : ''}>${g}</option>`)}</select>
          <select data-filter="status" aria-label="Assessment status"><option value="">Any status</option>${['Profile only', 'Draft', 'Submitted', 'Under Review', 'Revision Required', 'Approved'].map(s => html`<option ${state.status === s ? 'selected' : ''}>${s}</option>`)}</select>
          <span class="meta">${list.length} shown</span>
        </div>
        <div class="table-wrap">${list.length ? html`<table class="table">
          <thead><tr>${th('name', 'Property')}<th>Province</th><th>Use · zone</th>${th('nfa', 'NFA m²', 'num')}${th('grade', 'Rating')}${th('eui', 'kWh/m²·a', 'num')}${th('status', 'Assessment')}<th>Certificate</th></tr></thead>
          <tbody>${list.map(r => html`<tr data-href="#/properties/${r.p.id}" tabindex="0" aria-selected="${selected?.p.id === r.p.id}">
            <td><div class="title-cell"><b>${r.p.name}</b><small><span class="mono">${r.p.ref}</span> · ${r.p.municipality || r.p.address || 'Address not recorded'}</small></div></td>
            <td>${r.p.province || '—'}</td><td>${r.p.occupancy ? `${r.p.occupancy} · zone ${r.p.zone}` : '—'}</td>
            <td class="num">${num(r.p.nfa)}</td><td>${grade(r.grade)}</td><td class="num">${one(r.eui)}</td>
            <td>${r.latest ? sig(r.status, statusTone(r.status)) : html`<span class="muted">Profile only</span>`}</td>
            <td>${r.certStatus ? sig(r.certStatus === 'Draft (Pending SANEDI)' ? 'Pending SANEDI' : r.certStatus, certTone(r.certStatus)) : html`<span class="muted">—</span>`}</td>
          </tr>`)}</tbody></table>` : html`<div class="empty">${icon('building')}<b>No properties match</b><span>Clear a filter or register a new property.</span></div>`}</div>
      </section>
      ${selected ? record(ctx, selected) : ''}
    </div>
  </div>`;
}

function record({ ws, me }, r) {
  const { p } = r;
  const history = ws.assessments.filter(a => a.propertyId === p.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const certs = ws.certificates.filter(c => c.propertyId === p.id);
  const grants = ws.grants.filter(g => g.propertyId === p.id);
  const open = history.find(a => a.status !== 'Approved');
  const tab = state.tab;
  return html`<aside class="panel record" aria-label="${p.name}">
    <div class="record-head">
      <div style="display:flex;gap:8px;align-items:flex-start"><div style="flex:1"><span class="ref">${p.ref}</span><h2>${p.name}</h2><p class="muted" style="font-size: 0.7812rem">${p.address || 'No address recorded'}</p></div><a class="btn ghost sm" href="#/properties" aria-label="Close record">${icon('x')}</a></div>
      <div class="rating-row">${r.grade ? html`<span class="grade lg ${r.grade}">${r.grade}</span>` : html`<span class="grade lg none">–</span>`}
        <div class="eui"><b>${r.eui != null ? one(r.eui) : '—'}</b><small>kWh/m²·a ${r.grade ? 'predicted from metered data' : 'not yet rated'}</small></div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${open ? html`<a class="btn primary sm" href="#/assessment/${open.id}/details">${icon('clipboard')}Open ${open.status.toLowerCase()} assessment</a>` : can(me, 'assessment.edit') ? html`<button class="btn primary sm" data-start="${p.id}">${icon('plus')}Start assessment</button>` : ''}
        ${r.rated ? html`<a class="btn sm" href="#/report/assessment/${r.rated.id}">${icon('printer')}Assessment report</a>` : ''}
      </div>
    </div>
    <div class="subtabs" role="tablist">${[['overview', 'Overview'], ['history', `Assessments (${history.length})`], ['certs', `Certificates (${certs.length})`], ['access', 'Access']].map(([id, label]) => html`<button role="tab" data-tab="${id}" aria-selected="${tab === id}">${label}</button>`)}</div>
    <div class="panel-body">
      ${tab === 'overview' ? html`
        <dl class="kv">
          <dt>Province</dt><dd>${p.province || '—'}</dd><dt>Municipality</dt><dd>${p.municipality || '—'}</dd><dt>Erf number</dt><dd class="mono">${p.erf || '—'}</dd><dt>Eskom account</dt><dd class="mono">${p.eskomAccount || '—'}</dd>
          <dt>Building use</dt><dd>${p.occupancy ? `${p.occupancy} — ${OCCUPANCIES[p.occupancy]}` : '—'}</dd><dt>Energy zone</dt><dd>${p.zone ? `Zone ${p.zone}` : '—'}</dd><dt>Ownership</dt><dd>${p.ownership || '—'}</dd>
          <dt>Net floor area</dt><dd>${p.nfa ? `${num(p.nfa)} m²` : '—'}</dd><dt>Gross floor area</dt><dd>${p.gfa ? `${num(p.gfa)} m²` : '—'}</dd>
        </dl>
        ${open ? html`<p class="section-title" style="margin-top:18px">Open assessment gate checks</p><ul class="gates" style="margin:0 -16px">${gateChecks(ws, open).map(g => html`<li class="${g.ok ? 'ok' : 'no'}">${icon(g.ok ? 'check' : 'clock')}<div>${g.label}${g.ok ? '' : html`<small>${g.errors[0]?.message}</small>`}</div></li>`)}</ul>` : ''}
        <p class="muted" style="font-size: 0.75rem;margin-top:14px">Live weather and document extraction are not connected in this build.</p>`
      : tab === 'history' ? (history.length ? html`<table class="table"><thead><tr><th>Started</th><th>Status</th><th>Rating</th><th></th></tr></thead><tbody>${history.map(a => html`<tr><td>${date(a.createdAt)}${a.renewalOf ? html` <span class="tag">Renewal</span>` : ''}</td><td>${sig(a.status, statusTone(a.status))}</td><td>${grade(a.status === 'Approved' ? a.result?.grade : null)}</td><td class="num"><a href="#/assessment/${a.id}/details">Open</a></td></tr>`)}</tbody></table>` : html`<div class="empty">${icon('clipboard')}<b>No assessments yet</b></div>`)
      : tab === 'certs' ? (certs.length ? html`<table class="table"><thead><tr><th>Internal no.</th><th>SANEDI no.</th><th>Status</th></tr></thead><tbody>${certs.map(c => html`<tr data-href="#/register/${c.id}"><td class="mono">${c.internalNo}</td><td class="mono">${c.sanediNo || '—'}</td><td>${sig(certStatus(c), certTone(certStatus(c)))}</td></tr>`)}</tbody></table>` : html`<div class="empty">${icon('award')}<b>No certificates</b><span>A pending certificate is created when an assessment is approved.</span></div>`)
      : html`
        <p class="muted" style="font-size: 0.8125rem;margin-bottom:12px">People with organisation-wide access see every property. Owners and external auditors with selected-property access see only properties granted here.</p>
        <ul class="dot-list">${grants.length ? grants.map(g => html`<li><span class="avatar" style="width:26px;height:26px;font-size: 0.625rem">${initials(userName(ws, g.userId))}</span><div style="flex:1"><b>${userName(ws, g.userId)}</b><div class="muted" style="font-size: 0.75rem">${ws.memberships.find(m => m.userId === g.userId && m.orgId === me.orgId)?.role} · ${g.expires ? `until ${date(g.expires)}` : 'no end date'}</div></div>${can(me, 'team.manage') ? html`<button class="btn ghost sm" data-revoke="${g.userId}">Remove</button>` : ''}</li>`) : html`<li class="muted">No selected-property access granted.</li>`}</ul>
        ${can(me, 'team.manage') ? html`<form class="grid" style="--cols:1;margin-top:14px" data-grant>
          <label class="field"><span>Grant access to</span><select name="userId" required>${ws.memberships.filter(m => m.orgId === me.orgId && m.scope === 'properties' && m.active).map(m => html`<option value="${m.userId}">${userName(ws, m.userId)} — ${m.role}</option>`)}</select></label>
          <label class="field"><span>Access ends</span><input type="date" name="expires"><small>Leave empty for no end date. Auditors should have an end date.</small></label>
          <button class="btn primary">Grant access</button></form>` : ''}`}
    </div>
  </aside>`;
}

export function bind(main, ctx) {
  const { act, go, params, render } = ctx;
  main.querySelectorAll('[data-filter]').forEach(el => el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', () => {
    state[el.dataset.filter] = el.value;
    const pos = el.selectionStart; render();
    const again = document.querySelector(`[data-filter="${el.dataset.filter}"]`); if (el.tagName === 'INPUT') { again.focus(); again.setSelectionRange(pos, pos); }
  }));
  main.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { state.dir = state.sort === b.dataset.sort ? -state.dir : 1; state.sort = b.dataset.sort; render(); });
  main.querySelectorAll('tr[data-href]').forEach(tr => { tr.onclick = e => { if (!e.target.closest('a,button')) go(tr.dataset.href); }; tr.onkeydown = e => { if (e.key === 'Enter') go(tr.dataset.href); }; });
  main.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { state.tab = b.dataset.tab; render(); });
  main.querySelector('[data-export]')?.addEventListener('click', () => {
    const r = rows(ctx.ws, ctx.me);
    download('bolide-properties.csv', csv([['Reference', 'Name', 'Address', 'Province', 'Municipality', 'Erf', 'Occupancy', 'Zone', 'NFA m2', 'GFA m2', 'Predicted rating', 'kWh/m2/yr', 'Assessment status', 'Certificate status'], ...r.map(x => [x.p.ref, x.p.name, x.p.address, x.p.province, x.p.municipality, x.p.erf, x.p.occupancy, x.p.zone, x.p.nfa, x.p.gfa, x.grade, x.eui?.toFixed(1), x.status, x.certStatus])]), 'text/csv');
  });
  main.querySelector('[data-start]')?.addEventListener('click', async e => { const a = await act((ws, me) => startAssessment(ws, me, e.currentTarget.dataset.start), 'Assessment started'); if (a) go(`#/assessment/${a.id}/details`); });
  main.querySelectorAll('[data-revoke]').forEach(b => b.onclick = () => act((ws, me) => { ws.grants = ws.grants.filter(g => !(g.propertyId === params[0] && g.userId === b.dataset.revoke)); log(ws, me, 'Property access removed', 'property', params[0], { user: b.dataset.revoke }); }, 'Access removed'));
  main.querySelector('[data-grant]')?.addEventListener('submit', e => {
    e.preventDefault(); const f = formData(e.target);
    act((ws, me) => { ws.grants = ws.grants.filter(g => !(g.propertyId === params[0] && g.userId === f.userId)); ws.grants.push({ orgId: me.orgId, propertyId: params[0], userId: f.userId, expires: f.expires || null, grantedBy: me.id, at: new Date().toISOString() }); log(ws, me, 'Property access granted', 'property', params[0], { user: f.userId, expires: f.expires || null }); }, 'Access granted');
  });
}

function registerDialog(ctx) {
  const d = document.createElement('dialog'); d.className = 'wide'; document.body.append(d);
  mount(d, html`<form method="dialog" data-reg><div class="d-head"><h2>Register a property</h2><button type="button" class="btn ghost sm x" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="d-body"><div class="grid" style="--cols:3">
      <label class="field" style="grid-column:span 2"><span>Property name</span><input name="name" required autofocus></label>
      <label class="field"><span>Reference</span><input name="ref" placeholder="Generated if empty"></label>
      <label class="field" style="grid-column:span 3"><span>Physical address</span><input name="address"></label>
      <label class="field"><span>Province</span><select name="province" required>${PROVINCES.map(p => html`<option>${p}</option>`)}</select></label>
      <label class="field"><span>Municipality</span><input name="municipality"></label>
      <label class="field"><span>Erf number</span><input name="erf"></label>
      <label class="field"><span>Eskom account</span><input name="eskomAccount"></label>
      <label class="field"><span>Building use</span><select name="occupancy">${Object.entries(OCCUPANCIES).map(([k, v]) => html`<option value="${k}">${k} — ${v}</option>`)}</select></label>
      <label class="field"><span>Energy zone (SANS 10400-XA)</span><select name="zone">${ZONES.map(z => html`<option>${z}</option>`)}</select></label>
      <label class="field"><span>Ownership</span><select name="ownership"><option>Private</option><option>State</option></select></label>
      <label class="field"><span>Net floor area m²</span><input name="nfa" type="number" min="0" step="any"></label>
      <label class="field"><span>Gross floor area m²</span><input name="gfa" type="number" min="0" step="any"></label>
    </div></div>
    <div class="d-foot"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary">Register property</button></div></form>`);
  d.querySelectorAll('[data-close]').forEach(b => b.onclick = () => d.close());
  d.addEventListener('close', () => d.remove());
  d.querySelector('[data-reg]').addEventListener('submit', async e => {
    e.preventDefault(); const p = await ctx.act((ws, me) => createProperty(ws, me, formData(e.target)), 'Property registered');
    if (p) { d.close(); ctx.go(`#/properties/${p.id}`); }
  });
  d.showModal();
}

function importDialog(ctx) {
  const existing = ctx.ws.assessments.filter(a => a.orgId === ctx.me.orgId).map(a => a.data);
  openImportDialog({ type: 'properties', title: 'Import properties from CSV / Excel', existing, onCommit: (values, filename) => ctx.act((ws, me) => {
    for (const v of values) {
      const p = createProperty(ws, me, { ...v, ref: v.sourceReference });
      const data = normalizeAssessment({ ...v, months: [] });
      const a = { id: `asmt-${crypto.randomUUID().slice(0, 8)}`, orgId: me.orgId, propertyId: p.id, status: 'Draft', version: 1, data, result: null, contributors: [{ userId: me.id, kind: 'imported' }], notes: [], createdBy: me.id, submittedBy: null, reviewedBy: null, renewalOf: null, importedFrom: filename, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      ws.assessments.push(a);
    }
    log(ws, me, `Imported ${values.length} properties`, 'import', null, { filename });
    return values.length;
  }, n => `Imported ${n} properties as drafts`) });
}
