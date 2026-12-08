// Workflow rules, permissions and derived views over the workspace.
// The same engine as v1 does all energy arithmetic.
import { calculate, validateAssessment, reportingPeriodIssues, anniversary, certificateStatus, savings, validDate } from '../shared/engine/scoringEngine.js';
import { suggestedBenchmark, REFERENCE_SOURCE, BANDS, OCCUPANCIES, ZONES } from '../shared/engine/benchmarkMatrix.js';
import { normalizeAssessment, SYSTEMS, PROVINCES } from '../shared/engine/normalization.js';
import { projectedSavings } from '../shared/engine/advancedEngine.js';
import { financialScenario } from '../shared/engine/financials.js';
import { nowIso, today, uid, daysUntil } from './util.js';

export { calculate, validateAssessment, reportingPeriodIssues, anniversary, savings, suggestedBenchmark, REFERENCE_SOURCE, BANDS, OCCUPANCIES, ZONES, SYSTEMS, PROVINCES, projectedSavings, financialScenario, validDate };

export const ROLES = ['Super Admin', 'Admin', 'Energy Manager', 'Reviewer', 'Assessor', 'Property Owner', 'Compliance Officer'];
const P = {
  'property.edit': ['Super Admin', 'Admin', 'Energy Manager', 'Assessor'],
  'assessment.edit': ['Super Admin', 'Admin', 'Energy Manager', 'Assessor'],
  'assessment.review': ['Super Admin', 'Admin', 'Reviewer'],
  'certificate.manage': ['Super Admin', 'Admin', 'Compliance Officer'],
  'initiative.edit': ['Super Admin', 'Admin', 'Energy Manager', 'Assessor'],
  'compliance.edit': ['Super Admin', 'Admin', 'Compliance Officer'],
  'team.manage': ['Super Admin', 'Admin'],
  'audit.read': ['Super Admin', 'Admin', 'Compliance Officer'],
};
export const EVIDENCE_KINDS = ['Utility bills', 'Building plans', 'Site audit', 'Equipment specifications', 'Photographs', 'Other'];
export const STATUSES = ['Draft', 'Submitted', 'Under Review', 'Revision Required', 'Approved'];
export const INITIATIVE_STATUSES = ['Proposed', 'Approved', 'In progress', 'Completed', 'Rejected'];
export const COMPLIANCE_STATUSES = ['Not started', 'In progress', 'Compliant', 'Not applicable'];

export class RuleError extends Error {}
const fail = m => { throw new RuleError(m); };

// ---------- Session and access ----------
export function actor(ws) {
  const u = ws.users.find(x => x.id === ws.session.userId);
  const m = ws.memberships.find(x => x.userId === u?.id && x.orgId === ws.session.orgId && x.active);
  const org = ws.orgs.find(o => o.id === ws.session.orgId);
  return u && m ? { ...u, role: m.role, scope: m.scope, org, orgId: org.id } : null;
}
export const can = (me, permission) => Boolean(me && P[permission]?.includes(me.role));
export const membershipsOf = (ws, userId) => ws.memberships.filter(m => m.userId === userId && m.active).map(m => ({ ...m, org: ws.orgs.find(o => o.id === m.orgId) }));

const grantActive = g => !g.expires || g.expires >= today();
export function visibleProperties(ws, me) {
  const all = ws.properties.filter(p => p.orgId === me.orgId);
  if (me.scope !== 'properties') return all;
  const ids = new Set(ws.grants.filter(g => g.userId === me.id && g.orgId === me.orgId && grantActive(g)).map(g => g.propertyId));
  return all.filter(p => ids.has(p.id));
}
export function visibleAssessments(ws, me) {
  const ids = new Set(visibleProperties(ws, me).map(p => p.id));
  return ws.assessments.filter(a => a.orgId === me.orgId && ids.has(a.propertyId));
}
export const propertyById = (ws, me, id) => visibleProperties(ws, me).find(p => p.id === id);
export const assessmentById = (ws, me, id) => visibleAssessments(ws, me).find(a => a.id === id);
export const userName = (ws, id) => ws.users.find(u => u.id === id)?.name || 'Unknown user';
export const contributed = (a, userId) => a.contributors.some(c => c.userId === userId);

