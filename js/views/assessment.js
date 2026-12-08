import { html, raw, icon, num, one, date, dateTime, monthLabel, mount, toast, download, initials, ask } from '../util.js';
import * as store from '../store.js';
import { visibleAssessments, assessmentById, propertyById, can, editable, saveAssessment, transitionsFor, transition, addNote, resolveNote, renew, addDocument, removeDocument, documentsFor, gateChecks, safeCalc, userName, certificateFor, certStatus, suggestedBenchmark, REFERENCE_SOURCE, OCCUPANCIES, ZONES, PROVINCES, BANDS, EVIDENCE_KINDS, STATUSES, contributed } from '../domain.js';
import { openImportDialog } from '../importer.js';
import { sig, grade } from './properties.js';

const tone = s => ({ Approved: 'ok', 'Under Review': 'warn', Submitted: 'info', 'Revision Required': 'bad', Draft: 'idle' }[s] || 'idle');
const STEPS = [
  ['details', 'Property & building', 'Site, areas, reference'],
  ['systems', 'Building systems', 'XA1 – XA9 observations'],
  ['energy', 'Energy ledger', '12 completed months'],
  ['evidence', 'Evidence', 'Bills, plans, site audit'],
  ['submit', 'Review & submit', 'Professional record'],
];
const LEDGER = [['grid', 'Grid kWh'], ['solar', 'Solar gen. kWh'], ['export', 'Exported kWh'], ['diesel', 'Diesel L'], ['lpg', 'LPG kg'], ['other', 'Other kWh'], ['excluded', 'Excluded kWh']];
const FIELD_LABELS = { general: 'General', name: 'Property name', address: 'Address', erf: 'Erf number', nfa: 'Floor areas', benchmark: 'Reference benchmark', operationalYears: 'Years in operation', systems: 'Building systems', months: 'Energy ledger', factorSource: 'Fuel factors', documents: 'Evidence', professional: 'Professional details', auditDate: 'Site audit' };

export const title = ({ ws, me, params, name }) => name === 'assessments' ? 'Assessments' : assessmentById(ws, me, params[0])?.data.name || 'Assessment';

// ---------- List of assessments ----------
const listState = { status: '', q: '' };
function listView({ ws, me, query }) {
  if (query.status !== undefined) listState.status = query.status;
  const all = visibleAssessments(ws, me).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const q = listState.q.toLowerCase();
  const list = all.filter(a => (!listState.status || a.status === listState.status) && (!q || a.data.name.toLowerCase().includes(q)));
  return html`<div class="page">
    <div class="page-head"><div><h1>Assessments</h1><p class="sub">Every assessment moves Draft → Submitted → Under review → Approved, with revision loops in between.</p></div></div>
    <section class="panel">
      <div class="toolbar">
        <label class="search">${icon('search')}<input type="search" placeholder="Property name" value="${listState.q}" data-q aria-label="Search assessments"></label>
        <div class="seg" role="group" aria-label="Status">${['', ...STATUSES].map(s => html`<button data-status="${s}" aria-pressed="${listState.status === s}">${s || 'All'} <span class="muted mono">${s ? all.filter(a => a.status === s).length : all.length}</span></button>`)}</div>
      </div>
      <div class="table-wrap">${list.length ? html`<table class="table"><thead><tr><th>Property</th><th>Status</th><th>Predicted</th><th class="num">kWh/m²·a</th><th>Gate checks</th><th>Assessor</th><th>Updated</th></tr></thead><tbody>
        ${list.map(a => { const g = gateChecks(ws, a), ok = g.filter(x => x.ok).length; return html`<tr data-href="#/assessment/${a.id}/details" tabindex="0">
          <td><div class="title-cell"><b>${a.data.name}</b><small class="mono">${a.data.sourceReference || a.propertyId}${a.renewalOf ? ' · renewal' : ''}</small></div></td>
          <td>${sig(a.status, tone(a.status))}</td><td>${grade(a.result?.grade)}</td><td class="num">${one(a.result?.eui)}</td>
          <td><div style="display:flex;align-items:center;gap:8px;min-width:120px"><div class="progress" style="flex:1"><i style="width:${ok / g.length * 100}%"></i></div><span class="mono muted" style="font-size: 0.75rem">${ok}/${g.length}</span></div></td>
          <td>${userName(ws, a.createdBy)}</td><td>${dateTime(a.updatedAt)}</td></tr>`; })}
      </tbody></table>` : html`<div class="empty">${icon('clipboard')}<b>No assessments here</b><span>Start one from a property record.</span></div>`}</div>
    </section></div>`;
}

