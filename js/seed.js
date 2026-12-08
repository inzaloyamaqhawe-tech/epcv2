// Sample workspace. Uses the same seven sample buildings, three initiatives,
// pending certificates and example solar sites as the v1 site, generated with
// the same calculation engine. All names and figures are illustrative.
import { SYSTEMS } from '../shared/engine/normalization.js';
import { calculate, savings } from '../shared/engine/scoringEngine.js';
import { beamSites } from '../shared/beam-sites.example.js';

const SAMPLES = [
  ['Rosebank Office Park', 108, 'Approved', 'Gauteng', 'City of Johannesburg'],
  ['Umhlanga Business Centre', 176, 'Under Review', 'KwaZulu-Natal', 'eThekwini'],
  ['Cape Town Learning Hub', 54, 'Approved', 'Western Cape', 'City of Cape Town'],
  ['Sandton Civic Offices', 248, 'Draft', 'Gauteng', 'City of Johannesburg'],
  ['Bloemfontein Campus', 310, 'Revision Required', 'Free State', 'Mangaung'],
  ['Gqeberha Assembly Hall', 365, 'Submitted', 'Eastern Cape', 'Nelson Mandela Bay'],
  ['Mbombela Administration', 72, 'Draft', 'Mpumalanga', 'City of Mbombela'],
];

export const FRAMEWORKS = {
  'POPIA': ['Responsible party and information officer recorded', 'Purpose and lawful basis documented for client data', 'Operator agreements in place with hosting and email providers', 'Retention and deletion periods approved', 'Cross-border transfers assessed (section 72)'],
  'ISO 50001': ['Energy policy approved', 'Energy baseline and indicators defined', 'Metering and monitoring plan in place', 'Management review completed this year'],
  'SANS 10400-XA': ['Occupancy and energy zone confirmed per building', 'Licensed reference values checked by a professional', 'Twelve-month measured energy data on file', 'Technical observations recorded for XA sections'],
  'National Building Regulations': ['Building plans approved and on file', 'Occupancy certificate on file', 'Major renovations recorded with dates'],
};

function months(eui, nfa) {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 12 + i);
    // A gentle seasonal profile keeps the annual total equal to eui × nfa.
    const weight = 1 + 0.12 * Math.cos((d.getUTCMonth() - 0) / 12 * 2 * Math.PI);
    return { month: d.toISOString().slice(0, 7), grid: Math.round(eui * nfa / 12 * weight), solar: 0, export: 0, diesel: 0, lpg: 0, other: 0, excluded: 0 };
  });
}