// ---------- Derived records ----------
export const latestAssessment = (ws, propertyId) => ws.assessments.filter(a => a.propertyId === propertyId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;
// The rating shown for a property is the latest approved one; a renewal in progress does not hide it.
export const ratedAssessment = (ws, propertyId) => ws.assessments.filter(a => a.propertyId === propertyId && a.status === 'Approved' && a.result?.grade).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] || null;
export const documentsFor = (ws, assessmentId) => ws.documents.filter(d => d.assessmentId === assessmentId);
export const certificateFor = (ws, assessmentId) => ws.certificates.find(c => c.assessmentId === assessmentId);
export const certStatus = c => certificateStatus(c, today());

export function safeCalc(data) { try { return { result: calculate(data), error: null }; } catch (e) { return { result: null, error: e.message }; } }
export function gateChecks(ws, a) {
  const errors = validateAssessment(a.data, documentsFor(ws, a.id), new Date());
  const by = f => errors.filter(e => e.field === f || (Array.isArray(f) && f.includes(e.field)));
  return [
    { step: 1, label: 'Building and site details', errors: by(['name', 'address', 'province', 'municipality', 'erf', 'nfa', 'operationalYears']) },
    { step: 1, label: 'Reference benchmark and methodology', errors: by('benchmark') },
    { step: 2, label: 'Nine technical sections (XA1–XA9)', errors: by('systems') },
    { step: 3, label: 'Twelve completed energy months', errors: by(['months', 'energy', 'factorSource', 'vacancyAreaMonths']) },
    { step: 4, label: 'Evidence: bills, plans, site audit', errors: by('documents') },
    { step: 5, label: 'Professional and site-audit record', errors: by(['professional', 'professionalNumber', 'auditDate', 'auditBody', 'auditReference']) },
  ].map(g => ({ ...g, ok: g.errors.length === 0 }));
}

// ---------- Audit ----------
export function log(ws, me, action, entity, entityId, detail) {
  ws.counters.audit = (ws.counters.audit || 0) + 1;
  ws.audit.push({ id: ws.counters.audit, orgId: me.orgId, userId: me.id, action, entity, entityId, detail: detail ?? null, at: nowIso() });
}
const diffPaths = (before, after, prefix = '') => {
  const out = [];
  for (const k of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
    const a = before?.[k], b = after?.[k];
    if (a && b && typeof a === 'object' && typeof b === 'object') out.push(...diffPaths(a, b, `${prefix}${k}.`));
    else if (JSON.stringify(a) !== JSON.stringify(b)) out.push(prefix + k);
  }
  return out;
};

// ---------- Mutations (run inside store.commit) ----------
export function createProperty(ws, me, input) {
  if (!can(me, 'property.edit')) fail('Your role cannot add properties');
  const name = String(input.name || '').trim(); if (!name) fail('Enter a property name');
  const ref = String(input.ref || '').trim() || `PROP-${String(ws.properties.length + 1001)}`;
  if (ws.properties.some(p => p.orgId === me.orgId && (p.ref.toLowerCase() === ref.toLowerCase() || (p.name.toLowerCase() === name.toLowerCase() && (p.address || '').toLowerCase() === String(input.address || '').toLowerCase())))) fail('A property with this reference, or this name and address, already exists');
  const p = { id: `PROP-${uid().slice(0, 8).toUpperCase()}`, orgId: me.orgId, ref, name, address: input.address || '', province: input.province || '', municipality: input.municipality || '', erf: input.erf || '', eskomAccount: input.eskomAccount || '', occupancy: input.occupancy || '', subtype: input.subtype || '', ownership: input.ownership || '', zone: input.zone || '', nfa: Number(input.nfa) || null, gfa: Number(input.gfa) || null, version: 1, createdAt: nowIso(), updatedAt: nowIso() };
  if (p.nfa && p.gfa && p.nfa > p.gfa) fail('Net floor area cannot exceed gross floor area');
  ws.properties.push(p); log(ws, me, 'Property registered', 'property', p.id, { name });
  return p;
}

