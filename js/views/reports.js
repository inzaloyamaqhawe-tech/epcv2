import { html, icon, date, dateTime, num, one, rand, monthLabel, download, csv, today } from '../util.js';
import { visibleProperties, visibleAssessments, assessmentById, ratedAssessment, latestAssessment, certStatus, documentsFor, userName, savings, BANDS, STATUSES } from '../domain.js';
import { FRAMEWORKS } from '../seed.js';
import { grade, sig } from './properties.js';

// Reports module: a catalogue (#/reports) and printable documents (#/report/<kind>/<id>).
// Documents are plain HTML styled for A4; "Save as PDF" comes from the browser's print dialog.
export const title = ({ name, params }) => name === 'report' ? ({ portfolio: 'Portfolio summary', assessment: 'Assessment report', certificate: 'Certificate review pack', compliance: 'Compliance status' }[params[0]] || 'Report') : 'Reports';

const PREDICTED = 'Predicted by Bolide Energy Pro from the recorded data. This is not an Energy Performance Certificate. Official certificates are issued by an accredited EPC professional and registered with SANEDI.';
const certTone = s => ({ Active: 'ok', 'Draft (Pending SANEDI)': 'warn', Expired: 'idle', Revoked: 'bad' }[s] || 'idle');
const scale = g => html`<div class="scale" aria-label="A to G scale">${BANDS.map(([b, , c]) => html`<span class="${b === g ? 'on' : ''}" style="background:${c}">${b}</span>`)}</div>`;

export function view(ctx) {
  if (ctx.name !== 'report') return catalogue(ctx);
  const [kind, id] = ctx.params;
  const body = { portfolio, assessment: assessmentDoc, certificate: certificateDoc, compliance: complianceDoc }[kind]?.(ctx, id);
  return html`<div class="doc-bar"><a class="btn ghost sm" href="#/reports">${icon('back')}Reports</a><span style="flex:1"></span><button class="btn primary sm" data-print>${icon('printer')}Print or save as PDF</button></div>
    <div style="padding:20px 16px 48px">${body || html`<div class="panel empty">${icon('file')}<b>Report not available</b><span>The record does not exist or is outside your access.</span></div>`}</div>`;
}

function catalogue({ ws, me }) {
  const as = visibleAssessments(ws, me).filter(a => a.result);
  const visible = new Set(visibleProperties(ws, me).map(p => p.id));
  const certs = ws.certificates.filter(c => c.orgId === me.orgId && visible.has(c.propertyId));
  return html`<div class="page">
    <div class="page-head"><div><h1>Reports</h1><p class="sub">Printable documents generated from the current records. Each shows who produced it and when.</p></div></div>
    <div class="report-list">
      <article class="panel report-card"><h3>Portfolio summary</h3><p>Ratings, intensity, assessment status and certificate validity across ${me.org.name}.</p><div class="actions"><a class="btn primary sm" href="#/report/portfolio">${icon('printer')}Open</a><button class="btn sm" data-csv>${icon('download')}CSV</button></div></article>
      <article class="panel report-card"><h3>Compliance status</h3><p>POPIA, ISO 50001, SANS 10400-XA and NBR checklists with last update.</p><div class="actions"><a class="btn primary sm" href="#/report/compliance">${icon('printer')}Open</a></div></article>
    </div>
    <section class="panel" style="margin-top:16px"><div class="panel-head"><h2>Property assessment reports</h2><span class="sub">${as.length} rated</span></div>
      <div class="table-wrap">${as.length ? html`<table class="table"><thead><tr><th>Property</th><th>Status</th><th>Rating</th><th class="num">EUI</th><th></th></tr></thead><tbody>${as.map(a => html`<tr><td><b>${a.data.name}</b></td><td>${a.status}</td><td>${grade(a.result.grade)}</td><td class="num">${one(a.result.eui)}</td><td style="text-align:right"><a class="btn ghost sm" href="#/report/assessment/${a.id}">${icon('printer')}Report</a></td></tr>`)}</tbody></table>` : html`<div class="empty">${icon('clipboard')}<b>No rated assessments</b></div>`}</div></section>
    <section class="panel" style="margin-top:16px"><div class="panel-head"><h2>Certificate review packs</h2><span class="sub">Internal pack with XA breakdown, for the issuing professional</span></div>
      <div class="table-wrap">${certs.length ? html`<table class="table"><thead><tr><th>Internal no.</th><th>Property</th><th>Status</th><th></th></tr></thead><tbody>${certs.map(c => html`<tr><td class="mono">${c.internalNo}</td><td>${ws.properties.find(p => p.id === c.propertyId)?.name}</td><td>${sig(certStatus(c), certTone(certStatus(c)))}</td><td style="text-align:right"><a class="btn ghost sm" href="#/report/certificate/${c.id}">${icon('printer')}Pack</a></td></tr>`)}</tbody></table>` : html`<div class="empty">${icon('award')}<b>No certificates yet</b></div>`}</div></section>
  </div>`;
}