export async function seedWorkspace() {
  const at = new Date().toISOString(), today = at.slice(0, 10);
  const plus = d => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
  const main = 'org-bolide', client = 'org-client';
  const users = [
    ['u-admin', 'Workspace Admin', 'admin@example.invalid'],
    ['u-assessor', 'Example Assessor', 'assessor@example.invalid', 'Awaiting verification'],
    ['u-reviewer', 'Example Reviewer', 'reviewer@example.invalid'],
    ['u-compliance', 'Compliance Officer', 'compliance@example.invalid'],
    ['u-energy', 'Energy Manager', 'energy@example.invalid'],
    ['u-owner', 'Property Owner', 'owner@example.invalid'],
    ['u-auditor', 'External Auditor', 'auditor@example.invalid'],
  ].map(([id, name, email, professionalNo = '']) => ({ id, name, email, professionalNo, active: true }));
  const memberships = [
    ['u-admin', main, 'Admin'], ['u-assessor', main, 'Assessor'], ['u-reviewer', main, 'Reviewer'],
    ['u-compliance', main, 'Compliance Officer'], ['u-energy', main, 'Energy Manager'],
    ['u-owner', main, 'Property Owner', 'properties'], ['u-auditor', main, 'Reviewer', 'properties'],
    ['u-admin', client, 'Admin'], ['u-assessor', client, 'Assessor'], ['u-auditor', client, 'Reviewer', 'properties'],
  ].map(([userId, orgId, role, scope = 'organisation']) => ({ userId, orgId, role, scope, active: true, at }));

  const properties = [], assessments = [], documents = [], certificates = [], files = [];
  SAMPLES.forEach(([name, eui, status, province, municipality], i) => {
    const nfa = 2800 + i * 650, id = `PROP-${1001 + i}`;
    properties.push({ id, orgId: main, ref: id, name, address: `${12 + i * 7} Business Avenue, ${province}`, province, municipality, erf: `ERF-${1001 + i}`, eskomAccount: '', occupancy: 'G1', subtype: 'officepark', ownership: 'Private', zone: String(i + 1), nfa, gfa: Math.round(nfa * 1.15), version: 1, createdAt: at, updatedAt: at });
    const data = {
      name, address: `${12 + i * 7} Business Avenue, ${province}`, province, municipality, erf: `ERF-${1001 + i}`, eskomAccount: '', sourceReference: id,
      occupancy: 'G1', subtype: 'officepark', ownership: 'Private', nfa, gfa: Math.round(nfa * 1.15), vacancyAreaMonths: 0, zone: String(i + 1),
      operationalYears: 5, majorRenovation: false, benchmark: 200, benchmarkSource: 'Portfolio reference · awaiting professional confirmation', methodologyConfirmed: true,
      dieselFactor: 0, lpgFactor: 0, factorSource: 'No fuel consumption recorded', professional: 'Example Assessor', professionalNumber: 'Awaiting verification',
      auditBody: 'Bolide', auditReference: `AUD-${1001 + i}`, auditDate: months(eui, nfa).at(-1).month + '-15', exclusionNotes: 'No excluded consumption recorded',
      months: months(eui, nfa), systems: SYSTEMS.map((title, x) => ({ code: `XA${x + 1}`, title, status: status === 'Draft' && x > 5 ? 'Not assessed' : 'Verified', notes: status === 'Draft' && x > 5 ? '' : 'Site observation recorded for review.' })),
    };
    const a = { id: `asmt-${1001 + i}`, orgId: main, propertyId: id, status, version: 1, data, contributors: [{ userId: 'u-assessor', kind: 'created' }], notes: [], createdBy: 'u-assessor', submittedBy: null, reviewedBy: null, renewalOf: null, createdAt: at, updatedAt: at };
    if (status !== 'Draft') a.submittedBy = 'u-assessor';
    if (['Approved', 'Revision Required'].includes(status)) a.reviewedBy = 'u-reviewer';
    if (status === 'Under Review') a.reviewedBy = 'u-reviewer';
    if (status === 'Revision Required') a.notes.push({ id: crypto.randomUUID(), field: 'months', comment: 'Please reconcile the monthly meter readings with the utility invoices.', by: 'u-reviewer', at, resolvedAt: null });
    if (status !== 'Draft') for (const kind of ['Utility bills', 'Building plans', 'Site audit']) {
      const docId = crypto.randomUUID(), blob = new Blob([`Sample placeholder for ${kind} — ${name}. Replace with real evidence.`], { type: 'text/plain' });
      documents.push({ id: docId, orgId: main, assessmentId: a.id, kind, filename: `${kind.toLowerCase().replace(/ /g, '-')}-sample.txt`, mime: 'text/plain', size: blob.size, uploadedBy: 'u-assessor', at, sample: true });
      files.push([docId, blob]);
    }
    assessments.push(a);
  });
  assessments.filter(a => a.status === 'Approved').forEach((a, i) => certificates.push({
    id: `cert-${i + 1}`, orgId: main, assessmentId: a.id, propertyId: a.propertyId, internalNo: `BEP-${today.slice(0, 4)}-${String(i + 1).padStart(5, '0')}`,
    status: 'Draft (Pending SANEDI)', sanediNo: '', issued: null, expires: null, issuerConfirmed: false, officialDocumentId: null,
    popiaSignoffBy: null, popiaSignoffAt: null, activatedBy: null, revokedReason: null, publicToken: crypto.randomUUID().replace(/-/g, ''), snapshot: structuredClone(a.data), createdAt: at, version: 1,
  }));

  // Solar example sites become property profiles, as in v1.
  for (const s of beamSites) properties.push({ id: s.propertyId, orgId: main, ref: s.propertyId, name: s.name, address: s.location, province: s.province, municipality: '', erf: '', eskomAccount: '', occupancy: '', subtype: '', ownership: '', zone: '', nfa: null, gfa: null, version: 1, createdAt: at, updatedAt: at });

  // A second client organisation shows one person working across clients with one login.
  properties.push({ id: 'PROP-2001', orgId: client, ref: 'RET-001', name: 'Example Retail Centre', address: '5 Market Street, Western Cape', province: 'Western Cape', municipality: 'City of Cape Town', erf: 'ERF-2001', eskomAccount: '', occupancy: 'G1', subtype: 'multistorey', ownership: 'Private', zone: '4', nfa: 5200, gfa: 6100, version: 1, createdAt: at, updatedAt: at });
  const retail = structuredClone(assessments[3].data);
  Object.assign(retail, { name: 'Example Retail Centre', address: '5 Market Street, Western Cape', province: 'Western Cape', municipality: 'City of Cape Town', erf: 'ERF-2001', sourceReference: 'RET-001', subtype: 'multistorey', zone: '4', nfa: 5200, gfa: 6100, auditReference: 'AUD-2001', months: months(132, 5200) });
  assessments.push({ id: 'asmt-2001', orgId: client, propertyId: 'PROP-2001', status: 'Draft', version: 1, data: retail, contributors: [{ userId: 'u-assessor', kind: 'created' }], notes: [], createdBy: 'u-assessor', submittedBy: null, reviewedBy: null, renewalOf: null, createdAt: at, updatedAt: at });

  const initiatives = assessments.slice(0, 3).map((a, i) => {
    const item = { id: `init-${i + 1}`, orgId: main, assessmentId: a.id, title: ['LED lighting upgrade', 'HVAC variable speed drives', 'Rooftop solar PV'][i], impact: ['Medium', 'High', 'High'][i], status: ['Proposed', 'In progress', 'Approved'][i], kwh: [24000, 46000, 78000][i], tariff: 2.85, cost: [180000, 420000, 860000][i], emission: 0.9, maintenance: 0, version: 1, createdBy: 'u-assessor', createdAt: at };
    return { ...item, result: savings(item) };
  });

  const compliance = [];
  for (const org of [main, client]) for (const [framework, items] of Object.entries(FRAMEWORKS)) items.forEach((item, i) =>
    compliance.push({ id: `${org}-${framework}-${i}`, orgId: org, framework, item, status: org === main && i < 2 ? 'Compliant' : org === main && i === 2 ? 'In progress' : 'Not started', notes: '', version: 1, updatedBy: null, updatedAt: null }));

  const grants = [
    { orgId: main, propertyId: 'PROP-1001', userId: 'u-owner', expires: null, grantedBy: 'u-admin', at },
    { orgId: main, propertyId: 'PROP-1003', userId: 'u-owner', expires: null, grantedBy: 'u-admin', at },
    { orgId: main, propertyId: 'PROP-1002', userId: 'u-auditor', expires: plus(30), grantedBy: 'u-admin', at },
    { orgId: client, propertyId: 'PROP-2001', userId: 'u-auditor', expires: plus(60), grantedBy: 'u-admin', at },
  ];

  for (const a of assessments) { try { a.result = calculate(a.data); } catch { a.result = null; } }

  return {
    schema: 2, revision: 1, createdAt: at,
    orgs: [{ id: main, name: 'Bolide sample portfolio' }, { id: client, name: 'Example Retail Group (client)' }],
    users, memberships, grants, invitations: [], properties, assessments, documents, certificates, initiatives, compliance,
    solarSites: beamSites, reminders: [],
    audit: [{ id: 1, orgId: main, userId: 'u-admin', action: 'Workspace created with sample data', entity: 'workspace', entityId: null, detail: null, at }],
    counters: { certificate: certificates.length, audit: 1 },
    session: { userId: 'u-assessor', orgId: main },
    settings: { issuanceEnabled: true },
    files,
  };
}