function blankMonths() {
  return Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 12 + i); return { month: d.toISOString().slice(0, 7), grid: 0, solar: 0, export: 0, diesel: 0, lpg: 0, other: 0, excluded: 0 }; });
}
export function startAssessment(ws, me, propertyId) {
  if (!can(me, 'assessment.edit')) fail('Your role cannot start assessments');
  const p = propertyById(ws, me, propertyId) || fail('Property not found');
  const open = ws.assessments.find(a => a.propertyId === p.id && a.status !== 'Approved');
  if (open) fail('This property already has an assessment in progress');
  const data = { name: p.name, address: p.address, province: p.province || 'Gauteng', municipality: p.municipality, erf: p.erf, eskomAccount: p.eskomAccount, sourceReference: p.ref, occupancy: p.occupancy || 'G1', subtype: p.subtype || 'officepark', ownership: p.ownership || 'Private', nfa: p.nfa || 0, gfa: p.gfa || 0, vacancyAreaMonths: 0, zone: p.zone || '1', operationalYears: 0, majorRenovation: false, benchmark: 0, benchmarkSource: '', methodologyConfirmed: false, dieselFactor: 0, lpgFactor: 0, factorSource: '', professional: me.name, professionalNumber: me.professionalNo || '', auditBody: '', auditReference: '', auditDate: '', exclusionNotes: '', months: blankMonths(), systems: SYSTEMS.map((title, i) => ({ code: `XA${i + 1}`, title, status: 'Not assessed', notes: '' })) };
  const a = { id: `asmt-${uid().slice(0, 8)}`, orgId: me.orgId, propertyId: p.id, status: 'Draft', version: 1, data, result: null, contributors: [{ userId: me.id, kind: 'created' }], notes: [], createdBy: me.id, submittedBy: null, reviewedBy: null, renewalOf: null, createdAt: nowIso(), updatedAt: nowIso() };
  ws.assessments.push(a); log(ws, me, 'Assessment started', 'assessment', a.id, { property: p.name });
  return a;
}

export const editable = a => ['Draft', 'Revision Required'].includes(a.status);
export function saveAssessment(ws, me, id, version, input) {
  if (!can(me, 'assessment.edit')) fail('Your role cannot edit assessments');
  const a = assessmentById(ws, me, id) || fail('Assessment not found');
  if (!editable(a)) fail('Submitted evidence is locked. Ask a reviewer to request a revision.');
  if (a.version !== version) fail('Someone else saved this assessment first. Reload to see their changes.');
  const data = normalizeAssessment({ ...a.data, ...input });
  const changed = diffPaths(a.data, data);
  if (!changed.length) return a;
  a.data = data; a.version += 1; a.updatedAt = nowIso();
  a.result = safeCalc(data).result;
  if (!a.contributors.some(c => c.userId === me.id && c.kind === 'edited')) a.contributors.push({ userId: me.id, kind: 'edited' });
  log(ws, me, 'Assessment saved', 'assessment', a.id, { fields: changed.slice(0, 20) });
  return a;
}

