import { html, icon, rand, num, one, mount, formData, toast } from '../util.js';
import { visibleAssessments, can, savings, projectedSavings, financialScenario, INITIATIVE_STATUSES, log, PROVINCES, BANDS } from '../domain.js';
import { sig, grade } from './properties.js';

export const title = () => 'Savings';
const state = { status: '', province: '', sel: null };
const prefs = JSON.parse(localStorage.getItem('epc-v2-scenario') || '{"years":10,"discount":10,"escalation":6}');
const tone = s => ({ Completed: 'ok', Approved: 'info', 'In progress': 'warn', Rejected: 'bad' }[s] || 'idle');

export function view({ ws, me }) {
  const as = visibleAssessments(ws, me), byId = new Map(as.map(a => [a.id, a]));
  const all = ws.initiatives.filter(i => i.orgId === me.orgId && byId.has(i.assessmentId));
  const list = all.filter(i => (!state.status || i.status === state.status) && (!state.province || byId.get(i.assessmentId).data.province === state.province));
  const live = list.filter(i => i.status !== 'Rejected');
  const t = live.reduce((s, i) => { const r = savings(i); return { zar: s.zar + r.zar, cost: s.cost + Number(i.cost), kwh: s.kwh + Number(i.kwh), co2: s.co2 + r.tonnes }; }, { zar: 0, cost: 0, kwh: 0, co2: 0 });
  const sel = all.find(i => i.id === state.sel);
  const eligible = as.filter(a => a.result);
  return html`<div class="page">
    <div class="page-head"><div><h1>Savings initiatives</h1><p class="sub">Energy-saving recommendations per assessment, with simple payback and scenario returns. Estimates, not measured results.</p></div>
      <div class="actions">${can(me, 'initiative.edit') && eligible.length ? html`<button class="btn primary" data-new>${icon('plus')}Add initiative</button>` : ''}</div></div>
    <div class="metrics">
      <div><small>Annual savings</small><b>${rand(t.zar)}</b></div><div><small>Investment</small><b>${rand(t.cost)}</b></div>
      <div><small>Energy saved</small><b>${num(t.kwh)} <span class="muted" style="font-size: 0.75rem">kWh/yr</span></b></div><div><small>CO₂ avoided</small><b>${one(t.co2)} <span class="muted" style="font-size: 0.75rem">t/yr</span></b></div>
    </div>
    <div class="split ${sel ? '' : 'closed'}">
      <section class="panel">
        <div class="toolbar">
          <select data-f="status" aria-label="Status"><option value="">All statuses</option>${INITIATIVE_STATUSES.map(s => html`<option ${state.status === s ? 'selected' : ''}>${s}</option>`)}</select>
          <select data-f="province" aria-label="Province"><option value="">All provinces</option>${PROVINCES.map(s => html`<option ${state.province === s ? 'selected' : ''}>${s}</option>`)}</select>
          <span class="meta">${list.length} of ${all.length} · totals exclude rejected</span>
        </div>
        <div class="table-wrap">${list.length ? html`<table class="table"><thead><tr><th>Initiative</th><th>Impact</th><th class="num">Saving / yr</th><th class="num">Investment</th><th class="num">Payback</th><th class="num">CO₂ t/yr</th><th>Rating now → target</th><th>Status</th></tr></thead><tbody>
          ${list.map(i => { const a = byId.get(i.assessmentId), r = savings(i); let proj = null; try { proj = projectedSavings(a.data, [i]); } catch {} return html`<tr data-sel="${i.id}" tabindex="0" aria-selected="${state.sel === i.id}">
            <td><div class="title-cell"><b>${i.title}</b><small>${a.data.name}</small></div></td><td><span class="tag ${i.impact === 'High' ? 'accent' : ''}">${i.impact}</span></td>
            <td class="num">${rand(r.zar)}</td><td class="num">${rand(i.cost)}</td><td class="num">${r.payback == null ? '—' : `${one(r.payback)} yrs`}</td><td class="num">${one(r.tonnes)}</td>
            <td>${proj ? html`<span style="display:inline-flex;gap:6px;align-items:center">${grade(proj.baselineGrade)}${icon('arrow')}${grade(proj.projectedGrade)}</span>` : html`<span class="muted">Needs 12 months</span>`}</td>
            <td>${can(me, 'initiative.edit') ? html`<select data-status="${i.id}" aria-label="Status of ${i.title}" style="height:28px;width:auto">${INITIATIVE_STATUSES.map(s => html`<option ${s === i.status ? 'selected' : ''}>${s}</option>`)}</select>` : sig(i.status, tone(i.status))}</td></tr>`; })}
        </tbody></table>` : html`<div class="empty">${icon('coins')}<b>No initiatives</b><span>Add recommendations to an assessment to estimate savings.</span></div>`}</div>
      </section>
      ${sel ? scenario(byId.get(sel.assessmentId), sel) : ''}
    </div></div>`;
}