const head = (me, ws, titleText, sub) => html`<div class="doc-head"><div><h1>${titleText}</h1><p style="margin-top:4px">${sub}</p><p style="margin-top:6px;color:#5c4f56">${me.org.name} · Produced by ${me.name} (${me.role}) · ${dateTime(new Date().toISOString())}</p></div><img src="brand/bolide-logo.png" alt="Bolide"></div>`;

function portfolio({ ws, me }) {
  const props = visibleProperties(ws, me).filter(p => p.nfa);
  const rows = props.map(p => { const r = ratedAssessment(ws, p.id), l = latestAssessment(ws, p.id), c = r && ws.certificates.find(x => x.assessmentId === r.id); return { p, r, l, c, st: c && certStatus(c) }; });
  const rated = rows.filter(x => x.r);
  const area = rated.reduce((t, x) => t + x.r.result.assessedArea, 0), energy = rated.reduce((t, x) => t + x.r.result.net, 0);
  const as = visibleAssessments(ws, me);
  return html`<article class="doc">${head(me, ws, 'Portfolio energy summary', `${props.length} buildings · ${rated.length} with an approved predicted rating`)}
    <h2>Headline figures</h2>
    <table><tbody><tr><th>Buildings</th><td>${props.length}</td><th>Approved ratings</th><td>${rated.length}</td></tr>
      <tr><th>Rated floor area</th><td>${num(area)} m²</td><th>Net annual energy (rated)</th><td>${num(energy)} kWh</td></tr>
      <tr><th>Area-weighted intensity</th><td>${area ? one(energy / area) : '—'} kWh/m²·a</td><th>Active certificates</th><td>${rows.filter(x => x.st === 'Active').length}</td></tr></tbody></table>
    <h2>Rating distribution</h2>
    <table><thead><tr>${BANDS.map(([b]) => html`<th style="text-align:center">${b}</th>`)}</tr></thead><tbody><tr>${BANDS.map(([b]) => html`<td style="text-align:center">${rated.filter(x => x.r.result.grade === b).length}</td>`)}</tr></tbody></table>
    <h2>Assessment status</h2>
    <table><thead><tr>${STATUSES.map(s => html`<th>${s}</th>`)}</tr></thead><tbody><tr>${STATUSES.map(s => html`<td>${as.filter(a => a.status === s).length}</td>`)}</tr></tbody></table>
    <h2>Buildings</h2>
    <table><thead><tr><th>Ref</th><th>Building</th><th>Province</th><th>NFA m²</th><th>Rating</th><th>EUI</th><th>Latest assessment</th><th>Certificate</th><th>Expires</th></tr></thead><tbody>
      ${rows.map(({ p, r, l, c, st }) => html`<tr><td>${p.ref}</td><td>${p.name}</td><td>${p.province}</td><td>${num(p.nfa)}</td><td>${r ? r.result.grade : '—'}</td><td>${r ? one(r.result.eui) : '—'}</td><td>${l?.status || 'None'}</td><td>${c ? `${c.internalNo} · ${st}` : '—'}</td><td>${date(c?.expires)}</td></tr>`)}
    </tbody></table>
    <p class="disclaimer">${PREDICTED} Intensity is net energy (grid, solar generation and fuels, less exports and excluded use) per vacancy-adjusted net floor area.</p>
  </article>`;
}