// Allowed moves. Separation of duties: anyone who created, edited, imported
// into, uploaded evidence to or submitted an assessment cannot review it.
export function transitionsFor(ws, me, a) {
  const out = [];
  if (!me) return out;
  if (editable(a) && can(me, 'assessment.edit')) out.push({ to: 'Submitted', label: a.status === 'Draft' ? 'Submit for review' : 'Resubmit' });
  if (a.status === 'Submitted' && can(me, 'assessment.review')) out.push({ to: 'Under Review', label: 'Start review', blocked: contributed(a, me.id) && 'You contributed to this assessment; a different person must review it.' });
  if (a.status === 'Under Review' && can(me, 'assessment.review')) {
    const reason = contributed(a, me.id) && 'You contributed to this assessment; a different person must review it.';
    out.push({ to: 'Approved', label: 'Approve', blocked: reason }, { to: 'Revision Required', label: 'Request revision', blocked: reason });
  }
  return out;
}
export function transition(ws, me, id, to, comment = '') {
  const a = assessmentById(ws, me, id) || fail('Assessment not found');
  const t = transitionsFor(ws, me, a).find(x => x.to === to) || fail(`Moving from ${a.status} to ${to} is not available to you`);
  if (t.blocked) fail(t.blocked);
  if (to === 'Submitted') {
    const errors = validateAssessment(a.data, documentsFor(ws, a.id), new Date());
    if (errors.length) fail(`Fix ${errors.length} item${errors.length > 1 ? 's' : ''} before submitting: ${errors[0].message}`);
    if (a.notes.some(n => !n.resolvedAt)) fail('Mark each reviewer note as addressed before resubmitting');
    a.submittedBy = me.id; if (!a.contributors.some(c => c.userId === me.id && c.kind === 'submitted')) a.contributors.push({ userId: me.id, kind: 'submitted' });
  }
  if (to === 'Revision Required' && !a.notes.some(n => !n.resolvedAt) && !comment.trim()) fail('Add at least one field note explaining what to correct');
  if (to === 'Revision Required' && comment.trim()) a.notes.push({ id: uid(), field: 'general', comment: comment.trim(), by: me.id, at: nowIso(), resolvedAt: null });
  if (to === 'Under Review' || to === 'Approved') a.reviewedBy = me.id;
  const from = a.status; a.status = to; a.version += 1; a.updatedAt = nowIso();
  if (to === 'Approved') {
    a.result = calculate(a.data);
    ws.counters.certificate = (ws.counters.certificate || 0) + 1;
    const c = { id: `cert-${uid().slice(0, 8)}`, orgId: a.orgId, assessmentId: a.id, propertyId: a.propertyId, internalNo: `BEP-${today().slice(0, 4)}-${String(ws.counters.certificate).padStart(5, '0')}`, status: 'Draft (Pending SANEDI)', sanediNo: '', issued: null, expires: null, issuerConfirmed: false, officialDocumentId: null, popiaSignoffBy: null, popiaSignoffAt: null, activatedBy: null, revokedReason: null, publicToken: uid().replace(/-/g, ''), snapshot: structuredClone(a.data), createdAt: nowIso(), version: 1 };
    ws.certificates.push(c); log(ws, me, 'Pending certificate created', 'certificate', c.id, { internalNo: c.internalNo });
  }
  log(ws, me, `Assessment moved ${from} → ${to}`, 'assessment', a.id, comment ? { comment } : null);
  return a;
}
export function addNote(ws, me, id, field, comment) {
  const a = assessmentById(ws, me, id) || fail('Assessment not found');
  if (!can(me, 'assessment.review') || a.status !== 'Under Review') fail('Field notes are added during review');
  if (contributed(a, me.id)) fail('You contributed to this assessment; a different person must review it.');
  if (!comment.trim()) fail('Write the note');
  a.notes.push({ id: uid(), field, comment: comment.trim(), by: me.id, at: nowIso(), resolvedAt: null });
  log(ws, me, 'Review note added', 'assessment', a.id, { field });
}
export function resolveNote(ws, me, id, noteId) {
  const a = assessmentById(ws, me, id) || fail('Assessment not found');
  if (!can(me, 'assessment.edit') || !editable(a)) fail('Notes are addressed while the assessment is open for revision');
  const n = a.notes.find(x => x.id === noteId) || fail('Note not found');
  n.resolvedAt = nowIso(); n.resolvedBy = me.id;
  log(ws, me, 'Review note addressed', 'assessment', a.id, { field: n.field });
}
export function renew(ws, me, id) {
  if (!can(me, 'assessment.edit')) fail('Your role cannot start renewals');
  const old = assessmentById(ws, me, id) || fail('Assessment not found');
  if (old.status !== 'Approved') fail('Only approved assessments can be renewed');
  if (ws.assessments.some(a => a.renewalOf === old.id)) fail('A renewal already exists for this assessment');
  if (ws.assessments.some(a => a.propertyId === old.propertyId && a.status !== 'Approved')) fail('This property already has an assessment in progress');
  const data = structuredClone(old.data);
  Object.assign(data, { months: blankMonths(), auditDate: '', auditReference: '', methodologyConfirmed: false, systems: data.systems.map(s => ({ ...s, status: 'Not assessed', notes: '' })) });
  const a = { id: `asmt-${uid().slice(0, 8)}`, orgId: old.orgId, propertyId: old.propertyId, status: 'Draft', version: 1, data, result: null, contributors: [{ userId: me.id, kind: 'created' }], notes: [], createdBy: me.id, submittedBy: null, reviewedBy: null, renewalOf: old.id, createdAt: nowIso(), updatedAt: nowIso() };
  ws.assessments.push(a); log(ws, me, 'Renewal started', 'assessment', a.id, { from: old.id });
  return a;
}