function scenario(a, i) {
  let f = null, err = null;
  try { f = financialScenario(i, { ...prefs, maintenance: i.maintenance || 0 }); } catch (e) { err = e.message; }
  const max = f ? Math.max(...f.flows.map(Math.abs)) : 1;
  return html`<aside class="panel record"><div class="record-head"><div style="display:flex;gap:8px"><div style="flex:1"><span class="ref">${a.data.name}</span><h2>${i.title}</h2></div><button class="btn ghost sm" data-close aria-label="Close">${icon('x')}</button></div></div>
    <div class="panel-body" style="display:grid;gap:16px">
      <div class="grid" style="--cols:1">
        ${[['years', 'Horizon', 1, 25, 1, 'years'], ['discount', 'Discount rate', 0, 20, 0.5, '%'], ['escalation', 'Tariff escalation', 0, 20, 0.5, '% per year']].map(([k, l, min, max, step, unit]) => html`<label class="slider-row"><span class="field" style="display:block"><span>${l}</span></span><output>${prefs[k]} ${unit}</output><input type="range" min="${min}" max="${max}" step="${step}" value="${prefs[k]}" data-pref="${k}"></label>`)}
      </div>
      ${err ? html`<div class="callout bad">${icon('alert')}<span>${err}</span></div>` : html`
        <dl class="kv"><dt>Net present value</dt><dd class="money" style="color:${f.npv >= 0 ? 'var(--ok)' : 'var(--bad)'}">${rand(f.npv)}</dd><dt>Internal rate of return</dt><dd>${f.irr == null ? '—' : `${one(f.irr)}%`}</dd><dt>Payback with escalation</dt><dd>${f.escalatingPayback == null ? 'Not within horizon' : `${one(f.escalatingPayback)} years`}</dd><dt>Discounted payback</dt><dd>${f.discountedPayback == null ? 'Not within horizon' : `${one(f.discountedPayback)} years`}</dd></dl>
        <div><p class="section-title">Annual cash flow, years 0–${f.years}</p><div class="cashflow" role="img" aria-label="Cash flow by year">${f.flows.map((v, y) => html`<span title="Year ${y}: ${rand(v)}"><i class="${v < 0 ? 'neg' : 'pos'}" style="height:${Math.abs(v) / max * 50}%"></i></span>`)}</div></div>`}
      <p class="muted" style="font-size: 0.75rem">Nominal year-end cash flows. Investment at year 0, savings from year 1 at the recorded tariff, escalating from year 2. No financing, tax, residual value or carbon revenue. Scenario settings are saved in this browser only.</p>
    </div></aside>`;
}

