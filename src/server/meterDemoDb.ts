import type Database from 'better-sqlite3';
import { getDb } from './db.ts';
import { DEMO_DATES, DEMO_PERIOD, DEMO_POLICY, FACTOR, evaluate, statusOf, type DemoHousehold, type DemoSnapshot, type MeterReading, type LedgerEntry, type Experiment, type Evidence, type Context } from '../shared/meterDemo.ts';
import { estimateScenario, type Scenario } from '../client/scenario.ts';

const seeds:[string,string,string,number[],Context?,number?][]=[
 ['ishita','Ishita','A-504',[8.7,8.4,8.5,8.1,7.8,8.6,8.2]],
 ['away','Away household','A-505',[9.6,9.1,9.3,8.8,1.2,0.9,1.1],'away'],
 ['anomaly','Meter anomaly','B-203',[9.3,9.8,9.4,9.3,9.6,9.2,1.2]],
 ['missing','Missing feed','B-204',[8.5,8.6,8.3,9.2,8.5,8.4,0],'missing'],
 ['peer1','Household 05','B-205',[9.8,9.6,9.2,9.5,10.1,9.9,9.8]],
 ['peer2','Household 06','C-101',[8.1,8.3,8.6,8.8,8.2,8.6,8.7],undefined,2],
 ['peer3','Household 07','C-102',[9.2,9.5,9.7,9.1,9.6,9.4,9.5]],
 ['peer4','Household 08','C-103',[10.1,10.5,9.9,10.2,10.3,10.4,10.1]],
 ['peer5','Household 09','C-104',[9.1,9.2,9.3,9.4,9.1,9.7,9.5]],
];
const baselines=[10.1,9.8,10.2,10.0,10.4,9.5,9.32];
export function initMeterDemo(db:Database.Database=getDb()) {
 db.exec(`
 CREATE TABLE IF NOT EXISTS demo_meter_households(id TEXT PRIMARY KEY,name TEXT NOT NULL,flat TEXT NOT NULL,optIn INTEGER NOT NULL,maintenanceKg REAL NOT NULL);
 CREATE TABLE IF NOT EXISTS demo_meter_readings(householdId TEXT NOT NULL REFERENCES demo_meter_households(id),date TEXT NOT NULL,actual REAL,expected REAL NOT NULL,context TEXT NOT NULL,updatedAt TEXT NOT NULL,PRIMARY KEY(householdId,date));
 CREATE TABLE IF NOT EXISTS demo_meter_ledger(householdId TEXT NOT NULL REFERENCES demo_meter_households(id),period TEXT NOT NULL,policy TEXT NOT NULL,points INTEGER NOT NULL,newPoints INTEGER NOT NULL,maintenancePoints INTEGER NOT NULL,score REAL,lowerKg REAL NOT NULL,reason TEXT NOT NULL,createdAt TEXT NOT NULL,PRIMARY KEY(householdId,period,policy));
 CREATE TABLE IF NOT EXISTS demo_meter_experiments(id INTEGER PRIMARY KEY,householdId TEXT NOT NULL REFERENCES demo_meter_households(id),title TEXT NOT NULL,utility TEXT NOT NULL,intensity REAL NOT NULL,minutesSaved REAL NOT NULL,days INTEGER NOT NULL,rate REAL NOT NULL,factor REAL NOT NULL,units REAL NOT NULL,rupees REAL NOT NULL,kgCo2e REAL NOT NULL,createdAt TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS demo_meter_responses(householdId TEXT PRIMARY KEY REFERENCES demo_meter_households(id),response TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS demo_meter_evidence(id INTEGER PRIMARY KEY,householdId TEXT NOT NULL REFERENCES demo_meter_households(id),start TEXT NOT NULL,end TEXT NOT NULL,kwh REAL NOT NULL,amount REAL NOT NULL,createdAt TEXT NOT NULL);
 `);
 db.transaction(()=>{
  if((db.prepare('SELECT COUNT(*) AS n FROM demo_meter_households').get() as {n:number}).n)return;
  const add=db.prepare('INSERT INTO demo_meter_households VALUES(?,?,?,?,?)');
  const read=db.prepare('INSERT INTO demo_meter_readings VALUES(?,?,?,?,?,?)');
  for(const [id,name,flat,vals,context,maintenance] of seeds){
    add.run(id,name,flat,1,maintenance??0);
    DEMO_DATES.forEach((date,i)=>{
      const c=context==='away'&&i>=4?'away':context==='missing'&&i===6?'missing':'occupied';
      read.run(id,date,c==='missing'?null:vals[i],baselines[i],c,date+'T23:59:00+05:30');
    });
  }
 })();
 return db;
}
export function snapshot(db:Database.Database=getDb()):DemoSnapshot{
 initMeterDemo(db);
 const rows=db.prepare('SELECT * FROM demo_meter_households ORDER BY rowid').all() as Omit<DemoHousehold,'readings'>[];
 const readings=db.prepare('SELECT date,actual,expected,context,updatedAt FROM demo_meter_readings WHERE householdId=? ORDER BY date');
 const households=rows.map(h=>({...h,optIn:Boolean(h.optIn),readings:readings.all(h.id) as MeterReading[]}));
 const responses=Object.fromEntries((db.prepare('SELECT householdId,response FROM demo_meter_responses').all() as {householdId:string;response:string}[]).map(r=>[r.householdId,r.response]));
 return {period:DEMO_PERIOD,policy:DEMO_POLICY,factor:FACTOR,households,ledger:db.prepare('SELECT * FROM demo_meter_ledger ORDER BY createdAt DESC').all() as LedgerEntry[],experiments:db.prepare('SELECT * FROM demo_meter_experiments ORDER BY id DESC').all() as Experiment[],evidence:db.prepare('SELECT * FROM demo_meter_evidence ORDER BY id DESC').all() as Evidence[],responses};
}
export function requireHousehold(id:string,db:Database.Database){
 if(!db.prepare('SELECT 1 FROM demo_meter_households WHERE id=?').get(id))throw Error('Unknown demo household.');
}
export function assertUnsettled(id:string,db:Database.Database){
 if(db.prepare('SELECT 1 FROM demo_meter_ledger WHERE householdId=? AND period=? AND policy=?').get(id,DEMO_PERIOD,DEMO_POLICY))throw Error('Period already closed in the ledger. Reset demo to change settled data.');
}
export function editReading(id:string,date:string,actual:number|null,context:Context,db:Database.Database=getDb()){
 initMeterDemo(db);
 db.transaction(()=>{requireHousehold(id,db);assertUnsettled(id,db);
  if(!DEMO_DATES.includes(date))throw Error('Date outside demo period.');
  if(context!=='missing'&&(actual===null||!Number.isFinite(actual)||actual<0||actual>1000))throw Error('Enter a reading from 0 to 1000 kWh.');
  db.prepare('UPDATE demo_meter_readings SET actual=?,context=?,updatedAt=? WHERE householdId=? AND date=?').run(context==='missing'?null:actual,context,new Date().toISOString(),id,date);
 })();
 return snapshot(db);
}
export function settle(id:string,db:Database.Database=getDb()){
 initMeterDemo(db);
 return db.transaction(()=>{
  const s=snapshot(db),h=s.households.find(h=>h.id===id);
  if(!h)throw Error('Unknown demo household.');
  if(s.ledger.some(x=>x.householdId===id))return {snapshot:s,awarded:0,message:'Already settled. No extra points awarded.'};
  const a=evaluate(h,s.households);
  if(a.hold)return {snapshot:s,awarded:0,message:a.hold};
  db.prepare('INSERT INTO demo_meter_ledger VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,DEMO_PERIOD,DEMO_POLICY,a.points,a.newPoints,a.maintenancePoints,a.score,a.lowerKg,'Closed synthetic period; 5% illustrative uncertainty allowance',new Date().toISOString());
  return {snapshot:snapshot(db),awarded:a.points,message:`Settled successfully: +${a.points} simulated Green Points.`};
 })();
}
export function addExperiment(id:string,title:string,scenario:Scenario,db:Database.Database=getDb()){
 initMeterDemo(db);requireHousehold(id,db);
 const e=estimateScenario(scenario);
 db.prepare('INSERT INTO demo_meter_experiments(householdId,title,utility,intensity,minutesSaved,days,rate,factor,units,rupees,kgCo2e,createdAt) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(id,title,scenario.utility,scenario.intensity,scenario.minutesSaved,scenario.days,scenario.rate,scenario.factor,e.units,e.rupees,e.kgCo2e,new Date().toISOString());
 return snapshot(db);
}
export function setResponse(id:string,response:string,db:Database.Database=getDb()){
 initMeterDemo(db);requireHousehold(id,db);
 db.transaction(()=>{
  if(response==='away'){
   assertUnsettled(id,db);
   const h=snapshot(db).households.find(h=>h.id===id)!;
   const r=h.readings.find(r=>statusOf(r)!=='occupied')??h.readings.at(-1)!;
   if(r.actual!==null)db.prepare('UPDATE demo_meter_readings SET context=?,updatedAt=? WHERE householdId=? AND date=?').run('away',new Date().toISOString(),id,r.date);
  }
  db.prepare('INSERT INTO demo_meter_responses VALUES(?,?) ON CONFLICT(householdId) DO UPDATE SET response=excluded.response').run(id,response);
 })();
 return snapshot(db);
}
export function setOptIn(id:string,optIn:boolean,db:Database.Database=getDb()){
 initMeterDemo(db);requireHousehold(id,db);assertUnsettled(id,db);
 db.prepare('UPDATE demo_meter_households SET optIn=? WHERE id=?').run(Number(optIn),id);return snapshot(db);
}
export function addEvidence(id:string,start:string,end:string,kwh:number,amount:number,db:Database.Database=getDb()){
 initMeterDemo(db);requireHousehold(id,db);
 if(start>end)throw Error('End date must follow start date.');
 db.prepare('INSERT INTO demo_meter_evidence(householdId,start,end,kwh,amount,createdAt) VALUES(?,?,?,?,?,?)').run(id,start,end,kwh,amount,new Date().toISOString());
 return snapshot(db);
}
export function resetMeterDemo(db:Database.Database=getDb()){
 initMeterDemo(db);
 db.transaction(()=>{for(const t of ['demo_meter_ledger','demo_meter_evidence','demo_meter_experiments','demo_meter_responses','demo_meter_readings','demo_meter_households'])db.exec('DELETE FROM '+t);initMeterDemo(db)})();
 return snapshot(db);
}