function assessmentDoc({ ws, me }, id) {
  const a = assessmentById(ws, me, id); if (!a) return null;
  const d = a.data, r = a.result, docs = documentsFor(ws, a.id), inits = ws.initiatives.filter(i => i.assessmentId === a.id);
  return html`<article class="doc">${head(me, ws, d.name, `Assessment report · ${a.status} · ${d.sourceReference || a.propertyId}`)}
    <div style="display:grid;grid-template-columns:1fr 260px;gap:24px;margin-top:16px;align-items:start">
      <div><h2 style="margin-top:0">Building</h2><dl class="kv"><dt>Address</dt><dd>${d.address}</dd><dt>Municipality</dt><dd>${d.municipality}, ${d.province}</dd><dt>Erf</dt><dd>${d.erf}</dd><dt>Occupancy</dt><dd>${d.occupancy} · ${d.subtype} · ${d.ownership}</dd><dt>Climate zone</dt><dd>${d.zone}</dd><dt>Net floor area</dt><dd>${num(d.nfa)} m² (vacancy-adjusted ${r ? num(r.assessedArea) : '—'} m²)</dd><dt>Applicability</dt><dd>${r?.applicability.mandatory ? `Mandatory (NFA over ${num(r.applicability.threshold)} m²)` : 'Not mandatory on the recorded data'}</dd></dl></div>
      <div style="border:1px solid #ddd;padding:14px"><p style="font-weight:650;margin-bottom:8px">Predicted rating</p>${r?.grade ? html`<div style="display:flex;gap:12px;align-items:center;margin-bottom:10px"><span class="grade lg ${r.grade}">${r.grade}</span><span style="font-size: 1.25rem;font-weight:650">${one(r.eui)}</span><span>kWh/m²·a</span></div>${scale(r.grade)}<p style="margin-top:8px;color:#5c4f56">Reference ${num(d.benchmark)} kWh/m²·a · ${one(r.eui / d.benchmark * 100)}% of reference</p>` : html`<p>Not rated — incomplete data.</p>`}</div>
    </div>
    <h2>Energy ledger (kWh)</h2>
    <table><thead><tr><th>Month</th><th>Grid</th><th>Solar</th><th>Exported</th><th>Diesel</th><th>LPG</th><th>Other</th><th>Excluded</th></tr></thead><tbody>
      ${d.months.map(m => html`<tr><td>${monthLabel(m.month)}</td>${['grid', 'solar', 'export', 'diesel', 'lpg', 'other', 'excluded'].map(k => html`<td>${num(m[k])}</td>`)}</tr>`)}
      ${r ? html`<tr><th>Total</th><th>${num(r.grid)}</th><th>${num(r.solar)}</th><th>${num(r.exported)}</th><th>${num(r.diesel)}</th><th>${num(r.lpg)}</th><th>${num(r.other)}</th><th>${num(r.excluded)}</th></tr>` : ''}
    </tbody></table>
    ${r ? html`<p style="margin-top:6px">Net energy ${num(r.net)} kWh ÷ ${num(r.assessedArea)} m² = <b>${one(r.eui)} kWh/m²·a</b>. Excluded use ${one(r.excludedPercent)}% of gross. Fuel factor source: ${d.factorSource}.</p>` : ''}
    <h2>Building systems (SANS 10400-XA)</h2>
    <table><thead><tr><th>Section</th><th>System</th><th>Status</th><th>Observation</th></tr></thead><tbody>${d.systems.map(s => html`<tr><td>${s.code}</td><td>${s.title}</td><td>${s.status}</td><td>${s.notes || '—'}</td></tr>`)}</tbody></table>
    <h2>Recommendations</h2>
    ${inits.length ? html`<table><thead><tr><th>Initiative</th><th>Impact</th><th>Status</th><th>kWh/yr</th><th>Saving/yr</th><th>Investment</th><th>Payback</th><th>CO₂ t/yr</th></tr></thead><tbody>${inits.map(i => { const s = savings(i); return html`<tr><td>${i.title}</td><td>${i.impact}</td><td>${i.status}</td><td>${num(i.kwh)}</td><td>${rand(s.zar)}</td><td>${rand(i.cost)}</td><td>${s.payback == null ? '—' : `${one(s.payback)} yrs`}</td><td>${one(s.tonnes)}</td></tr>`; })}</tbody></table>` : html`<p>No initiatives recorded.</p>`}
    <h2>Evidence and record</h2>
    <dl class="kv"><dt>Evidence</dt><dd>${docs.length ? docs.map(x => `${x.kind} (${x.filename})`).join('; ') : 'None attached'}</dd><dt>Professional</dt><dd>${d.professional} · ${d.professionalNumber}</dd><dt>Site audit</dt><dd>${d.auditBody} · ${d.auditReference} · ${date(d.auditDate)}</dd><dt>Benchmark source</dt><dd>${d.benchmarkSource}</dd><dt>Prepared by</dt><dd>${userName(ws, a.createdBy)}</dd><dt>Reviewed by</dt><dd>${a.reviewedBy ? userName(ws, a.reviewedBy) : '—'}</dd></dl>
    ${a.notes.length ? html`<h2>Reviewer notes</h2><table><thead><tr><th>Field</th><th>Note</th><th>By</th><th>Resolved</th></tr></thead><tbody>${a.notes.map(n => html`<tr><td>${n.field}</td><td>${n.comment}</td><td>${userName(ws, n.by)}</td><td>${n.resolvedAt ? date(n.resolvedAt) : 'Open'}</td></tr>`)}</tbody></table>` : ''}
    <p class="disclaimer">${PREDICTED}</p>
  </article>`;
}

