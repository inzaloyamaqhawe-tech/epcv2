import { html, icon, num, one, date } from '../util.js';
import { visibleProperties } from '../domain.js';

export const title = () => 'Solar';

export function view({ ws, me }) {
  const visible = new Set(visibleProperties(ws, me).map(p => p.id));
  const sites = ws.solarSites.filter(s => visible.has(s.propertyId));
  const withPeriod = sites.filter(s => s.generation != null);
  const gen = withPeriod.reduce((t, s) => t + s.generation, 0), cons = withPeriod.reduce((t, s) => t + s.consumption, 0);
  return html`<div class="page">
    <div class="page-head"><div><h1>Solar performance</h1><p class="sub">Monitored PV sites linked to properties. Generation feeds the energy ledger as total generation, with exports recorded separately.</p></div></div>
    ${sites.length ? html`
    <div class="metrics"><div><small>Sites</small><b>${sites.length}</b></div><div><small>Installed capacity</small><b>${num(sites.reduce((t, s) => t + (s.capacityKwp || 0), 0), 1)} <span class="muted" style="font-size: 0.75rem">kWp</span></b></div><div><small>Generated (period)</small><b>${num(gen / 1000, 1)} <span class="muted" style="font-size: 0.75rem">MWh</span></b></div><div><small>Solar share of use</small><b>${cons ? one(gen / cons * 100) : '—'}%</b></div></div>
    <div class="solar-grid">${sites.map(s => html`<article class="panel">
      <div class="panel-head"><div><h2>${s.name}</h2><span class="sub">${s.province} · ${s.manufacturer}${s.capacityKwp ? ` · ${num(s.capacityKwp, 1)} kWp` : ''}</span></div><div class="actions"><a class="btn ghost sm" href="#/properties/${s.propertyId}" aria-label="Open property">${icon('arrow')}</a></div></div>
      <div class="panel-body" style="display:grid;gap:12px">
        ${s.generation != null ? html`
          <div class="facts" style="display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;font-size: 0.7812rem">
            <div><span class="muted">Generated</span><br><b>${num(s.generation)} kWh</b></div><div><span class="muted">Consumption</span><br><b>${num(s.consumption)} kWh</b></div>
            <div><span class="muted">Grid import</span><br><b>${num(s.gridImport)} kWh</b></div><div><span class="muted">Exported</span><br><b>${num(s.gridExport)} kWh</b></div>
          </div>
          <div><div class="flowbar" title="Share of consumption met by solar"><i class="s" style="width:${s.selfSufficiencyPercent}%"></i><i class="g" style="width:${100 - s.selfSufficiencyPercent}%"></i></div>
          <div style="display:flex;justify-content:space-between;font-size: 0.75rem;margin-top:5px" class="muted"><span>Solar ${one(s.selfSufficiencyPercent)}% of use</span><span>${one(s.selfConsumptionPercent)}% self-consumed</span></div></div>
          <p class="muted" style="font-size: 0.75rem">${date(s.periodStart)} – ${date(s.periodEnd)} · ${s.days} days</p>`
        : html`<p class="muted" style="font-size: 0.8125rem">Live snapshot only: ${num(s.snapshot.solarW / 1000, 1)} kW solar, ${num(s.snapshot.loadW / 1000, 1)} kW load at ${s.snapshot.at}. No period totals yet.</p>`}
        <p class="muted" style="font-size: 0.7188rem">${s.source}</p>
      </div></article>`)}</div>`
    : html`<div class="panel empty">${icon('sun')}<b>No solar sites in your access</b></div>`}
  </div>`;
}
