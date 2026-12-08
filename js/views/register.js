import { html, icon, date, dateTime, daysUntil, formData, toast, ask, num, one } from '../util.js';
import * as store from '../store.js';
import { visibleProperties, certStatus, can, activateCertificate, popiaSignoff, revokeCertificate, userName, anniversary, contributed } from '../domain.js';
import { sig, grade } from './properties.js';

export const title = () => 'EPC register';
const tone = s => ({ Active: 'ok', 'Draft (Pending SANEDI)': 'warn', Expired: 'idle', Revoked: 'bad' }[s] || 'idle');
const label = s => s === 'Draft (Pending SANEDI)' ? 'Pending SANEDI' : s;
const state = { filter: '' };

export function view({ ws, me, params }) {
  const visible = new Set(visibleProperties(ws, me).map(p => p.id));
  const certs = ws.certificates.filter(c => c.orgId === me.orgId && visible.has(c.propertyId)).map(c => ({ c, st: certStatus(c), p: ws.properties.find(p => p.id === c.propertyId), a: ws.assessments.find(a => a.id === c.assessmentId) }));
  const list = certs.filter(x => !state.filter || x.st === state.filter);
  const sel = certs.find(x => x.c.id === params[0]);
  return html`<div class="page">
    <div class="page-head"><div><h1>EPC register</h1><p class="sub">Internal BEP tracking numbers and SANEDI registration for approved assessments. Certificates are issued by the authorised EPC professional and registered on the national portal; this register records them.</p></div></div>
    <div class="split ${sel ? '' : 'closed'}">
      <section class="panel">
        <div class="toolbar"><div class="seg" role="group" aria-label="Status">${['', 'Draft (Pending SANEDI)', 'Active', 'Expired', 'Revoked'].map(s => html`<button data-f="${s}" aria-pressed="${state.filter === s}">${s ? label(s) : 'All'} <span class="muted mono">${s ? certs.filter(x => x.st === s).length : certs.length}</span></button>`)}</div></div>
        <div class="table-wrap">${list.length ? html`<table class="table"><thead><tr><th>Internal no.</th><th>Property</th><th>Rating</th><th>SANEDI no.</th><th>Status</th><th>Expires</th></tr></thead><tbody>
          ${list.map(({ c, st, p, a }) => { const d = daysUntil(c.expires); return html`<tr data-href="#/register/${c.id}" tabindex="0" aria-selected="${sel?.c.id === c.id}"><td class="mono">${c.internalNo}</td><td><b>${p?.name}</b></td><td>${grade(a?.result?.grade)}</td><td class="mono">${c.sanediNo || html`<span class="muted">—</span>`}</td><td>${sig(label(st), tone(st))}</td><td>${c.expires ? html`${date(c.expires)}${st === 'Active' && d <= 90 ? html` <span class="tag warn">${d} days</span>` : ''}` : html`<span class="muted">—</span>`}</td></tr>`; })}
        </tbody></table>` : html`<div class="empty">${icon('award')}<b>No certificates</b><span>Approving an assessment creates a pending record here.</span></div>`}</div>
      </section>
      ${sel ? detail(ws, me, sel) : ''}
    </div></div>`;
}