function certificateDoc({ ws, me }, id) {
  const visible = new Set(visibleProperties(ws, me).map(p => p.id));
  const c = ws.certificates.find(x => x.id === id && x.orgId === me.orgId && visible.has(x.propertyId)); if (!c) return null;
  const a = ws.assessments.find(x => x.id === c.assessmentId), d = c.snapshot, r = a?.result, st = certStatus(c);
  const inits = ws.initiatives.filter(i => i.assessmentId === c.assessmentId && i.status !== 'Rejected');
  const verifyUrl = `${location.origin}${location.pathname}#/verify/${c.publicToken}`;
  return html`<article class="doc">${head(me, ws, 'Certificate review pack', `${d.name} · ${st}`)}
    <div style="display:grid;grid-template-columns:1fr auto;gap:24px;margin-top:16px;align-items:start">
      <dl class="kv"><dt>Internal tracking</dt><dd class="mono">${c.internalNo}</dd><dt>SANEDI number</dt><dd class="mono">${c.sanediNo || 'Pending registration'}</dd><dt>Issued</dt><dd>${date(c.issued)}</dd><dt>Valid until</dt><dd>${date(c.expires)}${c.issued ? ' (at most five years from issue)' : ''}</dd><dt>Building</dt><dd>${d.address}, ${d.municipality}</dd><dt>Occupancy / zone</dt><dd>${d.occupancy} · zone ${d.zone}</dd><dt>Net floor area</dt><dd>${num(d.nfa)} m²</dd><dt>POPIA sign-off</dt><dd>${c.popiaSignoffAt ? `${userName(ws, c.popiaSignoffBy)}, ${date(c.popiaSignoffAt)}` : 'Outstanding'}</dd>${c.revokedReason ? html`<dt>Revoked</dt><dd>${c.revokedReason}</dd>` : ''}</dl>
      <figure style="text-align:center"><div class="qr" data-qr="${verifyUrl}" style="width:120px;height:120px;margin:0 auto"></div><figcaption style="font-size: 0.6562rem;color:#5c4f56;margin-top:4px;max-width:140px">Scan to check this record's status</figcaption></figure>
    </div>
    <h2>Predicted rating</h2>
    ${r?.grade ? html`<div style="display:grid;grid-template-columns:auto 1fr;gap:18px;align-items:center"><span class="grade lg ${r.grade}">${r.grade}</span><div>${scale(r.grade)}<p style="margin-top:6px">${one(r.eui)} kWh/m²·a against a reference of ${num(d.benchmark)} kWh/m²·a (${one(r.eui / d.benchmark * 100)}%). Net annual energy ${num(r.net)} kWh.</p></div></div>` : html`<p>No rating available.</p>`}
    <h2>Building systems breakdown (XA1–XA9)</h2>
    <table><thead><tr><th>Section</th><th>System</th><th>Status</th><th>Observation</th></tr></thead><tbody>${d.systems.map(s => html`<tr><td>${s.code}</td><td>${s.title}</td><td>${s.status}</td><td>${s.notes || '—'}</td></tr>`)}</tbody></table>
    <h2>Recommendations</h2>
    ${inits.length ? html`<table><thead><tr><th>Initiative</th><th>Impact</th><th>Saving/yr</th><th>Payback</th></tr></thead><tbody>${inits.map(i => { const s = savings(i); return html`<tr><td>${i.title}</td><td>${i.impact}</td><td>${rand(s.zar)}</td><td>${s.payback == null ? '—' : `${one(s.payback)} yrs`}</td></tr>`; })}</tbody></table>` : html`<p>No recommendations recorded.</p>`}
    <p class="disclaimer">Internal review pack. ${PREDICTED} The data shown is the snapshot taken at approval.</p>
  </article>`;
}

