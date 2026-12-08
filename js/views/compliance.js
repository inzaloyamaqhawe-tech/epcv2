import { html, icon, dateTime } from '../util.js';
import { can, COMPLIANCE_STATUSES, userName, log } from '../domain.js';
import { FRAMEWORKS } from '../seed.js';

export const title = () => 'Compliance';
const tone = s => ({ Compliant: 'ok', 'In progress': 'warn', 'Not applicable': 'idle' }[s] || 'bad');

export function view({ ws, me, params }) {
  const fw = Object.keys(FRAMEWORKS).includes(params[0]) ? params[0] : Object.keys(FRAMEWORKS)[0];
  const items = ws.compliance.filter(c => c.orgId === me.orgId);
  const editable = can(me, 'compliance.edit');
  const history = ws.audit.filter(e => e.orgId === me.orgId && e.entity === 'compliance' && e.detail?.framework === fw).slice(-10).reverse();
  return html`<div class="page">
    <div class="page-head"><div><h1>Compliance centre</h1><p class="sub">Checklists for POPIA, ISO 50001, SANS 10400-XA and the National Building Regulations. Every status change is written to the audit log.</p></div>
      <div class="actions"><a class="btn" href="#/report/compliance">${icon('printer')}Compliance report</a></div></div>
    <div class="fw-grid">
      <nav class="panel fw-list" aria-label="Frameworks">${Object.keys(FRAMEWORKS).map(f => { const list = items.filter(i => i.framework === f), done = list.filter(i => ['Compliant', 'Not applicable'].includes(i.status)).length; return html`<a href="#/compliance/${encodeURIComponent(f)}" aria-current="${f === fw}"><b>${f}</b><div class="progress"><i style="width:${list.length ? done / list.length * 100 : 0}%"></i></div><small>${done} of ${list.length} complete</small></a>`; })}</nav>
      <div style="display:grid;gap:16px">
        <section class="panel"><div class="panel-head"><h2>${fw}</h2>${fw === 'POPIA' ? html`<span class="sub">POPIA sign-off is also required on each certificate before activation</span>` : ''}</div>
          ${items.filter(i => i.framework === fw).map(i => html`<div class="citem">
            <div><b style="font-weight:600">${i.item}</b><div class="muted" style="font-size: 0.75rem">${i.updatedAt ? `Updated by ${userName(ws, i.updatedBy)}, ${dateTime(i.updatedAt)}` : 'Not yet reviewed'}</div></div>
            ${editable ? html`<select data-item="${i.id}" aria-label="Status: ${i.item}">${COMPLIANCE_STATUSES.map(s => html`<option ${s === i.status ? 'selected' : ''}>${s}</option>`)}</select>` : html`<span class="sig ${tone(i.status)}">${i.status}</span>`}
            ${editable ? html`<textarea data-notes="${i.id}" rows="1" placeholder="Evidence or note (saved when you leave the field)" aria-label="Notes: ${i.item}">${i.notes}</textarea>` : i.notes ? html`<p class="muted" style="grid-column:1/-1;font-size: 0.7812rem">${i.notes}</p>` : ''}
          </div>`)}
        </section>
        <section class="panel"><div class="panel-head"><h2>Change history</h2><span class="sub">${fw}</span></div>
          <div class="panel-body">${history.length ? html`<ul class="dot-list">${history.map(e => html`<li><span class="muted mono" style="font-size: 0.75rem;min-width:110px">${dateTime(e.at)}</span><span>${userName(ws, e.userId)} — ${e.action}</span></li>`)}</ul>` : html`<p class="muted">No changes recorded yet.</p>`}</div></section>
      </div>
    </div></div>`;
}

export function bind(main, { act }) {
  const update = (id, patch) => act((ws, me) => {
    if (!can(me, 'compliance.edit')) throw new Error('Your role cannot update compliance');
    const i = ws.compliance.find(x => x.id === id && x.orgId === me.orgId);
    const before = i.status; Object.assign(i, patch, { version: i.version + 1, updatedBy: me.id, updatedAt: new Date().toISOString() });
    log(ws, me, patch.status ? `"${i.item}": ${before} → ${patch.status}` : `"${i.item}": note updated`, 'compliance', i.id, { framework: i.framework });
  }, 'Saved');
  main.querySelectorAll('[data-item]').forEach(s => s.onchange = () => update(s.dataset.item, { status: s.value }));
  main.querySelectorAll('[data-notes]').forEach(t => { const start = t.value; t.onchange = () => { if (t.value !== start) update(t.dataset.notes, { notes: t.value.trim() }); }; });
}