// ---------- Case file ----------
export function view(ctx) {
  if (ctx.name === 'assessments') return listView(ctx);
  const { ws, me, params } = ctx;
  const a = assessmentById(ws, me, params[0]);
  if (!a) return html`<div class="page"><div class="panel empty">${icon('alert')}<b>Assessment not found</b><span>It may be outside your access.</span><a class="btn" href="#/assessments">All assessments</a></div></div>`;
  const step = STEPS.some(s => s[0] === params[1]) || params[1] === 'review' ? params[1] : 'details';
  const p = propertyById(ws, me, a.propertyId);
  const canEdit = editable(a) && can(me, 'assessment.edit');
  const gates = gateChecks(ws, a);
  const openNotes = a.notes.filter(n => !n.resolvedAt);
  const moves = transitionsFor(ws, me, a);
  const cert = certificateFor(ws, a.id);
  const showReview = can(me, 'assessment.review') || a.notes.length;
  return html`<div class="page">
    <div class="page-head">
      <div><div class="crumbs"><a href="#/properties/${a.propertyId}">${p?.name || a.data.name}</a>${icon('chevron')}<a href="#/assessments">Assessments</a>${icon('chevron')}<span class="mono">${a.id}</span></div>
        <h1>${a.data.name}</h1>
        <p class="sub" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">${sig(a.status, tone(a.status))}<span>Version ${a.version}</span><span>Updated ${dateTime(a.updatedAt)}</span>${a.renewalOf ? html`<span class="tag">Renewal</span>` : ''}${canEdit ? html`<span class="muted" id="save-state">${icon('check')} Saved</span>` : html`<span class="tag">${editable(a) ? 'Read only for your role' : 'Locked after submission'}</span>`}</p></div>
      <div class="actions">
        ${cert ? html`<a class="btn" href="#/register/${cert.id}">${icon('award')}${cert.internalNo}</a>` : ''}
        ${a.status === 'Approved' ? html`<a class="btn" href="#/report/assessment/${a.id}">${icon('printer')}Report</a>${can(me, 'assessment.edit') && !ws.assessments.some(x => x.renewalOf === a.id) ? html`<button class="btn" data-renew>${icon('refresh')}Start renewal</button>` : ''}` : ''}
        ${moves.map(m => html`<button class="btn ${m.to === 'Revision Required' ? 'danger' : 'primary'}" data-move="${m.to}" ${m.blocked ? html`aria-disabled="true" title="${m.blocked}"` : ''}>${m.label}</button>`)}
      </div>
    </div>
    ${moves.some(m => m.blocked) ? html`<div class="callout warn" style="margin-bottom:14px">${icon('shield')}<span>${moves.find(m => m.blocked).blocked} Separation of duties is enforced for everyone who created, edited, imported, uploaded evidence to or submitted this assessment.</span></div>` : ''}
    ${openNotes.length ? html`<div class="callout bad" style="margin-bottom:14px">${icon('flag')}<span><b>${openNotes.length} reviewer note${openNotes.length > 1 ? 's' : ''} to address.</b> Flagged fields are marked; mark each note addressed on the Review tab before resubmitting.</span></div>` : ''}
    <div class="case">
      <nav class="steps" aria-label="Assessment steps">
        ${STEPS.map(([id, label, hint], i) => { const g = gates.filter(x => x.step === i + 1), done = g.length && g.every(x => x.ok), flag = openNotes.some(n => stepOfField(n.field) === id); return html`<a href="#/assessment/${a.id}/${id}" class="${done ? 'done' : ''} ${flag ? 'flag' : ''}" ${raw(step === id ? 'aria-current="step"' : '')}><span class="n">${i + 1}</span><span>${label}<small>${hint}</small></span></a>`; })}
        ${showReview ? html`<div class="rail-line"></div><a href="#/assessment/${a.id}/review" ${raw(step === 'review' ? 'aria-current="step"' : '')}><span class="n">${icon('flag')}</span><span>Review notes<small>${a.notes.length ? `${openNotes.length} open · ${a.notes.length} total` : 'Field-level feedback'}</small></span></a>` : ''}
      </nav>
      <section class="panel" id="form-panel">
        <form id="case-form" autocomplete="off">${stepBody(ctx, a, step, canEdit)}</form>
      </section>
      <aside class="inspector" id="inspector" aria-label="Live result">${inspector(ws, a, a.data)}</aside>
    </div>
  </div>`;
}

function stepOfField(field) {
  if (['months', 'energy', 'factorSource'].includes(field)) return 'energy';
  if (field === 'systems') return 'systems';
  if (field === 'documents') return 'evidence';
  if (['professional', 'professionalNumber', 'auditDate', 'auditBody', 'auditReference'].includes(field)) return 'submit';
  return 'details';
}
const flagged = (a, field) => a.notes.some(n => !n.resolvedAt && n.field === field);
const fieldWrap = (a, field, label, control, extra = '', span = 1) => html`<label class="field ${flagged(a, field) ? 'flagged' : ''}" style="${span > 1 ? `grid-column:span ${span}` : ''}"><span>${label}</span>${control}${extra}</label>`;

