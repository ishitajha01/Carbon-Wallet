export const DEMO_PERIOD = '2026-12-11/2026-12-17';
export const DEMO_DATES = Array.from({length:7}, (_,i)=>'2026-12-'+(11+i));
export const DEMO_POLICY = 'electricity-demo-v1';
export const FACTOR = 0.82;
export const PERIOD_CAP = 50;
export const TARGET = 0.20;
export const DAILY_TARGET = 0.10;
export type Context = 'occupied'|'away'|'missing';
export type MeterStatus = Context|'anomaly';
export interface MeterReading { date:string; actual:number|null; expected:number; context:Context; updatedAt:string }
export interface DemoHousehold { id:string; name:string; flat:string; optIn:boolean; maintenanceKg:number; readings:MeterReading[] }
export interface LedgerEntry { householdId:string; points:number; newPoints:number; maintenancePoints:number; score:number|null; lowerKg:number; reason:string; createdAt:string }
export interface Experiment { id:number; householdId:string; title:string; utility:string; intensity:number; minutesSaved:number; days:number; rate:number; factor:number; units:number; rupees:number; kgCo2e:number; createdAt:string }
export interface Evidence { id:number; householdId:string; start:string; end:string; kwh:number; amount:number; createdAt:string }
export const statusOf = (r:MeterReading):MeterStatus => r.actual===null||r.context==='missing'?'missing':r.context==='away'?'away':r.actual<r.expected*0.5||r.actual>r.expected*1.5?'anomaly':'occupied';
const sum=(values:number[])=>values.reduce((a,b)=>a+b,0);
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
const mean=(v:number[])=>v.length?sum(v)/v.length:null;
export function usage(h:DemoHousehold) {
  const valid=h.readings.filter(r=>statusOf(r)==='occupied');
  const expected=sum(valid.map(r=>r.expected));
  const actual=sum(valid.map(r=>r.actual!));
  const coverage=valid.length/DEMO_DATES.length;
  const complete=valid.length===DEMO_DATES.length;
  const lowerKg=(expected-actual-expected*0.05)*FACTOR; // illustrative uncertainty allowance, NOT calibrated interval
  return {valid,expected,actual,coverage,complete,lowerKg,mean:mean(valid.map(r=>r.actual!)),observed:sum(h.readings.filter(r=>r.actual!==null).map(r=>r.actual!)),reduction:expected?(expected-actual)/expected*100:null};
}
export function evaluate(h:DemoHousehold, group:DemoHousehold[]) {
  const u=usage(h);
  const peers=group.filter(p=>p.optIn&&usage(p).complete);
  const others=peers.filter(p=>p.id!==h.id);
  const efficiency=u.complete&&h.optIn&&peers.length>=5&&others.length&&u.mean!==null
    ? 100*sum(others.map(p=>{const other=usage(p).mean!;return other > u.mean! ? 1 : other === u.mean ? 0.5 : 0;}))/others.length:null;
  const improvement=u.complete&&u.expected?100*clamp(u.lowerKg/(u.expected*FACTOR*TARGET)):null;
  const consistency=u.complete?100*u.valid.filter(r=>r.actual!<=r.expected*(1-DAILY_TARGET)).length/u.valid.length:null;
  const reliability=100*u.coverage;
  const score=improvement===null||efficiency===null||consistency===null?null:0.5*improvement+0.2*efficiency+0.2*consistency+0.1*reliability;
  const blockers=h.readings.filter(r=>statusOf(r)!=='occupied').map(r=>r.date+': '+statusOf(r));
  const hold=blockers.length?'Period held: '+blockers.join(', '):score===null?'Score unavailable: opt-in cohort of at least five comparable complete households required.':u.lowerKg<=0?'No positive conservative reduction.':null;
  const conservative=Math.max(0,u.lowerKg);
  const maint=Math.min(conservative,h.maintenanceKg);
  const multiplier=score===null?0:0.5+score/100;
  const newPoints=hold?0:Math.min(PERIOD_CAP,Math.floor((conservative-maint)*multiplier));
  const maintenancePoints=hold?0:Math.min(PERIOD_CAP-newPoints,Math.floor(maint*0.25*multiplier));
  return {...u,score,improvement,efficiency,consistency,reliability,hold,newPoints,maintenancePoints,points:newPoints+maintenancePoints,peers:peers.length,blockers};
}
export interface DemoSnapshot {
  period:string; policy:string; factor:number; households:DemoHousehold[]; ledger:LedgerEntry[]; experiments:Experiment[]; evidence:Evidence[];
  responses:Record<string,string>;
}
