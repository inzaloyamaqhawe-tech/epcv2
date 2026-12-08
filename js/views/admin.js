import { html, icon, date, dateTime, initials, formData, toast, ask, download, csv, today, mount } from '../util.js';
import * as store from '../store.js';
import { can, ROLES, userName, log, visibleProperties, RuleError } from '../domain.js';
import { seedWorkspace } from '../seed.js';
import { sig } from './properties.js';

// Team & audit: members and their roles, invitations, property access,
// the audit log, and workspace backup/restore. Admins manage; Compliance
// Officers can read the audit log.
export const title = () => 'Team & audit';
const fail = m => { throw new RuleError(m); };
const audit = { q: '', entity: '', user: '' };
const SUBS = [['', 'People', 'team.manage'], ['access', 'Property access', 'team.manage'], ['audit', 'Audit log', 'audit.read'], ['workspace', 'Workspace', 'team.manage']];

export function view(ctx) {
  const { me, params } = ctx;
  const subs = SUBS.filter(s => can(me, s[2]));
  const sub = subs.find(s => s[0] === (params[0] || ''))?.[0] ?? subs[0]?.[0];
  if (sub == null) return html`<div class="page"><div class="panel empty">${icon('shield')}<b>Not available for your role</b></div></div>`;
  const body = { '': people, access, audit: auditLog, workspace }[sub](ctx);
  return html`<div class="page">
    <div class="page-head"><div><h1>Team & audit</h1><p class="sub">${me.org.name}. Roles apply per organisation; one person can belong to several client organisations with one sign-in.</p></div></div>
    <section class="panel"><div class="subtabs" role="tablist">${subs.map(([id, label]) => html`<button role="tab" aria-selected="${id === sub}" data-sub="${id}">${label}</button>`)}</div>${body}</section>
  </div>`;
}

function people({ ws, me }) {
  const members = ws.memberships.filter(m => m.orgId === me.orgId).map(m => ({ m, u: ws.users.find(u => u.id === m.userId) }));
  const invites = ws.invitations.filter(i => i.orgId === me.orgId && i.status === 'Pending');
  return html`<div class="toolbar"><span class="meta">${members.filter(x => x.m.active).length} active members</span><span style="flex:1"></span><button class="btn primary sm" data-invite>${icon('plus')}Invite person</button></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Person</th><th>Role</th><th>Access</th><th>Professional no.</th><th>Status</th><th></th></tr></thead><tbody>
      ${members.map(({ m, u }) => html`<tr>
        <td><div style="display:flex;gap:10px;align-items:center"><span class="avatar" style="width:28px;height:28px;font-size: 0.625rem">${initials(u.name)}</span><div class="title-cell"><b>${u.name}${u.id === me.id ? ' (you)' : ''}</b><small>${u.email}</small></div></div></td>
        <td><select data-role="${u.id}" aria-label="Role for ${u.name}" style="height:30px;width:auto" ${u.id === me.id ? 'disabled' : ''}>${ROLES.filter(r => r !== 'Super Admin' || me.role === 'Super Admin').map(r => html`<option ${r === m.role ? 'selected' : ''}>${r}</option>`)}</select></td>
        <td><select data-scope="${u.id}" aria-label="Access for ${u.name}" style="height:30px;width:auto" ${u.id === me.id ? 'disabled' : ''}><option value="organisation" ${m.scope === 'organisation' ? 'selected' : ''}>Whole organisation</option><option value="properties" ${m.scope === 'properties' ? 'selected' : ''}>Selected properties</option></select></td>
        <td class="mono">${u.professionalNo || html`<span class="muted">—</span>`}</td>
        <td>${sig(m.active ? 'Active' : 'Suspended', m.active ? 'ok' : 'idle')}</td>
        <td style="text-align:right">${u.id === me.id ? '' : html`<button class="btn ghost sm" data-toggle="${u.id}">${m.active ? 'Suspend' : 'Reactivate'}</button>`}</td></tr>`)}
    </tbody></table></div>
    ${invites.length ? html`<div class="panel-head" style="border-top:1px solid var(--line)"><h2>Pending invitations</h2><span class="sub">No email is sent from this browser version; share the link yourself</span></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Email</th><th>Role</th><th>Access</th><th>Expires</th><th></th></tr></thead><tbody>${invites.map(i => html`<tr><td><b>${i.name}</b> <span class="muted">${i.email}</span></td><td>${i.role}</td><td>${i.scope === 'properties' ? `${i.propertyIds.length} selected propert${i.propertyIds.length === 1 ? 'y' : 'ies'}${i.grantExpires ? ` until ${date(i.grantExpires)}` : ''}` : 'Whole organisation'}</td><td>${date(i.expires)}</td>
        <td style="text-align:right;white-space:nowrap"><button class="btn sm" data-accept="${i.id}" title="Simulates the invited person accepting">Accept (sample)</button> <button class="btn ghost sm" data-cancel="${i.id}">Cancel</button></td></tr>`)}</tbody></table></div>` : ''}`;
}