function stepBody(ctx, a, step, canEdit) {
  const d = a.data, dis = canEdit ? '' : 'disabled';
  const input = (name, type = 'text', attrs = '') => raw(`<input name="${name}" type="${type}" value="${String(d[name] ?? '').replace(/"/g, '&quot;').replace(/</g, '&lt;')}" ${attrs} ${dis}>`);
  if (step === 'details') {
    const suggested = suggestedBenchmark(d.occupancy, d.subtype, d.zone);
    return html`
    <div class="form-section"><h3>Property details</h3><p>Pre-filled from the property register. Changes here apply to this assessment.</p>
      <div class="grid" style="--cols:3">
        ${fieldWrap(a, 'name', 'Property name', input('name'), '', 2)}${fieldWrap(a, 'erf', 'Erf number', input('erf'))}
        ${fieldWrap(a, 'address', 'Physical address', input('address'), '', 3)}
        ${fieldWrap(a, 'province', 'Province', raw(`<select name="province" ${dis}>${PROVINCES.map(p => `<option ${p === d.province ? 'selected' : ''}>${p}</option>`).join('')}</select>`))}
        ${fieldWrap(a, 'municipality', 'Municipality', input('municipality'))}${fieldWrap(a, 'eskomAccount', 'Eskom account', input('eskomAccount'))}
      </div></div>
    <div class="form-section"><h3>Building and applicability</h3><p>EPC display is mandatory above 2,000 m² net floor area (1,000 m² for state-owned) after two years of operation.</p>
      <div class="grid" style="--cols:3">
        ${fieldWrap(a, 'occupancy', 'Building use', raw(`<select name="occupancy" ${dis}>${Object.entries(OCCUPANCIES).map(([k, v]) => `<option value="${k}" ${k === d.occupancy ? 'selected' : ''}>${k} — ${v}</option>`).join('')}</select>`))}
        ${fieldWrap(a, 'subtype', 'Subtype', raw(`<select name="subtype" ${dis}>${[['officepark', 'Office park'], ['multistorey', 'Multi-storey office'], ['school', 'School'], ['tertiary', 'Tertiary'], ['general', 'General']].map(([k, v]) => `<option value="${k}" ${k === d.subtype ? 'selected' : ''}>${v}</option>`).join('')}</select>`))}
        ${fieldWrap(a, 'zone', 'Energy zone', raw(`<select name="zone" ${dis}>${ZONES.map(z => `<option ${z === String(d.zone) ? 'selected' : ''}>${z}</option>`).join('')}</select>`))}
        ${fieldWrap(a, 'nfa', 'Net floor area m²', input('nfa', 'number', 'min="0" step="any" inputmode="decimal"'))}
        ${fieldWrap(a, 'nfa', 'Gross floor area m²', input('gfa', 'number', 'min="0" step="any" inputmode="decimal"'))}
        ${fieldWrap(a, 'ownership', 'Ownership', raw(`<select name="ownership" ${dis}>${['Private', 'State'].map(o => `<option ${o === d.ownership ? 'selected' : ''}>${o}</option>`).join('')}</select>`))}
        ${fieldWrap(a, 'operationalYears', 'Years in operation', input('operationalYears', 'number', 'min="0" step="1"'))}
        ${fieldWrap(a, 'vacancyAreaMonths', 'Vacant area × months', input('vacancyAreaMonths', 'number', 'min="0" step="any"'), html`<small>m² × months vacant in the period</small>`)}
        <label class="check" style="align-self:end"><input type="checkbox" name="majorRenovation" ${d.majorRenovation ? 'checked' : ''} ${dis}><span>Major renovation in the period</span></label>
        ${fieldWrap(a, 'vacancyAreaMonths', 'Vacancy and exclusion notes', raw(`<textarea name="exclusionNotes" rows="2" ${dis}>${(d.exclusionNotes || '').replace(/</g, '&lt;')}</textarea>`), '', 3)}
      </div></div>
    <div class="form-section"><h3>Reference benchmark</h3><p>The professional confirms the reference intensity against the licensed SANS 10400-XA edition. Public values are suggestions only.</p>
      <div class="grid" style="--cols:3">
        ${fieldWrap(a, 'benchmark', 'Reference kWh/m²·a', input('benchmark', 'number', 'min="0" step="any"'), suggested ? html`<small>Suggested for ${d.occupancy}/${d.subtype}, zone ${d.zone}: <b>${suggested}</b> ${canEdit ? html`<button type="button" class="btn ghost sm" data-suggest="${suggested}">Use</button>` : ''}</small>` : html`<small>No public suggestion for this use and zone</small>`)}
        ${fieldWrap(a, 'benchmark', 'Reference source', input('benchmarkSource', 'text', `placeholder="${REFERENCE_SOURCE.slice(0, 60)}…"`), '', 2)}
        <label class="check" style="grid-column:span 3"><input type="checkbox" name="methodologyConfirmed" ${d.methodologyConfirmed ? 'checked' : ''} ${dis}><span><b>Methodology confirmed</b><br><span class="muted">The reference value and methodology were checked against the applicable licensed standard by the responsible professional.</span></span></label>
      </div></div>`;
  }
  if (step === 'systems') return html`<div class="form-section" style="padding-bottom:6px"><h3>Building systems</h3><p>Record a finding and evidence note for each SANS 10400-XA section. These observations sit beside the measured rating; they do not change it.</p></div>
    ${d.systems.map((s, i) => html`<div class="xa ${flagged(a, 'systems') ? 'flagged' : ''}"><div class="code">${s.code}</div><div class="body">
      <div class="head"><b>${s.title}</b><span class="opts" role="radiogroup" aria-label="${s.title} finding">${['Verified', 'Action needed', 'Not applicable', 'Not assessed'].map(o => html`<label><input type="radio" name="sys-${i}-status" value="${o}" ${s.status === o ? 'checked' : ''} ${dis}><span>${o}</span></label>`)}</span></div>
      ${raw(`<textarea name="sys-${i}-notes" rows="2" placeholder="Observation and evidence reference" aria-label="${s.title} notes" ${dis}>${(s.notes || '').replace(/</g, '&lt;')}</textarea>`)}
    </div></div>`)}`;
  if (step === 'energy') {
    const months = d.months?.length ? d.months : blankMonths();
    const tot = k => months.reduce((t, m) => t + Number(m[k] || 0), 0);
    const max = Math.max(1, ...months.map(m => Number(m.grid) + Number(m.solar) - Number(m.export)));
    return html`<div class="form-section ${flagged(a, 'months') ? 'flagged' : ''}">
      <div style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap;margin-bottom:12px"><div style="flex:1;min-width:240px"><h3>Energy ledger</h3><p class="muted" style="font-size: 0.7812rem">Twelve consecutive completed months. Record total solar generation and exports separately; exports are subtracted once. Tip: copy a block from Excel and paste into any cell.</p></div>
        ${canEdit ? html`<button type="button" class="btn sm" data-import-energy>${icon('upload')}Import CSV / Excel</button>` : ''}</div>
      <div class="bars" aria-hidden="true">${months.map(m => html`<i style="height:${(Number(m.grid) + Number(m.solar) - Number(m.export)) / max * 100}%" title="${monthLabel(m.month)}"></i>`)}</div>
      <div class="ledger" style="margin-top:8px"><table>
        <thead><tr><th>Month</th>${LEDGER.map(([, l]) => html`<th>${l}</th>`)}</tr></thead>
        <tbody>${months.map((m, r) => html`<tr><td>${raw(`<input name="m-${r}-month" value="${m.month}" style="text-align:left;width:86px" aria-label="Month ${r + 1}" ${dis}>`)}</td>${LEDGER.map(([k], c) => html`<td>${raw(`<input name="m-${r}-${k}" value="${m[k] ?? 0}" inputmode="decimal" data-cell="${r},${c}" aria-label="${monthLabel(m.month)} ${k}" ${dis}>`)}</td>`)}</tr>`)}</tbody>
        <tfoot><tr><td style="text-align:left">Annual</td>${LEDGER.map(([k]) => html`<td>${num(tot(k))}</td>`)}</tr></tfoot>
      </table></div></div>
      <div class="form-section"><h3>Fuel conversion</h3><p>Fuel is counted on a thermal-equivalence basis using verified gross calorific values. Do not count fuel and the electricity generated from it.</p>
        <div class="grid" style="--cols:3">
          ${fieldWrap(a, 'factorSource', 'Diesel kWh per litre', input('dieselFactor', 'number', 'min="0" step="any"'))}
          ${fieldWrap(a, 'factorSource', 'LPG kWh per kg', input('lpgFactor', 'number', 'min="0" step="any"'))}
          ${fieldWrap(a, 'factorSource', 'Factor source', input('factorSource'))}
        </div></div>`;
  }
  if (step === 'evidence') {
    const docs = documentsFor(ctx.ws, a.id);
    return html`<div class="form-section ${flagged(a, 'documents') ? 'flagged' : ''}"><h3>Supporting evidence</h3><p>Utility bills, building plans and the site audit are required before submission. Files stay in this browser.</p>
      <div class="reqs">${['Utility bills', 'Building plans', 'Site audit'].map(k => { const n = docs.filter(x => x.kind === k).length; return html`<div><span class="sig ${n ? 'ok' : 'warn'}">${k}</span><span class="muted">${n ? `${n} file${n > 1 ? 's' : ''}` : 'Required'}</span></div>`; })}</div>
      ${canEdit ? html`<div class="grid" style="--cols:3;align-items:end;margin-bottom:14px"><label class="field"><span>Evidence type</span><select id="doc-kind">${EVIDENCE_KINDS.map(k => html`<option>${k}</option>`)}</select></label>
        <label class="drop" id="doc-drop" style="grid-column:span 2;padding:12px">${icon('upload')}<span><b>Choose or drop files</b> · PDF, image, CSV or XLSX, up to 10 MB each</span><input type="file" id="doc-file" multiple accept=".pdf,.png,.jpg,.jpeg,.csv,.xlsx" class="sr-only"></label></div>` : ''}
      <ul class="docs">${docs.length ? docs.map(x => html`<li><span class="ficon">${icon('file')}</span><div><b>${x.filename}</b><small>${x.kind} · ${num(x.size / 1024, 1)} KB · ${userName(ctx.ws, x.uploadedBy)} · ${dateTime(x.at)}${x.sample ? ' · sample placeholder' : ''}</small></div>
        <div style="display:flex;gap:4px"><button type="button" class="btn ghost sm" data-doc="${x.id}" aria-label="Download ${x.filename}">${icon('download')}</button>${canEdit ? html`<button type="button" class="btn ghost sm" data-del-doc="${x.id}" aria-label="Remove ${x.filename}">${icon('trash')}</button>` : ''}</div></li>`) : html`<li class="muted">No files yet.</li>`}</ul></div>`;
  }
  if (step === 'submit') {
    const errors = gateChecks(ctx.ws, a).flatMap(g => g.errors);
    const r = safeCalc(d).result;
    return html`<div class="form-section"><h3>Professional and site audit</h3><p>Recorded on the review pack. The EPC itself is issued by the authorised professional and registered with SANEDI outside this platform.</p>
      <div class="grid" style="--cols:2">
        ${fieldWrap(a, 'professional', 'EPC professional', input('professional'))}${fieldWrap(a, 'professional', 'Professional registration no.', input('professionalNumber'))}
        ${fieldWrap(a, 'auditDate', 'Audit body', input('auditBody'))}${fieldWrap(a, 'auditDate', 'Audit reference', input('auditReference'))}
        ${fieldWrap(a, 'auditDate', 'Site audit date', input('auditDate', 'date', `max="${new Date().toISOString().slice(0, 10)}"`))}
      </div></div>
      <div class="form-section"><h3>Summary</h3>
        <dl class="kv"><dt>Property</dt><dd>${d.name}, ${d.municipality || '—'}, ${d.province}</dd><dt>Use and zone</dt><dd>${d.occupancy} · zone ${d.zone} · ${d.ownership}</dd><dt>Areas</dt><dd>${num(d.nfa)} m² net · ${num(d.gfa)} m² gross</dd>
          <dt>Included energy</dt><dd>${r ? `${num(r.net)} kWh` : '—'}</dd><dt>Energy intensity</dt><dd>${r ? `${one(r.eui)} kWh/m²·a` : '—'}</dd><dt>Predicted rating</dt><dd>${r?.grade ? grade(r.grade) : 'Not yet available'}</dd>
          <dt>Evidence</dt><dd>${documentsFor(ctx.ws, a.id).length} files</dd></dl></div>
      <div class="form-section"><h3>Validation</h3>${errors.length ? html`<ul class="dot-list">${errors.map(e => html`<li><span class="sig warn"></span><span>${e.message}</span></li>`)}</ul>` : html`<div class="callout ok">${icon('check')}<span>All gate checks pass. ${editable(a) ? 'Submit for independent review from the top of the page.' : ''}</span></div>`}</div>`;
  }
  // Review notes
  const reviewer = can(ctx.me, 'assessment.review') && a.status === 'Under Review' && !contributed(a, ctx.me.id);
  return html`<div class="form-section"><h3>Review notes</h3><p>Reviewers attach notes to specific fields. Assessors mark each one addressed before resubmitting.</p>
    ${reviewer ? html`<div class="grid" style="--cols:3;margin-bottom:16px" data-note-form><label class="field"><span>Field</span><select id="note-field">${Object.entries(FIELD_LABELS).map(([k, v]) => html`<option value="${k}">${v}</option>`)}</select></label><label class="field" style="grid-column:span 2"><span>Note</span><textarea id="note-text" rows="2" placeholder="What needs to change and why"></textarea></label><div style="grid-column:1/-1;display:flex;justify-content:flex-end"><button type="button" class="btn primary sm" data-add-note>Add note</button></div></div>` : ''}
    <div style="display:grid;gap:8px">${a.notes.length ? [...a.notes].reverse().map(n => html`<div class="note ${n.resolvedAt ? 'resolved' : ''}"><div class="meta"><span class="tag">${FIELD_LABELS[n.field] || n.field}</span>${userName(ctx.ws, n.by)} · ${dateTime(n.at)}${n.resolvedAt ? html` · addressed by ${userName(ctx.ws, n.resolvedBy)}` : ''}${!n.resolvedAt && canEdit ? html`<button type="button" class="btn sm" style="margin-left:auto" data-resolve="${n.id}">Mark addressed</button>` : ''}</div><div>${n.comment}</div></div>`) : html`<p class="muted">No notes.</p>`}</div></div>
    <div class="form-section"><h3>Who worked on this</h3><ul class="dot-list">${[...new Map(a.contributors.map(c => [c.userId, a.contributors.filter(x => x.userId === c.userId).map(x => x.kind)])).entries()].map(([u, kinds]) => html`<li><span class="avatar" style="width:24px;height:24px;font-size: 0.625rem">${initials(userName(ctx.ws, u))}</span><span>${userName(ctx.ws, u)} <span class="muted">— ${kinds.join(', ')}</span></span></li>`)}${a.reviewedBy ? html`<li><span class="avatar" style="width:24px;height:24px;font-size: 0.625rem">${initials(userName(ctx.ws, a.reviewedBy))}</span><span>${userName(ctx.ws, a.reviewedBy)} <span class="muted">— reviewer</span></span></li>` : ''}</ul></div>`;
}

