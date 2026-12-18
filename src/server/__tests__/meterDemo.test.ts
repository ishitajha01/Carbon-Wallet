import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { snapshot, settle, editReading, resetMeterDemo, setResponse, setOptIn, addExperiment, addEvidence } from '../meterDemoDb.ts';
import { evaluate, scorePreview, scoreUnavailableReason, DEMO_DATES, statusOf } from '../../shared/meterDemo.ts';
import { scenarioDefaults } from '../../client/scenario.ts';

let db:Database.Database;
beforeEach(()=>{db=new Database(':memory:');db.pragma('foreign_keys = ON')});
afterEach(()=>db.close());
describe('meter demo vertical slice',()=>{
 it('seeds nine households, each with seven persisted readings and frozen expected values',()=>{
  const s=snapshot(db);
  expect(s.households).toHaveLength(9);
  expect(s.households.every(h=>h.readings.length===7)).toBe(true);
  expect(snapshot(db).households).toEqual(s.households);
 });
 it('computes positive eligible points and atomically refuses duplicate settlement',()=>{
  const result=settle('ishita',db);
  expect(result.awarded).toBeGreaterThan(0);
  expect(result.snapshot.ledger).toHaveLength(1);
  expect(settle('ishita',db).awarded).toBe(0);
  expect(snapshot(db).ledger).toHaveLength(1);
  expect(()=>editReading('ishita',DEMO_DATES[6],6,'occupied',db)).toThrow('already closed');
 });
 it('holds vacation, anomaly and missing cases and pays nothing',()=>{
  for(const id of ['away','anomaly','missing']){
   const r=settle(id,db);
   expect(r.awarded).toBe(0);
   expect(r.message).toContain('held');
  }
  expect(snapshot(db).ledger).toHaveLength(0);
 });
 it('recalculates from edited reading but never changes baseline',()=>{
  const s=snapshot(db),old=s.households[0],newS=editReading(old.id,DEMO_DATES[6],5.5,'occupied',db),next=newS.households[0];
  expect(next.readings[6].expected).toBe(old.readings[6].expected);
  expect(evaluate(next,newS.households).actual).toBeLessThan(evaluate(old,s.households).actual);
  expect(snapshot(db).households[0].readings[6].actual).toBe(5.5);
 });
 it('uses signed differences rather than independently clipping daily savings',()=>{
  const s=snapshot(db),h=s.households.find(x=>x.id==='peer4')!;
  expect(evaluate(h,s.households).points).toBe(0);
  expect(evaluate(h,s.households).lowerKg).toBeLessThanOrEqual(0);
 });
 it('persists coach context and automatically holds a declared-away reading',()=>{
  const s=setResponse('ishita','away',db);
  expect(s.responses.ishita).toBe('away');
  expect(statusOf(s.households[0].readings[6])).toBe('away');
  expect(settle('ishita',db).awarded).toBe(0);
 });
 it('suppresses scores and settlement when peer cohort drops below five',()=>{
  setOptIn('peer1',false,db);const s=setOptIn('peer2',false,db);
  expect(evaluate(s.households[0],s.households).score).toBeNull();
  expect(settle('ishita',db).awarded).toBe(0);
 });
 it('persists calculator experiments and pending manual evidence without issuing rewards',()=>{
  addExperiment('ishita','AC experiment',scenarioDefaults.electricity,db);
  addEvidence('ishita','2026-12-01','2026-12-17',123,999,db);
  const s=snapshot(db);
  expect(s.experiments[0].units).toBeCloseTo(36);
  expect(s.evidence).toHaveLength(1);
  expect(s.ledger).toHaveLength(0);
 });
 it('shows a labeled preview for six matched days without bypassing the reward hold',()=>{
  const s=setResponse('ishita','away',db);
  const h=s.households[0];
  const e=evaluate(h,s.households);
  const preview=scorePreview(h,s.households);
  expect(e.score).toBeNull();
  expect(preview?.days).toBe(6);
  expect(preview?.score).toBeGreaterThan(0);
  expect(preview?.reliability).toBeCloseTo(600/7);
  expect(scoreUnavailableReason(h,e)).toContain('require review');
  expect(settle(h.id,db).awarded).toBe(0);
  const fixed=editReading(h.id,DEMO_DATES[6],8.2,'occupied',db);
  expect(evaluate(fixed.households[0],fixed.households).score).not.toBeNull();
  expect(scorePreview(fixed.households[0],fixed.households)).toBeNull();
 });
 it('does not create previews with too few eligible days or opted-in peers',()=>{
  const s=snapshot(db);
  const away=s.households.find(h=>h.id==='away')!;
  expect(scorePreview(away,s.households)).toBeNull();
  const edited=setResponse('ishita','away',db);
  setOptIn('peer1',false,db);
  setOptIn('peer2',false,db);
  const updated=snapshot(db);
  expect(scorePreview(edited.households[0],updated.households)).toBeNull();
 });
 it('reset restores seed, clears transactions, preserves other tables',()=>{
  db.exec('CREATE TABLE unrelated(x INTEGER); INSERT INTO unrelated VALUES(1)');
  settle('ishita',db);addExperiment('ishita','AC experiment',scenarioDefaults.electricity,db);
  const s=resetMeterDemo(db);
  expect(s.ledger).toHaveLength(0);expect(s.experiments).toHaveLength(0);expect(s.households).toHaveLength(9);
  expect(db.prepare('SELECT x FROM unrelated').get()).toEqual({x:1});
 });
});