function access({ ws, me }) {
  const props = new Map(ws.properties.filter(p => p.orgId === me.orgId).map(p => [p.id, p]));
  const grants = ws.grants.filter(g => g.orgId === me.orgId).sort((a, b) => userName(ws, a.userId).localeCompare(userName(ws, b.userId)));
  return html`<div class="panel-body"><p class="muted" style="font-size: 0.8125rem">People with selected-property access (owners, client contacts, external auditors) see only the properties listed here. Expired grants stop working automatically. Add access from a property's record.</p></div>
    <div class="table-wrap">${grants.length ? html`<table class="table"><thead><tr><th>Person</th><th>Property</th><th>Granted by</th><th>Until</th><th>Status</th><th></th></tr></thead><tbody>
      ${grants.map(g => { const expired = g.expires && g.expires < today(); return html`<tr><td><b>${userName(ws, g.userId)}</b></td><td><a href="#/properties/${g.propertyId}">${props.get(g.propertyId)?.name || g.propertyId}</a></td><td>${userName(ws, g.grantedBy)}</td><td>${g.expires ? date(g.expires) : 'No end date'}</td><td>${sig(expired ? 'Expired' : 'Active', expired ? 'idle' : 'ok')}</td><td style="text-align:right"><button class="btn ghost sm" data-ungrant="${g.userId}|${g.propertyId}">Remove</button></td></tr>`; })}
    </tbody></table>` : html`<div class="empty">${icon('key')}<b>No selected-property access</b></div>`}</div>`;
}

