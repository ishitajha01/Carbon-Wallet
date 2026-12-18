import { Router } from 'express';
import { z } from 'zod';
import { snapshot,editReading,settle,addExperiment,setResponse,setOptIn,addEvidence,resetMeterDemo } from './meterDemoDb.ts';
import { DEMO_DATES } from '../shared/meterDemo.ts';
const id=z.string().max(60);
const nonnegative=z.number().finite().min(0).max(10000);
const isoDate=z.iso.date();
const scenario=z.object({utility:z.enum(['electricity','water','gas']),intensity:nonnegative,minutesSaved:z.number().int().min(0).max(1440),days:z.number().int().min(0).max(31),rate:nonnegative,factor:nonnegative});
const routes=Router();
routes.get('/',(_req,res)=>{try{res.json(snapshot())}catch(e){res.status(500).json({error:e instanceof Error?e.message:'Demo failed'})}});
function post<T>(path:string,schema:z.ZodType<T>,fn:(v:T)=>unknown) {
 routes.post(path,(req,res)=>{
  const parsed=schema.safeParse(req.body);
  if(!parsed.success){res.status(400).json({error:'Check the submitted fields.'});return}
  try{res.json(fn(parsed.data))}catch(e){res.status(400).json({error:e instanceof Error?e.message:'Unable to complete demo action'})}
 });
}
post('/reading',z.object({id,date:z.string().refine(d=>DEMO_DATES.includes(d)),actual:z.number().finite().min(0).max(1000).nullable(),context:z.enum(['occupied','away','missing'])}),v=>editReading(v.id,v.date,v.actual,v.context));
post('/settle',z.object({id}),v=>settle(v.id));
post('/experiment',z.object({id,title:z.string().trim().min(1).max(100),scenario}),v=>addExperiment(v.id,v.title,v.scenario));
post('/response',z.object({id,response:z.enum(['occupied','away','investigate'])}),v=>setResponse(v.id,v.response));
post('/opt-in',z.object({id,optIn:z.boolean()}),v=>setOptIn(v.id,v.optIn));
post('/evidence',z.object({id,start:isoDate,end:isoDate,kwh:nonnegative,amount:nonnegative}),v=>addEvidence(v.id,v.start,v.end,v.kwh,v.amount));
post('/reset',z.object({confirm:z.literal(true)}),()=>resetMeterDemo());
export default routes;
