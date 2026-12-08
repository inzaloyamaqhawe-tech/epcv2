import { html, icon, initials, toast } from '../util.js';

// Sample workspace sign-in: pick a person to see the system through their role.
// The production build would use email + password or Microsoft sign-in instead.
export function view({ ws }) {
  const people = ws.users.filter(u => ws.memberships.some(m => m.userId === u.id && m.active));
  const roleOf = u => ws.memberships.filter(m => m.userId === u.id && m.active);
  return html`
  <div class="signin">
    <section class="art">
      <img class="brand-full" src="brand/bolide-logo.png" alt="Bolide">
      <h1>Energy performance, assessed, reviewed and on record.</h1>
      <p>One workspace for assessors, independent reviewers and compliance officers — from twelve months of metered data to a registered EPC.</p>
      <div class="flow" aria-label="Workflow"><span>Draft</span><i>→</i><span>Submitted</span><i>→</i><span>Under review</span><i>→</i><span>Approved</span><i>→</i><span>Pending SANEDI</span><i>→</i><span>Active</span></div>
    </section>
    <section class="form-side">
      <div>
        <p class="section-title">Sample workspace</p>
        <h2>Choose who you are signing in as</h2>
        <p class="muted" style="margin-top:6px">Each person sees only what their role and access allow. Records are kept in this browser only.</p>
      </div>
      <div class="people">
        ${people.map(u => html`<button class="person" data-user="${u.id}"><span class="avatar">${initials(u.name)}</span><span><b>${u.name}</b><small>${roleOf(u).map(m => `${m.role}${m.scope === 'properties' ? ' (selected properties)' : ''}`).join(' · ')}${roleOf(u).length > 1 ? ` · ${roleOf(u).length} organisations` : ''}</small></span><span class="arrow">${icon('arrow')}</span></button>`)}
      </div>
    </section>
  </div>`;
}
export function bind(root, { store }) {
  root.querySelectorAll('[data-user]').forEach(b => b.addEventListener('click', async () => {
    const id = b.dataset.user;
    await store.commit(w => { w.session.userId = id; const m = w.memberships.find(x => x.userId === id && x.active && x.orgId === w.session.orgId) || w.memberships.find(x => x.userId === id && x.active); w.session.orgId = m.orgId; });
    toast('Signed in');
    location.hash = '#/overview';
  }));
}
