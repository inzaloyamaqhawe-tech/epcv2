// File-first intake: CSV or XLSX → headers/rows → mapped, validated preview.
// Validation rules are the shared v1 import rules.
import { buildImportPreview, inferMapping, IMPORT_FIELDS, importTemplate } from '../shared/engine/importRules.js';
import { html, icon, mount, download, toast } from './util.js';
export { importTemplate };

const MAX_BYTES = 5 * 1024 * 1024, MAX_ROWS = 5000;

export function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  const delimiter = [',', ';', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const clean = rows.filter(r => r.some(v => String(v).trim() !== ''));
  if (!clean.length) throw new Error('The file has no rows');
  return toTable(clean);
}
function toTable(matrix) {
  const seen = {};
  const headers = matrix[0].map((h, i) => { let n = String(h || `Column ${i + 1}`).trim() || `Column ${i + 1}`; if (seen[n]) n = `${n} (${++seen[n]})`; else seen[n] = 1; return n; });
  const rows = matrix.slice(1).map(r => headers.map((_, i) => String(r[i] ?? '').trim()));
  if (rows.length > MAX_ROWS) throw new Error(`Maximum ${MAX_ROWS} rows per file`);
  return { headers, rows };
}
async function parseXlsx(buffer) {
  if (!globalThis.ExcelJS) await new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = new URL('../vendor/exceljs.min.js', import.meta.url); s.onload = resolve; s.onerror = () => reject(new Error('Could not load the Excel reader')); document.head.append(s); });
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buffer);
  const sheet = wb.worksheets[0]; if (!sheet) throw new Error('The workbook has no sheets');
  const matrix = [];
  sheet.eachRow({ includeEmpty: false }, row => {
    const vals = [];
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      const v = cell.value;
      if (v && typeof v === 'object' && ('formula' in v || 'sharedFormula' in v)) throw new Error(`Cell ${cell.address} contains a formula. Save values only (Paste Special → Values) and upload again.`);
      vals[col - 1] = v instanceof Date ? v.toISOString().slice(0, 7) : v && typeof v === 'object' && 'text' in v ? v.text : v ?? '';
    });
    matrix.push(vals);
  });
  if (!matrix.length) throw new Error('The first sheet is empty');
  return toTable(matrix);
}
export async function readFile(file) {
  if (file.size > MAX_BYTES) throw new Error('Files are limited to 5 MB');
  if (/\.xls$/i.test(file.name)) throw new Error('Legacy .xls files are not supported. Save as .xlsx or CSV.');
  if (/\.xlsx$/i.test(file.name)) return parseXlsx(await file.arrayBuffer());
  if (/\.(csv|txt|tsv)$/i.test(file.name)) return parseCsv(await file.text());
  throw new Error('Choose a CSV or .xlsx file');
}

const LABELS = { name: 'Property name', address: 'Physical address', province: 'Province', municipality: 'Municipality', erf: 'Erf number', sourceReference: 'Legacy reference', occupancy: 'Occupancy class', subtype: 'Subtype', ownership: 'State / private', zone: 'Energy zone', gfa: 'Gross floor area m²', nfa: 'Net floor area m²', vacancyAreaMonths: 'Vacant area × months', operationalYears: 'Years in operation', benchmark: 'Reference intensity', benchmarkSource: 'Benchmark source', dieselFactor: 'Diesel kWh/L', lpgFactor: 'LPG kWh/kg', factorSource: 'Fuel factor source', month: 'Month (YYYY-MM)', grid: 'Grid kWh', solar: 'Solar generated kWh', export: 'Solar exported kWh', diesel: 'Diesel litres', lpg: 'LPG kg', other: 'Other kWh', excluded: 'Excluded kWh', dieselOpening: 'Diesel opening L', dieselPurchases: 'Diesel purchases L', dieselClosing: 'Diesel closing L', lpgOpening: 'LPG opening kg', lpgPurchases: 'LPG purchases kg', lpgClosing: 'LPG closing kg' };