export function addDocument(ws, me, assessmentId, meta) {
  const a = assessmentById(ws, me, assessmentId) || fail('Assessment not found');
  if (!can(me, 'assessment.edit') || !editable(a)) fail('Evidence can only be added while the assessment is open');
  const d = { id: uid(), orgId: a.orgId, assessmentId, ...meta, uploadedBy: me.id, at: nowIso() };
  ws.documents.push(d);
  if (!a.contributors.some(c => c.userId === me.id && c.kind === 'evidence')) a.contributors.push({ userId: me.id, kind: 'evidence' });
  log(ws, me, 'Evidence uploaded', 'assessment', a.id, { kind: d.kind, filename: d.filename });
  return d;
}
export function removeDocument(ws, me, docId) {
  const d = ws.documents.find(x => x.id === docId && x.orgId === me.orgId) || fail('File not found');
  const a = assessmentById(ws, me, d.assessmentId);
  if (!a || !editable(a) || !can(me, 'assessment.edit')) fail('Submitted evidence is locked');
  ws.documents = ws.documents.filter(x => x.id !== docId);
  log(ws, me, 'Evidence removed', 'assessment', a.id, { filename: d.filename });
}

// ---------- Certificates ----------
export function activateCertificate(ws, me, id, input) {
  if (!ws.settings.issuanceEnabled) fail('Certificate activation is switched off for this workspace');
  if (!can(me, 'certificate.manage')) fail('Only a Compliance Officer or Admin can activate a certificate');
  const c = ws.certificates.find(x => x.id === id && x.orgId === me.orgId) || fail('Certificate not found');
  if (c.status !== 'Draft (Pending SANEDI)') fail('Only pending certificates can be activated');
  const a = ws.assessments.find(x => x.id === c.assessmentId);
  if (contributed(a, me.id)) fail('You contributed to this assessment; a different person must activate it');
  const sanedi = String(input.sanediNo || '').trim();
  if (!/^[A-Za-z0-9\-\/]{4,40}$/.test(sanedi)) fail('Enter the SANEDI number exactly as issued');
  if (ws.certificates.some(x => x.id !== c.id && x.sanediNo && x.sanediNo.toLowerCase() === sanedi.toLowerCase())) fail('This number cannot be used. Check it against the issued certificate.');
  if (!validDate(input.issued) || input.issued > today()) fail('Enter a valid issue date, not in the future');
  const max = anniversary(input.issued, 5);
  if (!validDate(input.expires) || input.expires <= input.issued || input.expires > max) fail(`Expiry must be after the issue date and no later than ${max}`);
  if (!input.officialDocumentId) fail('Attach the issued certificate PDF');
  if (!input.issuerConfirmed) fail('Confirm the certificate was issued by the authorised EPC professional');
  if (!c.popiaSignoffAt) fail('POPIA sign-off is required before activation');
  Object.assign(c, { sanediNo: sanedi, issued: input.issued, expires: input.expires, officialDocumentId: input.officialDocumentId, issuerConfirmed: true, status: 'Active', activatedBy: me.id, version: c.version + 1 });
  log(ws, me, 'Certificate activated', 'certificate', c.id, { internalNo: c.internalNo });
}
export function popiaSignoff(ws, me, id) {
  if (!can(me, 'certificate.manage')) fail('Only a Compliance Officer or Admin can sign off POPIA');
  const c = ws.certificates.find(x => x.id === id && x.orgId === me.orgId) || fail('Certificate not found');
  c.popiaSignoffBy = me.id; c.popiaSignoffAt = nowIso(); c.version += 1;
  log(ws, me, 'POPIA sign-off recorded', 'certificate', c.id, { internalNo: c.internalNo });
}
export function revokeCertificate(ws, me, id, reason) {
  if (!can(me, 'certificate.manage')) fail('Only a Compliance Officer or Admin can revoke');
  const c = ws.certificates.find(x => x.id === id && x.orgId === me.orgId) || fail('Certificate not found');
  if (!String(reason || '').trim()) fail('Record the reason for revocation');
  if (c.status === 'Revoked') fail('Already revoked');
  c.status = 'Revoked'; c.revokedReason = reason.trim(); c.revokedBy = me.id; c.version += 1;
  log(ws, me, 'Certificate revoked', 'certificate', c.id, { reason: c.revokedReason });
}

