import { html, icon, date } from '../util.js';
import { certStatus } from '../domain.js';

// Public verification page reached from the certificate QR code. Shows the
// minimum: property name, internal and SANEDI numbers, status and dates.
export function view({ ws, params }) {
  const c = ws.certificates.find(x => x.publicToken === params[0]);
  const p = c && ws.properties.find(x => x.id === c.propertyId);
  const st = c && certStatus(c);
  const tone = st === 'Active' ? 'ok' : st === 'Revoked' ? 'bad' : st === 'Expired' ? 'idle' : 'warn';
  return html`<div class="verify"><div class="panel">
    <div class="panel-head"><img src="brand/bolide-mark.jpg" alt="" style="width:24px;border-radius:4px"><h2>Record verification</h2></div>
    <div class="panel-body" style="display:grid;gap:14px">
      ${c ? html`
        <div style="display:flex;gap:12px;align-items:center"><span class="sig ${tone}">${st}</span></div>
        <dl class="kv"><dt>Property</dt><dd>${p?.name || '—'}</dd><dt>Internal tracking</dt><dd class="mono">${c.internalNo}</dd><dt>SANEDI number</dt><dd class="mono">${c.sanediNo || 'Not yet registered'}</dd><dt>Issued</dt><dd>${date(c.issued)}</dd><dt>Expires</dt><dd>${date(c.expires)}</dd></dl>
        <div class="callout">${icon('alert')}<span>This confirms the record held by Bolide Energy Pro. It does not verify a government record or digital signature; check the national register for the official certificate.</span></div>`
      : html`<div class="callout bad">${icon('alert')}<span>No record matches this link.</span></div>`}
    </div></div></div>`;
}
