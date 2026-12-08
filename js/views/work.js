import { html, icon, initials, dateTime, num, one } from '../util.js';
import { workQueue, LANES, visibleAssessments, visibleProperties, userName, ratedAssessment, can, BANDS } from '../domain.js';

export const title = () => 'My tasks';

export function view({ ws, me }) {
  const items = workQueue(ws, me);
  const as = visibleAssessments(ws, me);
  const stages = [['Draft', 'Draft'], ['Submitted', 'Submitted'], ['Under Review', 'Under review'], ['Revision Required', 'Revision'], ['Approved', 'Approved']];
  const lanes = Object.entries(LANES).map(([id, meta]) => ({ id, ...meta, items: items.filter(i => i.lane === id) })).filter(l => l.items.length);
  const props = visibleProperties(ws, me);
  const rated = props.map(p => ratedAssessment(ws, p.id)).filter(Boolean);
  const dist = BANDS.map(([g, , color]) => [g, rated.filter(a => a.result.grade === g).length, color]);
  const max = Math.max(1, ...dist.map(d => d[1]));
  const area = rated.reduce((t, a) => t + a.result.assessedArea, 0), energy = rated.reduce((t, a) => t + a.result.net, 0);
  const feed = ws.audit.filter(e => e.orgId === me.orgId).slice(-8).reverse();
  const hour = new Date().getHours();

  return html`<div class="page">
    <div class="page-head">
      <div><div class="crumbs"><a href="#/overview">Overview</a>${icon('chevron')}My tasks</div><h1>Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, ${me.name.split(' ')[0]}</h1>
      <p class="sub">${items.length ? `${items.length} item${items.length > 1 ? 's' : ''} need${items.length === 1 ? 's' : ''} you, most urgent first.` : 'Nothing is waiting on you.'}</p></div>
      <div class="actions">
        ${can(me, 'property.edit') ? html`<a class="btn" href="#/properties/import">${icon('upload')}Import CSV / Excel</a><a class="btn primary" href="#/properties/new">${icon('plus')}Register property</a>` : ''}
      </div>
    </div>

    <nav class="statusbar" aria-label="Assessments by EPC workflow status">
      <span class="statusbar-label">Assessment status</span>${stages.map(([s, label]) => html`<a href="#/assessments?status=${encodeURIComponent(s)}"><b>${as.filter(a => a.status === s).length}</b><small>${label}</small></a>`)}
    </nav>

    <div class="work">
      <section aria-label="Your queue">
        ${lanes.length ? lanes.map(l => html`
          <div class="lane ${l.tone}">
            <div class="lane-head"><h2>${l.label}</h2><span class="count">${l.items.length}</span></div>
            <div class="tasks">${l.items.map(t => html`
              <div class="task">
                <div><b>${t.title}</b>${t.ref ? html` <span class="mono muted">${t.ref}</span>` : ''}<div class="t-detail">${t.detail}</div></div>
                <span class="when">${t.at ? dateTime(t.at.length === 10 ? t.at + 'T00:00:00' : t.at) : ''}</span>
                <a class="btn ${t.priority <= 1 || t.ready ? 'primary' : ''} sm" href="${t.href}">${t.action}${icon('arrow')}</a>
              </div>`)}</div>
          </div>`) : html`<div class="panel empty">${icon('check')}<b>You're clear</b><span>New submissions, revisions and certificate tasks will appear here.</span></div>`}
      </section>

      <aside style="display:grid;gap:16px">
        <section class="panel">
          <div class="panel-head"><h2>Portfolio rating</h2><span class="sub">${rated.length} of ${props.filter(p => p.nfa).length} buildings rated</span><div class="actions"><a class="btn ghost sm" href="#/properties">Open</a></div></div>
          <div class="panel-body" style="display:grid;gap:12px">
            <div style="display:grid;gap:5px">${dist.map(([g, n, color]) => html`<div style="display:grid;grid-template-columns:24px 1fr 28px;gap:8px;align-items:center"><span class="grade ${g}">${g}</span><div class="progress"><i style="width:${n / max * 100}%;background:${color}"></i></div><span class="mono num">${n}</span></div>`)}</div>
            <dl class="kv"><dt>Portfolio intensity</dt><dd>${area ? one(energy / area) : '—'} kWh/m²·a</dd><dt>Assessed area</dt><dd>${num(area)} m²</dd></dl>
            <p class="muted" style="font-size: 0.75rem">Predicted ratings from approved assessments of metered data. Not Energy Performance Certificates.</p>
          </div>
        </section>
        <section class="panel">
          <div class="panel-head"><h2>Recent activity</h2>${can(me, 'audit.read') ? html`<div class="actions"><a class="btn ghost sm" href="#/admin/audit">Audit log</a></div>` : ''}</div>
          <ul class="panel-body feed">${feed.map(e => html`<li><span class="avatar">${initials(userName(ws, e.userId))}</span><div>${e.action}<small>${userName(ws, e.userId)} · ${dateTime(e.at)}</small></div></li>`)}</ul>
        </section>
      </aside>
    </div>
  </div>`;
}