function auditLog({ ws, me }) {
  const all = ws.audit.filter(e => e.orgId === me.orgId).slice().reverse();
  const q = audit.q.toLowerCase();
  const list = all.filter(e => (!audit.entity || e.entity === audit.entity) && (!audit.user || e.userId === audit.user) && (!q || `${e.action} ${e.entityId} ${JSON.stringify(e.detail)}`.toLowerCase().includes(q)));
  const entities = [...new Set(all.map(e => e.entity))].sort(), users = [...new Set(all.map(e => e.userId))];
  return html`<div class="toolbar">
      <label class="search">${icon('search')}<input type="search" data-aq value="${audit.q}" placeholder="Filter actions" aria-label="Filter audit log"></label>
      <select data-af="entity" aria-label="Record type"><option value="">All records</option>${entities.map(x => html`<option ${audit.entity === x ? 'selected' : ''}>${x}</option>`)}</select>
      <select data-af="user" aria-label="Person"><option value="">Everyone</option>${users.map(u => html`<option value="${u}" ${audit.user === u ? 'selected' : ''}>${userName(ws, u)}</option>`)}</select>
      <span class="meta">${list.length} of ${all.length}</span><span style="flex:1"></span><button class="btn sm" data-acsv>${icon('download')}Export CSV</button></div>
    <div class="table-wrap">${list.length ? html`<table class="table"><thead><tr><th>#</th><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Detail</th></tr></thead><tbody>
      ${list.slice(0, 300).map(e => html`<tr><td class="mono muted">${e.id}</td><td style="white-space:nowrap">${dateTime(e.at)}</td><td>${userName(ws, e.userId)}</td><td><b style="font-weight:600">${e.action}</b></td><td class="mono" style="font-size: 0.75rem">${e.entity}${e.entityId ? ` · ${e.entityId}` : ''}</td><td class="muted" style="font-size: 0.75rem;max-width:320px">${e.detail ? Object.entries(e.detail).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v ?? '—'}`).join(' · ') : ''}</td></tr>`)}
    </tbody></table>${list.length > 300 ? html`<p class="muted" style="padding:10px 14px;font-size: 0.75rem">Showing the latest 300. Export CSV for the full log.</p>` : ''}` : html`<div class="empty">${icon('history')}<b>No matching entries</b></div>`}</div>`;
}

function workspace({ ws }) {
  return html`<div class="panel-body" style="display:grid;gap:22px;max-width:760px">
    <section><p class="section-title">Certificate activation</p>
      <label class="check"><input type="checkbox" data-issuance ${ws.settings.issuanceEnabled ? 'checked' : ''}><span>Allow Compliance Officers and Admins to record issued SANEDI certificates in this workspace.</span></label></section>
    <section><p class="section-title">Storage</p>
      <div class="callout">${icon('alert')}<span>This version keeps everything in this browser on this device (IndexedDB). Nothing is sent to a server. Clearing site data removes it, so download a backup before relying on it.</span></div>
      <p class="muted" style="font-size: 0.7812rem;margin-top:8px">Revision ${ws.revision}${ws.savedAt ? ` · last saved ${dateTime(ws.savedAt)}` : ''} · ${ws.properties.length} properties · ${ws.assessments.length} assessments · ${ws.documents.length} documents · ${ws.audit.length} audit entries</p></section>
    <section style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-backup>${icon('download')}Download backup</button><label class="btn">${icon('upload')}Restore from backup<input type="file" accept=".json,application/json" data-restore hidden></label><button class="btn danger" data-reset>${icon('refresh')}Reset sample workspace</button></section>
  </div>`;
}

// ----- Invitations
function inviteDialog(ws, me, act) {
  const props = visibleProperties(ws, me).filter(p => p.nfa);
  const d = document.createElement('dialog'); d.className = 'wide'; document.body.append(d);
  mount(d, html`<form><div class="d-head"><h2>Invite a person</h2></div><div class="d-body" style="display:grid;gap:14px"><div class="grid">
    <label class="field"><span>Full name</span><input name="name" required maxlength="80"></label>
    <label class="field"><span>Email</span><input name="email" type="email" required maxlength="120"></label>
    <label class="field"><span>Role</span><select name="role">${ROLES.filter(r => r !== 'Super Admin').map(r => html`<option ${r === 'Reviewer' ? 'selected' : ''}>${r}</option>`)}</select></label>
    <label class="field"><span>Access</span><select name="scope"><option value="organisation">Whole organisation</option><option value="properties">Selected properties</option></select></label>
  </div>
  <fieldset data-props hidden style="border:1px solid var(--line);border-radius:var(--radius);padding:10px 12px"><legend class="section-title" style="padding:0 4px">Properties this person may see</legend>
    <div class="grid" style="--cols:2">${props.map(p => html`<label class="check"><input type="checkbox" name="p" value="${p.id}"><span>${p.name}</span></label>`)}</div>
    <label class="field" style="margin-top:10px;max-width:240px"><span>Access ends (optional)</span><input type="date" name="grantExpires" min="${today()}"><small>Use for auditors appointed for a fixed period</small></label></fieldset>
  <p class="muted" style="font-size: 0.7812rem">The invitation is valid for 7 days. External auditors chosen by a client should be invited into that client's organisation with selected-property access.</p>
  </div><div class="d-foot"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">Create invitation</button></div></form>`);
  const form = d.querySelector('form');
  form.scope.onchange = () => { d.querySelector('[data-props]').hidden = form.scope.value !== 'properties'; };
  d.querySelector('[data-x]').onclick = () => d.close(); d.addEventListener('close', () => d.remove());
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = formData(form), propertyIds = [...form.querySelectorAll('[name="p"]:checked')].map(x => x.value);
    if (f.scope === 'properties' && !propertyIds.length) return toast('Choose at least one property', 'error');
    const ok = await act((ws, me) => {
      if (!can(me, 'team.manage')) fail('Only an Admin can invite people');
      const email = f.email.trim().toLowerCase();
      const existing = ws.users.find(u => u.email.toLowerCase() === email);
      if (existing && ws.memberships.some(m => m.userId === existing.id && m.orgId === me.orgId)) fail('This person is already a member of this organisation');
      if (ws.invitations.some(i => i.orgId === me.orgId && i.status === 'Pending' && i.email === email)) fail('An invitation is already pending for this email');
      const exp = new Date(); exp.setDate(exp.getDate() + 7);
      const inv = { id: `inv-${crypto.randomUUID().slice(0, 8)}`, orgId: me.orgId, name: f.name.trim(), email, role: f.role, scope: f.scope, propertyIds: f.scope === 'properties' ? propertyIds : [], grantExpires: f.grantExpires || null, expires: exp.toISOString().slice(0, 10), status: 'Pending', invitedBy: me.id, at: new Date().toISOString() };
      ws.invitations.push(inv);
      log(ws, me, 'Invitation created', 'invitation', inv.id, { email, role: inv.role, scope: inv.scope });
      return true;
    }, 'Invitation created');
    if (ok) d.close();
  });
  d.showModal();
}