function complianceDoc({ ws, me }) {
  const items = ws.compliance.filter(c => c.orgId === me.orgId);
  return html`<article class="doc">${head(me, ws, 'Compliance status', 'POPIA · ISO 50001 · SANS 10400-XA · National Building Regulations')}
    ${Object.keys(FRAMEWORKS).map(f => { const list = items.filter(i => i.framework === f), done = list.filter(i => ['Compliant', 'Not applicable'].includes(i.status)).length; return html`<h2>${f} — ${done} of ${list.length} complete</h2>
      <table><thead><tr><th>Item</th><th>Status</th><th>Notes</th><th>Last update</th></tr></thead><tbody>${list.map(i => html`<tr><td>${i.item}</td><td>${i.status}</td><td>${i.notes || '—'}</td><td>${i.updatedAt ? `${userName(ws, i.updatedBy)}, ${date(i.updatedAt)}` : '—'}</td></tr>`)}</tbody></table>`; })}
    <p class="disclaimer">Self-assessed checklist status recorded in Bolide Energy Pro. It is not a legal opinion or certification.</p>
  </article>`;
}

export function bind(main, { ws, me }) {
  main.querySelector('[data-print]')?.addEventListener('click', () => print());
  main.querySelector('[data-csv]')?.addEventListener('click', () => {
    const rows = visibleProperties(ws, me).filter(p => p.nfa).map(p => { const r = ratedAssessment(ws, p.id), c = r && ws.certificates.find(x => x.assessmentId === r.id); return [p.ref, p.name, p.province, p.municipality, p.nfa, r?.result.grade || '', r ? Math.round(r.result.eui * 10) / 10 : '', latestAssessment(ws, p.id)?.status || '', c?.internalNo || '', c?.sanediNo || '', c ? certStatus(c) : '', c?.expires || '']; });
    download(`portfolio-${today()}.csv`, csv([['Ref', 'Building', 'Province', 'Municipality', 'NFA m2', 'Rating', 'EUI kWh/m2a', 'Latest assessment', 'Internal no', 'SANEDI no', 'Certificate status', 'Expires'], ...rows]), 'text/csv');
  });
  const qr = main.querySelector('[data-qr]');
  if (qr) import('../../vendor/qrcode.min.js').then(m => m.toString(qr.dataset.qr, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })).then(svg => { qr.innerHTML = svg; }).catch(() => { qr.textContent = 'QR unavailable'; });
}