function inspector(ws, a, data) {
  const { result: r, error } = safeCalc(data);
  const gates = gateChecks(ws, { ...a, data });
  const g = r?.grade;
  const ratio = r && Number(data.benchmark) > 0 ? r.eui / Number(data.benchmark) : null;
  return html`<section class="panel">
      <div class="panel-head"><h2>Predicted rating</h2><span class="sub">live</span></div>
      <div class="readout">
        <div class="big">${g ? html`<span class="grade lg ${g}">${g}</span>` : html`<span class="grade lg none">–</span>`}<div class="eui"><b>${r ? one(r.eui) : '—'}</b><small>kWh/m²·a${ratio ? ` · ${num(ratio * 100)}% of reference` : ''}</small></div></div>
        <div class="scale" aria-label="A to G scale">${BANDS.map(([b, , c]) => html`<span class="${b === g ? 'on' : ''}" style="background:${c}">${b}</span>`)}</div>
        ${error ? html`<div class="callout bad">${icon('alert')}<span>${error}</span></div>` : ''}
        ${r?.provisional ? html`<div class="callout warn">${icon('alert')}<span>Provisional: confirm the reference benchmark and methodology.</span></div>` : ''}
        <div class="facts">
          <div><span>Included energy</span><b>${r ? `${num(r.net)} kWh` : '—'}</b></div><div><span>Assessed area</span><b>${r ? `${num(r.assessedArea)} m²` : '—'}</b></div>
          <div><span>Solar generated</span><b>${r ? `${num(r.solar)} kWh` : '—'}</b></div><div><span>Excluded</span><b>${r ? `${one(r.excludedPercent)}%` : '—'}</b></div>
          <div><span>Display required</span><b>${r ? (r.applicability.mandatory ? 'Yes' : 'Not mandatory') : '—'}</b></div><div><span>Threshold</span><b>${r ? `> ${num(r.applicability.threshold)} m² NFA` : '—'}</b></div>
        </div>
        ${r && r.excludedPercent > 10 ? html`<div class="callout warn">${icon('alert')}<span>Excluded energy is over 10% of the total. Review the exclusion basis.</span></div>` : ''}
        <p class="muted" style="font-size: 0.7188rem">Predicted by Bolide from metered data. Not an Energy Performance Certificate.</p>
      </div>
    </section>
    <section class="panel"><div class="panel-head"><h2>Gate checks</h2><span class="sub">${gates.filter(x => x.ok).length} of ${gates.length}</span></div>
      <ul class="gates">${gates.map(x => html`<li class="${x.ok ? 'ok' : 'no'}">${icon(x.ok ? 'check' : 'clock')}<div><a href="#/assessment/${a.id}/${STEPS[x.step - 1][0]}">${x.label}</a>${x.ok ? '' : html`<small>${x.errors[0]?.message}${x.errors.length > 1 ? ` (+${x.errors.length - 1} more)` : ''}</small>`}</div></li>`)}</ul></section>`;
}