// ---------- Work queue: what each person has to do next ----------
export function workQueue(ws, me) {
  const items = [], as = visibleAssessments(ws, me), props = new Map(ws.properties.map(p => [p.id, p]));
  const name = a => props.get(a.propertyId)?.name || a.data.name;
  for (const a of as) {
    if (can(me, 'assessment.review') && ['Submitted', 'Under Review'].includes(a.status) && !contributed(a, me.id)) items.push({ lane: 'review', priority: 1, title: name(a), detail: a.status === 'Submitted' ? 'Submitted — ready to start review' : 'Review in progress', href: `#/assessment/${a.id}/review`, action: a.status === 'Submitted' ? 'Start review' : 'Continue review', at: a.updatedAt, status: a.status });
    if (can(me, 'assessment.edit') && a.status === 'Revision Required') items.push({ lane: 'fix', priority: 0, title: name(a), detail: `${a.notes.filter(n => !n.resolvedAt).length} reviewer note(s) to address`, href: `#/assessment/${a.id}/details`, action: 'Fix and resubmit', at: a.updatedAt, status: a.status });
    if (can(me, 'assessment.edit') && a.status === 'Draft') {
      const open = gateChecks(ws, a).filter(g => !g.ok).length;
      items.push({ lane: 'draft', priority: 2, title: name(a), detail: open ? `${open} of 6 gate checks outstanding` : 'Ready to submit', href: `#/assessment/${a.id}/${open ? 'details' : 'submit'}`, action: open ? 'Continue' : 'Submit', at: a.updatedAt, status: a.status, ready: !open });
    }
  }
  const visible = new Set(visibleProperties(ws, me).map(p => p.id));
  for (const c of ws.certificates.filter(c => c.orgId === me.orgId && visible.has(c.propertyId))) {
    const st = certStatus(c), p = props.get(c.propertyId);
    if (st === 'Draft (Pending SANEDI)' && can(me, 'certificate.manage')) items.push({ lane: 'certify', priority: 1, title: p?.name, detail: c.popiaSignoffAt ? 'Awaiting SANEDI number and issued PDF' : 'POPIA sign-off and SANEDI number outstanding', href: `#/register/${c.id}`, action: 'Record issue', at: c.createdAt, status: st, ref: c.internalNo });
    if (st === 'Active') { const d = daysUntil(c.expires); if (d != null && d <= 90) items.push({ lane: 'renew', priority: d <= 30 ? 0 : 2, title: p?.name, detail: `Expires in ${d} days`, href: `#/register/${c.id}`, action: 'Plan renewal', at: c.expires, status: st, ref: c.internalNo }); }
  }
  if (can(me, 'compliance.edit')) {
    const open = ws.compliance.filter(x => x.orgId === me.orgId && x.status !== 'Compliant' && x.status !== 'Not applicable');
    const byFw = Object.groupBy ? Object.groupBy(open, x => x.framework) : open.reduce((m, x) => ((m[x.framework] ||= []).push(x), m), {});
    for (const [fw, list] of Object.entries(byFw)) items.push({ lane: 'comply', priority: 3, title: fw, detail: `${list.length} checklist item(s) open`, href: `#/compliance/${encodeURIComponent(fw)}`, action: 'Update', at: null, status: 'Open' });
  }
  return items.sort((a, b) => a.priority - b.priority || String(b.at).localeCompare(String(a.at)));
}
export const LANES = {
  fix: { label: 'Revisions requested', tone: 'red' },
  review: { label: 'Awaiting independent review', tone: 'accent' },
  certify: { label: 'Certificates to record', tone: 'amber' },
  renew: { label: 'Renewals due', tone: 'amber' },
  draft: { label: 'Assessments in progress', tone: 'plain' },
  comply: { label: 'Compliance checklist', tone: 'plain' },
};