function detail(ws, me, { c, st, p, a }) {
  const stages = ['Draft (Pending SANEDI)', 'Active', 'Expired'];
  const at = st === 'Revoked' ? -1 : stages.indexOf(st);
  const manage = can(me, 'certificate.manage');
  const pending = st === 'Draft (Pending SANEDI)';
  const blocked = a && contributed(a, me.id);
  const docs = ws.documents.filter(d => d.certificateId === c.id);
  return html`<aside class="panel record">
    <div class="record-head">
      <div style="display:flex;gap:8px"><div style="flex:1"><span class="ref">${c.internalNo}</span><h2>${p?.name}</h2></div><a class="btn ghost sm" href="#/register" aria-label="Close">${icon('x')}</a></div>
      <div class="lifecycle" aria-label="Certificate lifecycle">${stages.map((s, i) => html`<span class="${i === at ? 'on' : i < at ? 'past' : ''}">${label(s)}</span>`)}${st === 'Revoked' ? html`<span class="on" style="background:var(--bad);border-color:var(--bad)">Revoked</span>` : ''}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn sm" href="#/report/certificate/${c.id}">${icon('printer')}Review pack</a><a class="btn sm" href="#/assessment/${c.assessmentId}/submit">${icon('clipboard')}Assessment</a><a class="btn ghost sm" href="#/verify/${c.publicToken}" target="_blank">${icon('link')}Public check</a></div>
    </div>
    <div class="panel-body" style="display:grid;gap:16px">
      <dl class="kv"><dt>Status</dt><dd>${sig(label(st), tone(st))}</dd><dt>Predicted rating</dt><dd>${grade(a?.result?.grade)} <span class="muted">${a?.result ? `${one(a.result.eui)} kWh/m²·a` : ''}</span></dd><dt>SANEDI number</dt><dd class="mono">${c.sanediNo || '—'}</dd><dt>Issued</dt><dd>${date(c.issued)}</dd><dt>Expires</dt><dd>${date(c.expires)}</dd>
        <dt>POPIA sign-off</dt><dd>${c.popiaSignoffAt ? `${userName(ws, c.popiaSignoffBy)}, ${dateTime(c.popiaSignoffAt)}` : html`<span class="sig warn">Outstanding</span>`}</dd>
        ${c.activatedBy ? html`<dt>Recorded by</dt><dd>${userName(ws, c.activatedBy)}</dd>` : ''}${c.revokedReason ? html`<dt>Revocation reason</dt><dd>${c.revokedReason}</dd>` : ''}</dl>
      ${pending && manage ? html`
        ${blocked ? html`<div class="callout warn">${icon('shield')}<span>You contributed to this assessment, so a different person must record the issued certificate.</span></div>` : ''}
        ${!ws.settings.issuanceEnabled ? html`<div class="callout warn">${icon('alert')}<span>Activation is switched off for this workspace.</span></div>` : ''}
        <section><p class="section-title">1 · POPIA sign-off</p>
          ${c.popiaSignoffAt ? html`<div class="callout ok">${icon('check')}<span>Signed off.</span></div>` : html`<label class="check"><input type="checkbox" id="popia-ok"><span>Personal information in this record is processed lawfully, with consent or disclosure, and stays within the approved hosting location.</span></label><button class="btn sm" style="margin-top:8px" data-popia>Record POPIA sign-off</button>`}</section>
        <form data-activate style="display:grid;gap:12px"><p class="section-title" style="margin:0">2 · Issued certificate</p>
          <label class="field"><span>SANEDI EPC number</span><input name="sanediNo" required class="mono" placeholder="As shown on the issued certificate"></label>
          <div class="grid"><label class="field"><span>Issue date</span><input type="date" name="issued" required max="${new Date().toISOString().slice(0, 10)}"></label><label class="field"><span>Expiry date</span><input type="date" name="expires" required><small id="max-exp">At most five years after issue</small></label></div>
          <label class="field"><span>Issued certificate PDF</span><input type="file" name="pdf" accept=".pdf" required></label>
          <label class="check"><input type="checkbox" name="issuerConfirmed"><span>Issued by the authorised EPC professional and registered with SANEDI.</span></label>
          <button class="btn primary" ${blocked || !c.popiaSignoffAt ? 'disabled' : ''}>Activate certificate</button></form>` : ''}
      ${st === 'Active' && manage ? html`<button class="btn danger" data-revoke>${icon('x')}Revoke certificate</button>` : ''}
      ${docs.length ? html`<p class="section-title" style="margin:0">Issued document</p><ul class="docs">${docs.map(d => html`<li><span class="ficon">${icon('file')}</span><div><b>${d.filename}</b><small>${num(d.size / 1024, 1)} KB</small></div><button class="btn ghost sm" data-doc="${d.id}">${icon('download')}</button></li>`)}</ul>` : ''}
    </div></aside>`;
}

export function bind(main, { act, go, params, render }) {
  main.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { state.filter = b.dataset.f; render(); });
  main.querySelectorAll('tr[data-href]').forEach(tr => { tr.onclick = () => go(tr.dataset.href); tr.onkeydown = e => e.key === 'Enter' && go(tr.dataset.href); });
  const id = params[0];
  main.querySelector('[data-popia]')?.addEventListener('click', () => { if (!main.querySelector('#popia-ok').checked) return toast('Tick the POPIA confirmation first', 'error'); act((ws, me) => popiaSignoff(ws, me, id), 'POPIA sign-off recorded'); });
  const form = main.querySelector('[data-activate]');
  form?.issued.addEventListener('change', () => { if (form.issued.value) { const max = anniversary(form.issued.value, 5); form.expires.max = max; form.expires.value ||= max; main.querySelector('#max-exp').textContent = `No later than ${date(max)}`; } });
  form?.addEventListener('submit', async e => {
    e.preventDefault();
    const f = formData(form), file = form.pdf.files[0];
    if (!file) return toast('Attach the issued certificate PDF', 'error');
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (!(head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46)) return toast('The file is not a PDF', 'error');
    const docId = crypto.randomUUID();
    const ok = await act((ws, me) => {
      activateCertificate(ws, me, id, { ...f, issuerConfirmed: form.issuerConfirmed.checked, officialDocumentId: docId });
      ws.documents.push({ id: docId, orgId: me.orgId, assessmentId: null, certificateId: id, kind: 'Issued certificate', filename: file.name, mime: 'application/pdf', size: file.size, uploadedBy: me.id, at: new Date().toISOString() });
      return true;
    }, 'Certificate activated');
    if (ok) await store.putFile(docId, file);
  });
  main.querySelector('[data-revoke]')?.addEventListener('click', async () => {
    const reason = await ask({ title: 'Revoke this certificate?', body: 'The record shows as revoked on the public check. This cannot be undone here.', input: 'Reason for revocation', confirm: 'Revoke', danger: true });
    if (reason) act((ws, me) => revokeCertificate(ws, me, id, reason), 'Certificate revoked');
  });
  main.querySelectorAll('[data-doc]').forEach(b => b.onclick = async () => { const d = store.get().documents.find(x => x.id === b.dataset.doc); const blob = await store.getFile(d.id); if (blob) { const url = URL.createObjectURL(blob); open(url); setTimeout(() => URL.revokeObjectURL(url), 60000); } });
}