function blankMonths() {
  return Array.from({ length: 12 }, (_, i) => { const x = new Date(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() - 12 + i); return { month: x.toISOString().slice(0, 7), grid: 0, solar: 0, export: 0, diesel: 0, lpg: 0, other: 0, excluded: 0 }; });
}
// Read the visible step's controls onto a copy of the assessment data.
function collect(form, data) {
  const next = structuredClone(data);
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    let m;
    if ((m = el.name.match(/^sys-(\d+)-(status|notes)$/))) { if (el.type === 'radio' && !el.checked) continue; next.systems[m[1]][m[2]] = el.value; }
    else if ((m = el.name.match(/^m-(\d+)-(\w+)$/))) { if (!next.months[m[1]]) next.months[m[1]] = { month: '', grid: 0, solar: 0, export: 0, diesel: 0, lpg: 0, other: 0, excluded: 0 }; next.months[m[1]][m[2]] = m[2] === 'month' ? el.value.trim() : el.value.trim() === '' ? 0 : Number(el.value.replace(/\s/g, '').replace(',', '.')); }
    else if (el.type === 'checkbox') next[el.name] = el.checked;
    else if (el.type === 'number') next[el.name] = el.value === '' ? 0 : Number(el.value);
    else next[el.name] = el.value;
  }
  return next;
}