export function bind(main, { ws, me, act, render }) {
  main.querySelectorAll('[data-f]').forEach(s => s.onchange = () => { state[s.dataset.f] = s.value; render(); });
  main.querySelectorAll('tr[data-sel]').forEach(tr => { const pick = e => { if (e.target.closest('select')) return; state.sel = tr.dataset.sel; render(); }; tr.onclick = pick; tr.onkeydown = e => e.key === 'Enter' && pick(e); });
  main.querySelector('[data-close]')?.addEventListener('click', () => { state.sel = null; render(); });
  main.querySelectorAll('[data-pref]').forEach(r => r.oninput = () => { prefs[r.dataset.pref] = Number(r.value); localStorage.setItem('epc-v2-scenario', JSON.stringify(prefs)); render(); main.querySelector(`[data-pref="${r.dataset.pref}"]`)?.focus(); });
  main.querySelectorAll('[data-status]').forEach(s => s.onchange = () => act((ws, me) => { const i = ws.initiatives.find(x => x.id === s.dataset.status && x.orgId === me.orgId); if (!i) throw new Error('Initiative not found'); const from = i.status; i.status = s.value; i.version += 1; log(ws, me, `Initiative ${from} → ${s.value}`, 'initiative', i.id, { title: i.title }); }, 'Status updated'));
  main.querySelector('[data-new]')?.addEventListener('click', () => {
    const d = document.createElement('dialog'); document.body.append(d);
    const as = visibleAssessments(ws, me).filter(a => a.result);
    mount(d, html`<form data-init><div class="d-head"><h2>Add savings initiative</h2></div><div class="d-body"><div class="grid">
      <label class="field" style="grid-column:span 2"><span>Assessment</span><select name="assessmentId">${as.map(a => html`<option value="${a.id}">${a.data.name} — ${a.status}</option>`)}</select></label>
      <label class="field" style="grid-column:span 2"><span>Initiative</span><input name="title" required placeholder="e.g. LED lighting upgrade"></label>
      <label class="field"><span>Impact</span><select name="impact"><option>Low</option><option selected>Medium</option><option>High</option></select></label>
      <label class="field"><span>Status</span><select name="status">${INITIATIVE_STATUSES.map(s => html`<option>${s}</option>`)}</select></label>
      <label class="field"><span>Energy saved kWh/yr</span><input name="kwh" type="number" min="0" step="any" required></label>
      <label class="field"><span>Tariff R/kWh</span><input name="tariff" type="number" min="0" step="0.01" value="2.85" required></label>
      <label class="field"><span>Investment R</span><input name="cost" type="number" min="0" step="any" required></label>
      <label class="field"><span>Maintenance R/yr</span><input name="maintenance" type="number" min="0" step="any" value="0"></label>
      <label class="field" style="grid-column:span 2"><span>Emission factor kgCO₂e/kWh</span><input name="emission" type="number" min="0" step="0.01" value="0.9" required><small>Record the factor's source and year in your methodology.</small></label>
    </div></div><div class="d-foot"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">Add initiative</button></div></form>`);
    d.querySelector('[data-x]').onclick = () => d.close(); d.addEventListener('close', () => d.remove());
    d.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault(); const f = formData(e.target);
      const item = { title: f.title.trim(), impact: f.impact, status: f.status, assessmentId: f.assessmentId, ...Object.fromEntries(['kwh', 'tariff', 'cost', 'emission', 'maintenance'].map(k => [k, Number(f[k])])) };
      if (['kwh', 'tariff', 'cost', 'emission', 'maintenance'].some(k => !Number.isFinite(item[k]) || item[k] < 0)) return toast('Enter non-negative numbers', 'error');
      const ok = await act((ws, me) => { if (!can(me, 'initiative.edit')) throw new Error('Your role cannot add initiatives'); const i = { id: `init-${crypto.randomUUID().slice(0, 8)}`, orgId: me.orgId, version: 1, createdBy: me.id, createdAt: new Date().toISOString(), ...item }; ws.initiatives.push(i); log(ws, me, 'Initiative added', 'initiative', i.id, { title: i.title }); return i; }, 'Initiative added');
      if (ok) d.close();
    });
    d.showModal();
  });
}
