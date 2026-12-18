import type { DemoSnapshot } from '../shared/meterDemo.ts';
export async function demoRequest<T=DemoSnapshot>(action='',body?:unknown):Promise<T>{
 const res=await fetch('/api/meter-demo'+action,body===undefined?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const value=await res.json();
 if(!res.ok)throw Error(value.error||'Demo request failed.');
 return value as T;
}
