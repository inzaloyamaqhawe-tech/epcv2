import {reportingPeriodIssues} from './scoringEngine.js';

const stamp=a=>a.updatedAt||a.createdAt||a.auditDate||a.months?.at(-1)?.month||'';
export const propertyKey=a=>a.propertyId||a.id;
export function propertyRecords(data){
  const map=new Map();
  const ensure=(id,value={})=>{if(!map.has(id))map.set(id,{...value,id,propertyId:id,assessments:[],solarSites:[]});return map.get(id);};
  for(const a of data.assessments||[]){const id=propertyKey(a);if(!id)continue;ensure(id,a).assessments.push(a);}
  for(const site of data.solarSites||[]){const id=site.propertyId||site.id;ensure(id,{name:site.name,address:site.location,province:site.province||''}).solarSites.push(site);}
  for(const saved of data.properties||[]){const id=propertyKey(saved);if(!id)continue;Object.assign(ensure(id),saved,{id,propertyId:id,profileVersion:saved.version||0});}
  return [...map.values()].map(p=>{
    p.assessments.sort((a,b)=>stamp(b).localeCompare(stamp(a)));
    p.latestAssessment=p.assessments[0]||null;
    // Current assessment inputs take precedence once a draft exists. A renewal
    // remains part of the same property and cannot inherit the old result.
    const a=p.latestAssessment;
    if(a)for(const key of ['name','address','province','municipality','erf','nfa','gfa','occupancy','zone','ownership','benchmark','benchmarkSource','methodologyConfirmed'])p[key]=a[key];
    p.result=a?.result||null;p.status=a?.status||'Profile started';return p;
  });
}
export function ratedProperties(data,today=new Date()){
  return propertyRecords(data).filter(p=>{const a=p.latestAssessment,r=a?.result;return a&&!reportingPeriodIssues(a,today).length&&a.methodologyConfirmed&&a.benchmarkSource?.trim()&&Number(a.benchmark)>0&&r?.grade&&Number.isFinite(r.net)&&Number.isFinite(r.assessedArea)&&r.assessedArea>0;});
}
export function readiness(p,documents=[],today=new Date()){
  const a=p.latestAssessment,fields=a||p;
  const latestDocs=documents.filter(d=>a&&d.assessmentId===a.id);
  return [
    ['Building details',Boolean(fields.name&&fields.address&&fields.province&&fields.municipality&&fields.erf),'Address, province, municipality and erf reference'],
    ['Measured floor areas',Number(fields.nfa)>0&&Number(fields.gfa)>=Number(fields.nfa),'Net and gross floor area in m²'],
    ['Occupancy and energy zone',Boolean(fields.occupancy&&fields.zone&&fields.ownership),'Confirmed occupancy, ownership and energy zone'],
    ['12 completed energy months',Boolean(a&&!reportingPeriodIssues(a,today).length),'Consecutive monthly ledger; snapshots remain separate'],
    ['Benchmark and methodology',Boolean(a&&Number(a.benchmark)>0&&a.benchmarkSource?.trim()&&a.methodologyConfirmed),'Reference source and methodology confirmation'],
    ['Supporting evidence',['Utility bills','Building plans','Site audit'].every(kind=>latestDocs.some(d=>d.kind===kind)),'Utility bills, plans and site-audit attachments for the current assessment'],
    ['Technical review',Boolean(a?.systems?.length===9&&a.systems.every(x=>['Verified','Action needed','Not applicable'].includes(x.status)&&x.notes?.trim())),'Findings and evidence notes for the nine technical sections'],
    ['Professional and site audit',Boolean(a&&['professional','professionalNumber','auditBody','auditReference','auditDate'].every(k=>a[k]?.trim())),'Professional details and dated site-audit references'],
    ['Independent approval',a?.status==='Approved','Separate authorised review after submission']
  ].map(([label,complete,description])=>({label,complete,description}));
}
export function solarPropertyProfiles(sites){return sites.map(s=>({id:s.propertyId||s.id,propertyId:s.propertyId||s.id,name:s.name,address:s.location,province:s.province||''}));}

export function normalizeProperty(input){
  const out={};for(const key of ['name','address','province','municipality','erf','occupancy','zone','ownership']){out[key]=String(input[key]??'').trim();if(out[key].length>500)throw new Error('Property field is too long');}
  if(!out.name)throw new Error('Enter a property name');
  for(const key of ['nfa','gfa']){const raw=input[key];out[key]=raw===''||raw==null?null:Number(raw);if(out[key]!==null&&(!Number.isFinite(out[key])||out[key]<0||out[key]>1e9))throw new Error('Enter valid measured floor areas');}
  if(out.nfa&&out.gfa&&out.nfa>out.gfa)throw new Error('Net floor area cannot exceed gross floor area');
  if(out.occupancy&&!['G1','A1','A2','A3'].includes(out.occupancy))throw new Error('Choose a supported occupancy or leave unconfirmed');
  if(out.zone&&!['1','2','3','4','5','5H','6','7'].includes(out.zone))throw new Error('Choose a valid energy zone');
  if(out.ownership&&!['Private','State'].includes(out.ownership))throw new Error('Choose a valid ownership');
  if(out.province&&!['Eastern Cape','Free State','Gauteng','KwaZulu-Natal','Limpopo','Mpumalanga','North West','Northern Cape','Western Cape'].includes(out.province))throw new Error('Choose a valid province');
  return out;
}