// ----- Backup format: workspace JSON plus every stored file as base64.
const toBase64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
const fromBase64 = (b64, type) => { const bin = atob(b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new Blob([bytes], { type }); };
const REQUIRED = ['orgs', 'users', 'memberships', 'grants', 'invitations', 'properties', 'assessments', 'documents', 'certificates', 'initiatives', 'compliance', 'audit'];

export function bind(main, { ws, me, act, go, render }) {
  main.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => go(b.dataset.sub ? `#/admin/${b.dataset.sub}` : '#/admin'));
  main.querySelector('[data-invite]')?.addEventListener('click', () => inviteDialog(ws, me, act));

  const member = (ws, me, userId) => { if (!can(me, 'team.manage')) fail('Only an Admin can change members'); if (userId === me.id) fail('You cannot change your own membership'); return ws.memberships.find(m => m.userId === userId && m.orgId === me.orgId) || fail('Member not found'); };
  const adminsLeft = (ws, me, except) => ws.memberships.some(m => m.orgId === me.orgId && m.active && m.userId !== except && ['Admin', 'Super Admin'].includes(m.role));
  main.querySelectorAll('[data-role]').forEach(s => s.onchange = () => act((ws, me) => { const m = member(ws, me, s.dataset.role); if (['Admin', 'Super Admin'].includes(m.role) && !['Admin', 'Super Admin'].includes(s.value) && !adminsLeft(ws, me, m.userId)) fail('Keep at least one Admin'); const from = m.role; m.role = s.value; log(ws, me, `Role changed ${from} → ${s.value}`, 'member', m.userId, { user: userName(ws, m.userId) }); }, 'Role updated'));
  main.querySelectorAll('[data-scope]').forEach(s => s.onchange = () => act((ws, me) => { const m = member(ws, me, s.dataset.scope); m.scope = s.value; log(ws, me, `Access set to ${s.value === 'properties' ? 'selected properties' : 'whole organisation'}`, 'member', m.userId, { user: userName(ws, m.userId) }); }, 'Access updated'));
  main.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
    const m0 = ws.memberships.find(m => m.userId === b.dataset.toggle && m.orgId === me.orgId);
    if (m0.active && !await ask({ title: `Suspend ${userName(ws, m0.userId)}?`, body: 'They lose access to this organisation until reactivated. Their past work and audit entries are kept.', confirm: 'Suspend', danger: true })) return;
    act((ws, me) => { const m = member(ws, me, b.dataset.toggle); if (m.active && ['Admin', 'Super Admin'].includes(m.role) && !adminsLeft(ws, me, m.userId)) fail('Keep at least one Admin'); m.active = !m.active; log(ws, me, m.active ? 'Member reactivated' : 'Member suspended', 'member', m.userId, { user: userName(ws, m.userId) }); }, m0.active ? 'Member suspended' : 'Member reactivated');
  });
  main.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => act((ws, me) => { const i = ws.invitations.find(x => x.id === b.dataset.cancel && x.orgId === me.orgId) || fail('Invitation not found'); i.status = 'Cancelled'; log(ws, me, 'Invitation cancelled', 'invitation', i.id, { email: i.email }); }, 'Invitation cancelled'));
  main.querySelectorAll('[data-accept]').forEach(b => b.onclick = () => act((ws, me) => {
    const i = ws.invitations.find(x => x.id === b.dataset.accept && x.orgId === me.orgId) || fail('Invitation not found');
    if (i.expires < today()) { i.status = 'Expired'; fail('This invitation has expired'); }
    let u = ws.users.find(x => x.email.toLowerCase() === i.email);
    if (!u) { u = { id: `u-${crypto.randomUUID().slice(0, 8)}`, name: i.name, email: i.email, professionalNo: '', active: true }; ws.users.push(u); }
    ws.memberships.push({ userId: u.id, orgId: i.orgId, role: i.role, scope: i.scope, active: true, at: new Date().toISOString() });
    for (const propertyId of i.propertyIds) ws.grants.push({ orgId: i.orgId, propertyId, userId: u.id, expires: i.grantExpires, grantedBy: i.invitedBy, at: new Date().toISOString() });
    i.status = 'Accepted';
    log(ws, me, 'Invitation accepted', 'invitation', i.id, { email: i.email, role: i.role });
  }, 'Invitation accepted — try "Act as" to see their view'));
  main.querySelectorAll('[data-ungrant]').forEach(b => b.onclick = () => act((ws, me) => { if (!can(me, 'team.manage')) fail('Only an Admin can change access'); const [userId, propertyId] = b.dataset.ungrant.split('|'); ws.grants = ws.grants.filter(g => !(g.orgId === me.orgId && g.userId === userId && g.propertyId === propertyId)); log(ws, me, 'Property access removed', 'property', propertyId, { user: userName(ws, userId) }); }, 'Access removed'));

  // Audit filters
  const aq = main.querySelector('[data-aq]');
  if (aq) { let t; aq.oninput = () => { clearTimeout(t); t = setTimeout(() => { audit.q = aq.value; render(); const el = document.querySelector('[data-aq]'); el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); }, 200); }; }
  main.querySelectorAll('[data-af]').forEach(s => s.onchange = () => { audit[s.dataset.af] = s.value; render(); });
  main.querySelector('[data-acsv]')?.addEventListener('click', () => {
    const rows = ws.audit.filter(e => e.orgId === me.orgId).map(e => [e.id, e.at, userName(ws, e.userId), e.action, e.entity, e.entityId || '', e.detail ? JSON.stringify(e.detail) : '']);
    download(`audit-log-${today()}.csv`, csv([['#', 'At (UTC)', 'Who', 'Action', 'Record type', 'Record', 'Detail'], ...rows]), 'text/csv');
  });

  // Workspace
  main.querySelector('[data-issuance]')?.addEventListener('change', e => act((ws, me) => { if (!can(me, 'team.manage')) fail('Only an Admin can change this'); ws.settings.issuanceEnabled = e.target.checked; log(ws, me, `Certificate activation ${e.target.checked ? 'enabled' : 'disabled'}`, 'workspace', null); }, 'Setting saved'));
  main.querySelector('[data-backup]')?.addEventListener('click', async () => {
    const files = await Promise.all((await store.allFiles()).map(async ([key, blob]) => [key, { type: blob.type, data: await toBase64(blob) }]));
    download(`bolide-epc-v2-backup-${today()}.json`, JSON.stringify({ format: 'bolide-epc-v2-backup', exportedAt: new Date().toISOString(), workspace: store.get(), files }), 'application/json');
    act((ws, me) => log(ws, me, 'Backup downloaded', 'workspace', null), null, { silent: true });
  });
  main.querySelector('[data-restore]')?.addEventListener('change', async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    if (file.size > 100 * 1024 * 1024) return toast('Backup is larger than 100 MB', 'error');
    let data;
    try { data = JSON.parse(await file.text()); } catch { return toast('This file is not a valid backup', 'error'); }
    const w = data?.workspace;
    if (data?.format !== 'bolide-epc-v2-backup' || w?.schema !== 2 || !REQUIRED.every(k => Array.isArray(w[k])) || !Array.isArray(data.files)) return toast('This file is not a Bolide Energy Pro v2 backup', 'error');
    if (!await ask({ title: 'Replace this workspace?', body: `Everything in this browser will be replaced by the backup from ${dateTime(data.exportedAt)} (${w.properties.length} properties, ${w.assessments.length} assessments). Download a backup of the current workspace first if you need it.`, confirm: 'Replace workspace', danger: true })) return;
    try {
      const files = data.files.map(([key, f]) => [String(key), fromBase64(String(f.data), String(f.type || 'application/octet-stream'))]);
      const keep = w.memberships.some(m => m.userId === me.id && m.orgId === me.orgId && m.active);
      if (keep) w.session = { userId: me.id, orgId: me.orgId };
      await store.replaceAll(w, files);
      toast('Workspace restored'); go('#/overview');
    } catch (err) { toast(`Restore failed: ${err.message}`, 'error'); }
  });
  main.querySelector('[data-reset]')?.addEventListener('click', async () => {
    if (!await ask({ title: 'Reset to the sample workspace?', body: 'All properties, assessments, documents and audit entries in this browser are replaced with the original sample data. This cannot be undone without a backup.', input: 'Type RESET to confirm', confirm: 'Reset workspace', danger: true }).then(v => v === 'RESET' || (v && toast('Type RESET exactly', 'error'), false))) return;
    const fresh = await seedWorkspace(); const files = fresh.files; delete fresh.files;
    await store.replaceAll(fresh, files); toast('Sample workspace restored'); go('#/overview');
  });
}