// Three-step dialog: choose file → map columns → review and commit.
export function openImportDialog({ type, existing = [], onCommit, title }) {
  const d = document.createElement('dialog'); d.className = 'wide';
  document.body.append(d);
  let table = null, mapping = {}, preview = null, filename = '';
  const close = () => d.close();
  d.addEventListener('close', () => d.remove());
  const draw = step => {
    mount(d, html`<div class="d-head"><div><p class="section-title" style="margin:0 0 4px">Step ${step} of 3</p><h2>${title}</h2></div><button class="btn ghost sm x" data-close aria-label="Close">${icon('x')}</button></div>
    <div class="d-body">${step === 1 ? html`
      <p class="muted">Upload an export from the client's existing system, or fill in our template in Excel. Nothing is saved until you confirm the preview.</p>
      <label class="drop" id="drop">${icon('upload')}<b>Drop a CSV or .xlsx file here</b><span>or click to choose · up to 5 MB · values only, no formulas</span><input type="file" accept=".csv,.xlsx,.txt" class="sr-only" id="file"></label>
      <div><button class="btn sm" data-template>${icon('download')}Download CSV template</button></div>`
    : step === 2 ? html`
      <p class="muted">${filename} · ${table.rows.length} rows. Columns were matched automatically where the names were recognised. Check each one.</p>
      <div class="grid" style="--cols:3">${IMPORT_FIELDS[type].map(f => html`<label class="field"><span>${LABELS[f] || f}</span><select data-map="${f}"><option value="">Not in file</option>${table.headers.map(h => html`<option ${mapping[f] === h ? 'selected' : ''}>${h}</option>`)}</select></label>`)}</div>`
    : html`
      <div class="metrics" style="grid-template-columns:repeat(3,1fr);margin:0"><div><small>Rows</small><b>${preview.total}</b></div><div><small>Ready</small><b style="color:var(--ok)">${preview.valid}</b></div><div><small>Rejected</small><b style="color:${preview.errors ? 'var(--bad)' : 'inherit'}">${preview.errors}</b></div></div>
      <div class="table-wrap panel" style="max-height:340px"><table class="table"><thead><tr><th>Row</th><th>Record</th><th>Result</th></tr></thead><tbody>
        ${preview.rows.map(r => html`<tr><td class="mono">${r.row}</td><td>${r.label || '—'}</td><td style="white-space:normal;padding:6px 12px">${r.errors.length ? html`<span class="sig bad">${r.errors.join('; ')}</span>` : html`<span class="sig ok">Ready</span>${r.warnings.length ? html`<div class="muted" style="font-size: 0.75rem">${r.warnings.join(' ')}</div>` : ''}`}</td></tr>`)}
      </tbody></table></div>
      ${preview.errors ? html`<div class="callout warn">${icon('alert')}<span>Rejected rows are skipped. Fix them in the file and import again; ready rows can be imported now.</span></div>` : ''}`}
    </div>
    <div class="d-foot">${step > 1 ? html`<button class="btn" data-back>${icon('back')}Back</button>` : ''}<span style="flex:1"></span><button class="btn" data-close>Cancel</button>
      ${step === 2 ? html`<button class="btn primary" data-preview>Validate rows${icon('arrow')}</button>` : ''}
      ${step === 3 ? html`<button class="btn primary" data-commit ${preview.valid ? '' : 'disabled'}>Import ${preview.valid} ${type === 'energy' ? 'month' : 'propert'}${preview.valid === 1 ? (type === 'energy' ? '' : 'y') : (type === 'energy' ? 's' : 'ies')}</button>` : ''}</div>`);
    d.querySelectorAll('[data-close]').forEach(b => b.onclick = close);
    d.querySelector('[data-back]')?.addEventListener('click', () => draw(step - 1));
    d.querySelector('[data-template]')?.addEventListener('click', () => download(`bolide-${type}-template.csv`, importTemplate(type), 'text/csv'));
    const input = d.querySelector('#file'), drop = d.querySelector('#drop');
    const take = async file => { try { table = await readFile(file); filename = file.name; mapping = inferMapping(table.headers, type); draw(2); } catch (e) { toast(e.message, 'error'); } };
    input?.addEventListener('change', () => input.files[0] && take(input.files[0]));
    drop?.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop?.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop?.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); e.dataTransfer.files[0] && take(e.dataTransfer.files[0]); });
    d.querySelector('[data-preview]')?.addEventListener('click', () => {
      d.querySelectorAll('[data-map]').forEach(s => mapping[s.dataset.map] = s.value);
      try { preview = buildImportPreview(table, type, mapping, existing); draw(3); } catch (e) { toast(e.message, 'error'); }
    });
    d.querySelector('[data-commit]')?.addEventListener('click', async () => { const ok = await onCommit(preview.rows.filter(r => !r.errors.length).map(r => r.value), filename); if (ok !== false) close(); });
  };
  draw(1); d.showModal();
}