export function bind(main, ctx) {
  const { act, go, render, params } = ctx;
  if (ctx.name === 'assessments') {
    main.querySelector('[data-q]')?.addEventListener('input', e => { listState.q = e.target.value; const pos = e.target.selectionStart; render(); const el = document.querySelector('[data-q]'); el.focus(); el.setSelectionRange(pos, pos); });
    main.querySelectorAll('[data-status]').forEach(b => b.onclick = () => { listState.status = b.dataset.status; history.replaceState(null, '', '#/assessments'); render(); });
    main.querySelectorAll('tr[data-href]').forEach(tr => { tr.onclick = () => go(tr.dataset.href); tr.onkeydown = e => e.key === 'Enter' && go(tr.dataset.href); });
    return;
  }
  const id = params[0];
  const form = main.querySelector('#case-form'), insp = main.querySelector('#inspector'), saveState = main.querySelector('#save-state');
  if (!form) return;
  let timer = null, pending = false;
  const current = () => assessmentById(store.get(), ctx.me, id);
  const live = () => { const a = current(); if (a) mount(insp, inspector(store.get(), a, collect(form, a.data))); };
  const save = async () => {
    const a = current(); if (!a || !editable(a)) return;
    pending = false;
    const data = collect(form, a.data);
    // Invalid numbers stay on screen and are flagged; they are not saved.
    const bad = [...form.querySelectorAll('[data-cell]')].filter(el => el.value.trim() !== '' && !(Number(el.value.replace(/\s/g, '').replace(',', '.')) >= 0));
    form.querySelectorAll('[data-cell]').forEach(el => el.setAttribute('aria-invalid', bad.includes(el)));
    if (bad.length) { if (saveState) saveState.textContent = 'Not saved: fix highlighted cells'; return; }
    if (saveState) saveState.textContent = 'Saving…';
    const r = await act((ws, me) => saveAssessment(ws, me, id, a.version, data), null, { silent: true });
    if (saveState) mount(saveState, r ? html`${icon('check')} Saved ${new Date().toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' })}` : 'Not saved');
  };
  form.addEventListener('input', () => { live(); pending = true; if (saveState) saveState.textContent = 'Editing…'; clearTimeout(timer); timer = setTimeout(save, 700); });
  form.addEventListener('submit', e => e.preventDefault());

  // Paste a block of cells from Excel into the ledger.
  form.addEventListener('paste', e => {
    const cell = e.target.closest?.('[data-cell]'); if (!cell) return;
    const text = e.clipboardData.getData('text'); if (!/[\t\n]/.test(text.trim())) return;
    e.preventDefault();
    const [r0, c0] = cell.dataset.cell.split(',').map(Number);
    text.replace(/\r/g, '').split('\n').filter(Boolean).forEach((line, dr) => line.split('\t').forEach((v, dc) => { const t = form.querySelector(`[data-cell="${r0 + dr},${c0 + dc}"]`); if (t) t.value = v.trim().replace(/\s/g, ''); }));
    form.dispatchEvent(new Event('input'));
    toast('Pasted from clipboard');
  });
  // Arrow-key movement in the ledger, like a spreadsheet.
  form.addEventListener('keydown', e => {
    const cell = e.target.closest?.('[data-cell]'); if (!cell) return;
    const [r, c] = cell.dataset.cell.split(',').map(Number);
    const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], Enter: [1, 0] }[e.key] || (e.key === 'ArrowLeft' && cell.selectionStart === 0 ? [0, -1] : e.key === 'ArrowRight' && cell.selectionEnd === cell.value.length ? [0, 1] : null);
    if (!move) return;
    const t = form.querySelector(`[data-cell="${r + move[0]},${c + move[1]}"]`);
    if (t) { e.preventDefault(); t.focus(); t.select(); }
  });

  main.querySelector('[data-suggest]')?.addEventListener('click', e => { form.elements.benchmark.value = e.currentTarget.dataset.suggest; form.elements.benchmarkSource.value ||= REFERENCE_SOURCE; form.dispatchEvent(new Event('input')); });

  // Leave the page with unsaved edits flushed.
  const flush = () => { if (pending) { clearTimeout(timer); save(); } };
  main.querySelectorAll('.steps a, .crumbs a').forEach(link => link.addEventListener('click', flush));

  main.querySelectorAll('[data-move]').forEach(b => b.addEventListener('click', async () => {
    if (b.getAttribute('aria-disabled') === 'true') return toast(b.title, 'error');
    flush(); await new Promise(r => setTimeout(r, 50));
    const to = b.dataset.move;
    let comment = '';
    if (to === 'Approved' && !(await ask({ title: 'Approve this assessment?', body: 'Evidence stays locked. A pending certificate record is created with an internal BEP number, awaiting the SANEDI number.', confirm: 'Approve' }))) return;
    if (to === 'Revision Required' && !current().notes.some(n => !n.resolvedAt)) { comment = await ask({ title: 'Request revision', body: 'Field notes on the Review tab give the assessor precise guidance. Add a general note here.', input: 'What should be corrected?', confirm: 'Request revision', danger: true }); if (!comment) return; }
    const ok = await act((ws, me) => transition(ws, me, id, to, comment), `Moved to ${to}`);
    if (ok && to === 'Under Review') go(`#/assessment/${id}/review`);
  }));
  main.querySelector('[data-renew]')?.addEventListener('click', async () => { const n = await act((ws, me) => renew(ws, me, id), 'Renewal draft started'); if (n) go(`#/assessment/${n.id}/details`); });
  main.querySelector('[data-add-note]')?.addEventListener('click', () => { const text = main.querySelector('#note-text').value; act((ws, me) => addNote(ws, me, id, main.querySelector('#note-field').value, text), 'Note added'); });
  main.querySelectorAll('[data-resolve]').forEach(b => b.onclick = () => act((ws, me) => resolveNote(ws, me, id, b.dataset.resolve), 'Marked addressed'));

  // Evidence
  const fileInput = main.querySelector('#doc-file'), drop = main.querySelector('#doc-drop');
  const upload = async files => {
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) { toast(`${file.name} is over 10 MB`, 'error'); continue; }
      const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
      const okType = (head[0] === 0x25 && head[1] === 0x50) || (head[0] === 0x89 && head[1] === 0x50) || (head[0] === 0xff && head[1] === 0xd8) || (head[0] === 0x50 && head[1] === 0x4b) || /\.csv$/i.test(file.name);
      if (!okType) { toast(`${file.name}: use PDF, PNG, JPG, CSV or XLSX`, 'error'); continue; }
      const meta = { kind: main.querySelector('#doc-kind').value, filename: file.name, mime: file.type || 'application/octet-stream', size: file.size };
      const d = await act((ws, me) => addDocument(ws, me, id, meta), null, { silent: true });
      if (d) await store.putFile(d.id, file);
    }
    toast('Evidence uploaded'); render();
  };
  fileInput?.addEventListener('change', () => upload([...fileInput.files]));
  drop?.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop?.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop?.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); upload([...e.dataTransfer.files]); });
  main.querySelectorAll('[data-doc]').forEach(b => b.onclick = async () => { const d = store.get().documents.find(x => x.id === b.dataset.doc); const blob = await store.getFile(d.id); blob ? download(d.filename, blob) : toast('File content is missing', 'error'); });
  main.querySelectorAll('[data-del-doc]').forEach(b => b.onclick = async () => { if (!(await ask({ title: 'Remove this file?', body: 'The file is removed from this assessment and from this browser.', confirm: 'Remove', danger: true }))) return; const ok = await act((ws, me) => removeDocument(ws, me, b.dataset.delDoc), 'File removed'); if (ok !== undefined) store.removeFile(b.dataset.delDoc); });

  main.querySelector('[data-import-energy]')?.addEventListener('click', () => openImportDialog({ type: 'energy', title: 'Import monthly energy', onCommit: async rows => {
    const a = current();
    if (!(await ask({ title: 'Replace the energy ledger?', body: `The current months are replaced by ${rows.length} imported month(s).`, confirm: 'Replace ledger' }))) return false;
    const months = rows.sort((x, y) => x.month.localeCompare(y.month)).map(r => ({ month: r.month, grid: r.grid || 0, solar: r.solar || 0, export: r.export || 0, diesel: r.diesel || 0, lpg: r.lpg || 0, other: r.other || 0, excluded: r.excluded || 0 }));
    const ok = await act((ws, me) => { const x = saveAssessment(ws, me, id, a.version, { ...a.data, months }); if (!x.contributors.some(c => c.userId === me.id && c.kind === 'imported')) x.contributors.push({ userId: me.id, kind: 'imported' }); return x; }, 'Ledger imported');
    return Boolean(ok);
  } }));

  return () => flush();
}
