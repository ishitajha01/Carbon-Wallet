import { useEffect, useState, type ReactNode } from 'react';
import { Activity, ArrowUpRight, BarChart3, CalendarDays, CheckCircle2, ChevronRight, CircleHelp, Droplets, Flame, Home, Leaf, Loader2, RotateCcw, ShieldCheck, Sparkles, Sun, Users, Wallet, Zap, IndianRupee, CloudSun } from 'lucide-react';
import { DEMO_DATES, FACTOR, evaluate, scorePreview, scoreUnavailableReason, statusOf, usage, type DemoSnapshot, type DemoHousehold, type MeterReading, type Context, type LedgerEntry } from '../shared/meterDemo.ts';
import { demoRequest } from './meterDemoApi.ts';
import { DynamicCalculator } from './screens/HomeScreen.tsx';
import { scenarioDefaults, type Scenario, type CalculatorUtility } from './scenario.ts';
import { computeElectricitySlabTariff } from '../engine/footprint.ts';
import './demo.css';

type Tab='Home'|'Analytics'|'Coach'|'Community'|'Wallet';
const tabs=[{name:'Home',icon:Home},{name:'Analytics',icon:BarChart3},{name:'Coach',icon:Sparkles},{name:'Community',icon:Users},{name:'Wallet',icon:Wallet}] as const;
const fmt=(v:number,d=1)=>v.toLocaleString('en-IN',{maximumFractionDigits:d});
const currency=(v:number)=>'₹'+fmt(v,0);
const titleCase=(v:string)=>v[0].toUpperCase()+v.slice(1);
const label=(r:MeterReading)=>r.date.slice(8)+' Dec';
const periodLabel='11–17 December 2026';
const Card=({children,className=''}:{children:ReactNode;className?:string})=><section className={'cw-card '+className}>{children}</section>;
const Status=({value}:{value:string})=><span className={'cw-status '+(value==='occupied'?'cw-good':value==='away'||value==='missing'||value==='anomaly'?'cw-warn':'')}>{titleCase(value)}</span>;
const Button=({children,onClick,disabled=false,secondary=false}:{children:ReactNode;onClick:()=>void;disabled?:boolean;secondary?:boolean})=><button type="button" className={secondary?'cw-button cw-secondary':'cw-button'} disabled={disabled} onClick={onClick}>{children}</button>;
const dateTime=(value:string)=>new Date(value).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});

function Trend({household,details=false}:{household:DemoHousehold;details?:boolean}){
 const [hovered,setHovered]=useState<string|null>(null),[pinned,setPinned]=useState<string|null>(null);
 const selected=household.readings.find(r=>r.date===(hovered??pinned))??household.readings.at(-1)!;
 const max=Math.max(12,...household.readings.map(r=>Math.max(r.expected,r.actual??0)));
 const top=Math.ceil(max/4)*4;
 return <Card><div className="cw-row"><div><h2>Your electricity trend</h2><p className="cw-muted text-sm mt-1">Actual vs frozen expected use · kWh/day</p></div><span className="cw-chip">Last 7 days</span></div>
 <div className="cw-row justify-start gap-5 mt-5 text-xs cw-muted"><span className="flex items-center gap-2"><i className="cw-key bg-[#248469]"/>Your usage</span><span className="flex items-center gap-2"><i className="cw-key bg-[#c9d9ce]"/>Expected usage</span><span className="flex items-center gap-2"><i className="cw-key bg-[#dba64c]"/>Flagged</span></div>
 <div className="grid grid-cols-[32px_1fr] sm:grid-cols-[42px_1fr] gap-2 mt-6">
 <div className="relative h-45 text-xs cw-muted">{[0,1,2,3,4].map(i=><span key={i} className="absolute right-1 -translate-y-1/2" style={{top:i*25+'%'}}>{fmt(top*(1-i/4),0)}</span>)}</div>
 <div className="relative"><div className="absolute inset-x-0 top-0 h-45">{[0,1,2,3,4].map(i=><div key={i} className="absolute inset-x-0 border-t border-[#e8eee7]" style={{top:i*25+'%'}}/>)}</div>
 <div className="relative grid grid-cols-7 gap-1 sm:gap-3">{household.readings.map(r=><button type="button" key={r.date} className={'cw-chart-day min-w-0 '+(selected.date===r.date?'cw-chart-active':'')} aria-label={label(r)+': '+(r.actual===null?'missing reading':fmt(r.actual,2)+' kWh actual')+', '+fmt(r.expected,2)+' kWh expected'} aria-pressed={pinned===r.date} onPointerEnter={()=>setHovered(r.date)} onPointerLeave={()=>setHovered(null)} onFocus={()=>setHovered(r.date)} onBlur={()=>setHovered(null)} onClick={()=>setPinned(pinned===r.date?null:r.date)}>
 <div className="flex items-end justify-center gap-1 h-45">
 {r.actual===null?<span className="text-xs text-amber-800" title="Missing reading">—</span>:<div title={label(r)+': '+r.actual+' kWh · '+statusOf(r)} className={'cw-chart-bar w-[37%] max-w-7 rounded-t-md '+(statusOf(r)==='occupied'?'bg-[#248469]':'bg-[#dba64c]')} style={{height:r.actual/top*100+'%'}}/>}
 <div className="cw-chart-bar w-[37%] max-w-7 rounded-t-md bg-[#c9d9ce]" title={label(r)+': '+r.expected+' kWh expected'} style={{height:r.expected/top*100+'%'}}/>
 </div><div className="text-center text-[10px] sm:text-xs cw-muted mt-3">{label(r)}</div></button>)}</div></div></div>
 <div className="cw-chart-readout" aria-live="polite"><strong>{label(selected)}</strong><span>Actual <b>{selected.actual===null?'Missing':fmt(selected.actual,2)+' kWh'}</b></span><span>Expected <b>{fmt(selected.expected,2)} kWh</b></span><Status value={statusOf(selected)}/></div>
 <details open={details||undefined} className="mt-5 text-xs cw-muted"><summary className="font-semibold cursor-pointer">Daily meter readings and flags</summary>
 <div className="overflow-x-auto mt-3"><table className="cw-table"><thead><tr><th>Date</th><th>Actual (kWh)</th><th>Expected (kWh)</th><th>Status</th></tr></thead><tbody>{household.readings.map(r=><tr key={r.date}><td>{label(r)}</td><td>{r.actual===null?'Missing':fmt(r.actual,2)}</td><td>{fmt(r.expected,2)}</td><td><Status value={statusOf(r)}/></td></tr>)}</tbody></table></div></details>
 </Card>;
}
function Score({a,h,group,entry,onReview,onPeerSettings,onReady}:{a:ReturnType<typeof evaluate>;h:DemoHousehold;group:DemoHousehold[];entry?:LedgerEntry;onReview:()=>void;onPeerSettings:()=>void;onReady?:()=>void}){
 const [expanded,setExpanded]=useState(false);
 const preview=scorePreview(h,group);
 const historical=a.score===null&&entry?.score!=null;
 const shown=a.score??(historical?entry!.score:preview?.score)??null;
 const mode=a.score!==null?'Current score':historical?'Score at settlement':preview?'Partial-week preview':'Score pending';
 const reason=a.score===null?scoreUnavailableReason(h,a):null;
 const breakdown=a.score!==null?a:preview;
 return <section className="cw-hero cw-score-hero">
  <div className="cw-score-copy">
   <div className="cw-score-kicker"><span className="cw-score-dot"/><span>Household sustainability score</span></div>
   <div className="cw-score-value" aria-live="polite">{shown===null?<span className="cw-score-pending">Pending</span>:<>{fmt(shown,0)}<span> /100</span></>}</div>
   <p className="cw-score-mode">{mode}{preview&&!historical?' · '+preview.days+' of 7 eligible days':''}</p>
   {a.score!==null?<p className="cw-score-description">Better than {fmt(a.efficiency!,0)}% of other comparable households <span className="text-xs">(ties half weighted)</span></p>:<p className="cw-score-description">{reason} {preview||historical?'Not eligible for a new payout.':'No score fabricated.'}</p>}
   <div className="cw-score-actions">
    <button type="button" className="cw-hero-action" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}><CircleHelp size={16}/>{expanded?'Hide score breakdown':'Explore your score'}<ChevronRight size={16}/></button>
    {a.score===null&&<button type="button" className="cw-hero-action" onClick={a.blockers.length?onReview:onPeerSettings}>{a.blockers.length?'Review readings':'Peer settings'}<ArrowUpRight size={15}/></button>}
    {a.score===null&&onReady&&<button type="button" className="cw-hero-action" onClick={onReady}>View a score-ready household</button>}
   </div>
  </div>
  <div className="cw-ring-wrap"><button type="button" className="cw-ring cw-score-ring" style={{background:`conic-gradient(#c8ed9d ${shown??a.reliability}%, #406355 0)`}} aria-label={`Explore ${mode.toLowerCase()}: ${shown===null?'pending':fmt(shown,0)+' out of 100'}`} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
   <span className="cw-ring-inner"><Leaf className="cw-leaf-icon" size={53} strokeWidth={1.45}/><span className="cw-ring-score">{shown===null?<><b>{fmt(a.reliability,0)}%</b><small>coverage</small></>:<><b>{fmt(shown,0)}</b><small>/100</small></>}</span></span>
  </button><span className="cw-ring-hint">Hover or tap for details</span></div>
  {expanded&&<div className="cw-hero-breakdown">
   {historical?<p className="text-sm">This is the recorded score at settlement. The current score is unavailable; the ledger is unchanged.</p>:breakdown?<>{([['Improvement',50,breakdown.improvement],['Peer efficiency',20,breakdown.efficiency],['Consistency',20,breakdown.consistency],['Reliability',10,breakdown.reliability]] as const).map(([name,weight,value])=><div key={name} className="cw-breakdown-item"><div className="cw-row"><span>{name} · {weight}%</span><strong>{value===null?'—':fmt(value,0)}</strong></div><div className="cw-hero-progress"><i style={{width:(value??0)+'%'}}/></div></div>)}</>:<p className="text-sm">Complete at least five usable days and a comparable opt-in cohort for a preview; all seven eligible days are required for settlement.</p>}
  </div>}
 </section>;
}
function ScoreDetails({a}:{a:ReturnType<typeof evaluate>}){
 return <Card><h2>How the score is calculated</h2><p className="cw-muted text-sm mt-1">Provisional weighted model • electricity only</p><div className="space-y-4 mt-5">
 {([['Improvement',50,a.improvement],['Peer efficiency',20,a.efficiency],['Consistency',20,a.consistency],['Data reliability',10,a.reliability]] as const).map(([n,w,v])=><div key={n}><div className="cw-row text-sm"><span>{n} <small className="cw-muted">({w}%)</small></span><strong>{v===null?'Unavailable':fmt(v,0)+'/100'}</strong></div><div className="cw-progress"><div style={{width:(v??0)+'%'}}/></div></div>)}</div>
 <p className="mt-4 text-xs cw-muted">Improvement targets a 20% conservative reduction; consistency targets 10% daily. Peer score is restricted to a comparable opt-in cohort of ≥5. Incomplete components are not reweighted.</p></Card>;
}
function EditReading({h,busy,change,settled}:{h:DemoHousehold;busy:boolean;settled:boolean;change:(date:string,value:number|null,context:Context)=>void}){
 const [date,setDate]=useState(h.readings.find(r=>statusOf(r)!=='occupied')?.date??DEMO_DATES[6]);
 const r=h.readings.find(r=>r.date===date)!;
 const [value,setValue]=useState(r.actual?.toString()??'');
 const [context,setContext]=useState<Context>(r.context);
 useEffect(()=>{setValue(r.actual?.toString()??'');setContext(r.context)},[r.date,r.actual,r.context]);
 return <Card><div className="cw-row"><div><h2>Meter feed simulator</h2><p className="text-sm cw-muted mt-1">Edit a simulated daily reading. The baseline stays frozen.</p></div><Activity className="text-[#248469]"/></div>
 <form className="grid sm:grid-cols-3 gap-3 mt-5" onSubmit={e=>{e.preventDefault();change(date,context==='missing'?null:Number(value),context)}}>
 <label>Day<select value={date} onChange={e=>setDate(e.target.value)}>{DEMO_DATES.map(d=><option key={d}>{d}</option>)}</select></label>
 <label>Reading (kWh)<input type="number" min="0" max="1000" step=".01" required={context!=='missing'} disabled={context==='missing'||settled||busy} value={value} onChange={e=>setValue(e.target.value)}/></label>
 <label>Occupancy / feed<select value={context} disabled={settled||busy} onChange={e=>setContext(e.target.value as Context)}><option value="occupied">Occupied</option><option value="away">Away</option><option value="missing">Missing reading</option></select></label>
 <button disabled={busy||settled} className="cw-button sm:col-span-3" type="submit">{settled?'Settled period locked':'Save simulated reading'}</button>
 </form><p className="text-xs cw-muted mt-3">An unexplained reading below 50% or above 150% of expected use is flagged. These are demo heuristics, not validated anomaly models.</p></Card>;
}
function Coach({h,a,response,busy,respond,onChallenge}:{h:DemoHousehold;a:ReturnType<typeof evaluate>;response?:string;busy:boolean;respond:(v:string)=>void;onChallenge:()=>void}){
 const flagged=h.readings.find(r=>statusOf(r)!=='occupied');
 let prompt=flagged?`The reading on ${label(flagged)} is ${statusOf(flagged)}. Were residents away, or should the meter be reviewed?`:'Your electricity use was lower than expected. Was anyone away on the latest reading day, or did you change an appliance routine?';
 if(a.reduction!==null&&a.reduction<=0&&!flagged)prompt='Your electricity use met or exceeded the expected baseline. Was anyone away on the latest reading day, or should we review your routine?';
 return <Card className="cw-coach"><div className="flex items-center gap-2"><Sparkles className="text-[#248469]" size={22}/><h2>Your AI sustainability coach</h2></div><p className="mt-4 text-sm leading-relaxed">{prompt}</p>
 <div className="flex flex-wrap gap-2 mt-4"><Button secondary disabled={busy} onClick={()=>respond('occupied')}>Occupied</Button><Button secondary disabled={busy} onClick={()=>respond('away')}>Away</Button><Button secondary disabled={busy} onClick={()=>respond('investigate')}>Investigate</Button></div>
 {response&&<p className="mt-4 text-sm font-medium">{response==='away'?(a.hold?'Away context recorded in the period. Reward settlement is held.':'Earlier away context recorded; current readings have been reviewed.'):response==='investigate'?'Review the meter and update any incorrect readings. No confirmed waste is assumed.':'Context recorded. Try a measurable appliance-use experiment.'}</p>}
 <p className="cw-muted text-xs mt-3">Rule-based coach · no paid API · context answers do not prove savings.</p><div className="mt-4"><Button disabled={busy} onClick={onChallenge}>Create 7-day appliance challenge</Button></div></Card>;
}
function EvidenceForm({h,s,busy,save}:{h:DemoHousehold;s:DemoSnapshot;busy:boolean;save:(data:{start:string;end:string;kwh:number;amount:number})=>Promise<boolean>}){
 const [start,setStart]=useState(''),[end,setEnd]=useState(''),[kwh,setKwh]=useState(''),[amount,setAmount]=useState('');
 return <Card><h2>Bill evidence fallback</h2><p className="cw-muted text-sm mt-1">Manual reconciliation only. This does not verify meter ownership or earn points.</p>
 <form className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4" onSubmit={async e=>{e.preventDefault();if(await save({start,end,kwh:Number(kwh),amount:Number(amount)})){setStart('');setEnd('');setKwh('');setAmount('')}}}>
 <label>Period start<input required type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label>Period end<input required type="date" min={start} value={end} onChange={e=>setEnd(e.target.value)}/></label><label>Bill usage (kWh)<input required type="number" min="0" max="10000" step=".01" value={kwh} onChange={e=>setKwh(e.target.value)}/></label><label>Amount (₹)<input required type="number" min="0" max="10000" step=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></label><button disabled={busy} className="cw-button col-span-2 sm:col-span-4">Submit evidence for review</button></form>
 {s.evidence.filter(e=>e.householdId===h.id).map(e=><div key={e.id} className="mt-3 border-t border-[#e3e9e0] pt-3 cw-row text-sm"><span>{e.start} – {e.end} · {e.kwh} kWh</span><span className="cw-status cw-warn">Pending review</span></div>)}</Card>;
}

export default function DemoApp(){
 const [s,setS]=useState<DemoSnapshot|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[tab,setTab]=useState<Tab>('Home'),[id,setId]=useState('ishita'),[busy,setBusy]=useState(false),[admin,setAdmin]=useState(false),[calculatorUtility,setCalculatorUtility]=useState<CalculatorUtility>('electricity');
 async function load(){try{setError('');setS(await demoRequest())}catch(e){setError(e instanceof Error?e.message:'Unable to load meter demo. Start the Express server with npm run dev.')}}
 useEffect(()=>{void load()},[]);
 async function mutate(action:string,body:unknown,success:string){setBusy(true);setError('');setMessage('');try{setS(await demoRequest(action,body));setMessage(success);return true}catch(e){setError(e instanceof Error?e.message:'Request failed.');return false}finally{setBusy(false)}}
 async function settlePeriod(){setBusy(true);setError('');setMessage('');try{const r=await demoRequest<{snapshot:DemoSnapshot;message:string;awarded:number}>('/settle',{id});setS(r.snapshot);setMessage(r.message)}catch(e){setError(e instanceof Error?e.message:'Unable to settle.')}finally{setBusy(false)}}
 const nav=(t:Tab)=>{setTab(t);setMessage('');setError('');window.scrollTo({top:0,behavior:'auto'})};
 if(!s)return <div className="min-h-screen grid place-items-center bg-[#f4f7f1] p-5"><Card><h1>Carbon Wallet</h1><p className="mt-2">{error||'Loading synthetic meter feed…'}</p>{error&&<div className="mt-4"><Button onClick={load}>Retry connection</Button></div>}{!error&&<Loader2 className="animate-spin mt-4"/>}</Card></div>;
 const h=s.households.find(x=>x.id===id)??s.households[0];
 const readyHousehold=s.households.find(x=>x.id!==id&&evaluate(x,s.households).score!==null);
 const a=evaluate(h,s.households),latest=h.readings.at(-1)!,latestStatus=statusOf(latest),entry=s.ledger.find(l=>l.householdId===id),balance=s.ledger.filter(l=>l.householdId===id).reduce((n,l)=>n+l.points,0);
 const dayReduction=latest.actual===null?null:(latest.expected-latest.actual)/latest.expected*100;
 const projected=a.mean===null?null:computeElectricitySlabTariff(a.mean*30).totalCostInr;
 const completeGroup=s.households.filter(x=>usage(x).complete),cohort=completeGroup.filter(x=>x.optIn),groupActual=completeGroup.reduce((n,x)=>n+usage(x).actual,0),groupExpected=completeGroup.reduce((n,x)=>n+usage(x).expected,0);
 const saveScenario=(scenario:Scenario,title='My resource-saving experiment')=>mutate('/experiment',{id,title,scenario},'Experiment saved. Projected savings do not earn points.');
 const coach=<Coach h={h} a={a} response={s.responses[id]} busy={busy} respond={response=>{void mutate('/response',{id,response},'Context saved.')}} onChallenge={()=>{void saveScenario({...scenarioDefaults.electricity,days:7},'Seven-day appliance challenge')}}/>;
 return <div className="cw-app">
 <header className="cw-header"><div className="cw-brand"><div className="cw-logo"><Leaf size={23}/></div><div><strong>Carbon Wallet</strong><small>Household sustainability</small></div></div>
 <nav className="cw-desktop-nav" aria-label="Main navigation">{tabs.map(({name,icon:Icon})=><button key={name} className={tab===name?'active':''} onClick={()=>nav(name)}><Icon size={17}/>{name}</button>)}</nav><button type="button" className="cw-profile" aria-label="Go to household home" onClick={()=>nav('Home')}><span>{h.name.slice(0,1)}</span><div><strong>{h.name}</strong><small>{h.flat}</small></div></button></header>
 <main className="cw-main">
 <div className="cw-row items-start flex-wrap gap-4"><div><h1 className="cw-greeting">{tab==='Home'?(id==='ishita'?'Good morning, Ishita':h.name):tab==='Community'?'Your community':tab==='Wallet'?'Green Points wallet':tab==='Coach'?'Sustainability coach':'Household analytics'}</h1><p className="cw-muted text-sm mt-1">Greenwood Enclave · {h.flat} · 2BHK · 3 residents · December 2026</p></div>
 <label className="cw-select-label">Demo household <select aria-label="Demo household" value={id} disabled={busy} onChange={e=>{setId(e.target.value);setMessage('');setError('')}}>{s.households.map(x=><option key={x.id} value={x.id}>{x.name} · {x.flat}</option>)}</select></label></div>
 <div className="cw-feed"><div className="flex flex-wrap items-center gap-2"><CalendarDays size={16}/><span>Closed period: {periodLabel}</span><span className="cw-chip">Simulated meter feed</span><Status value={latestStatus}/></div><span className="text-xs cw-muted">Last record: {dateTime(latest.updatedAt)} IST</span></div>
 {error&&<div role="alert" className="cw-alert">{error}</div>}{message&&<div role="status" className="cw-toast"><CheckCircle2 size={17}/>{message}</div>}
 {tab==='Home'&&<>
 <Score key={'Score-'+id} a={a} h={h} group={s.households} entry={entry} onReview={()=>nav('Analytics')} onPeerSettings={()=>nav('Community')} onReady={readyHousehold?()=>{setId(readyHousehold.id);setMessage('Showing a household with complete score data.')}:undefined}/>
 <div className="grid grid-cols-3 gap-2 sm:gap-4">
 <button type="button" className="cw-card cw-utility cw-utility-electric" onClick={()=>nav('Analytics')}><ArrowUpRight className="cw-card-arrow" size={18}/><span className="cw-icon bg-[#fff3d2] text-[#99701c]"><Zap size={20}/></span><p>Electricity</p><strong>{latest.actual===null?'—':fmt(latest.actual,2)} <small>kWh</small></strong><span className={'text-xs font-semibold '+(latestStatus!=='occupied'?'text-amber-800':(dayReduction??0)>=0?'text-[#20836b]':'text-[#a7623b]')}>{latestStatus!=='occupied'?titleCase(latestStatus):dayReduction===null?'—':(dayReduction>=0?'↓ ':'↑ ')+fmt(Math.abs(dayReduction),0)+'%'}</span></button>
 <button type="button" className="cw-card cw-utility cw-utility-water" onClick={()=>{setCalculatorUtility('water');nav('Coach');requestAnimationFrame(()=>document.getElementById('dynamic-calculator')?.scrollIntoView({block:'start'}))}}><ArrowUpRight className="cw-card-arrow" size={18}/><span className="cw-icon bg-[#e4f1f9] text-[#36718e]"><Droplets size={20}/></span><p>Water</p><strong>— <small>L</small></strong><span className="cw-muted text-xs">Not connected</span></button>
 <button type="button" className="cw-card cw-utility cw-utility-gas" onClick={()=>{setCalculatorUtility('gas');nav('Coach');requestAnimationFrame(()=>document.getElementById('dynamic-calculator')?.scrollIntoView({block:'start'}))}}><ArrowUpRight className="cw-card-arrow" size={18}/><span className="cw-icon bg-[#fceade] text-[#a7623b]"><Flame size={20}/></span><p>Gas</p><strong>— <small>m³</small></strong><span className="cw-muted text-xs">Not connected</span></button>
 </div><p className="text-xs cw-muted -mt-3">Latest daily consumption vs comparable-day baseline · electricity feed only</p>
 <div className="grid grid-cols-1 min-[460px]:grid-cols-3 gap-3">
 <Card className="cw-metric-card"><span className="cw-metric-icon"><IndianRupee size={20}/></span><p className="cw-muted text-sm">Estimated monthly bill</p><strong className="cw-metric">{projected!==null&&a.complete?currency(projected):'—'}</strong><p className="cw-muted text-xs mt-1">30-day extrapolation · demo tariff</p></Card>
 <Card className="cw-metric-card"><span className="cw-metric-icon"><CloudSun size={22}/></span><p className="cw-muted text-sm">Estimated CO₂e avoided</p><strong className="cw-metric">{a.complete?fmt((a.expected-a.actual)*FACTOR)+' kg':'—'}</strong><p className="cw-muted text-xs mt-1">Signed 7-day difference · factor {FACTOR}</p></Card>
 <Card className="cw-metric-card cw-wallet-card"><span className="cw-metric-icon"><Wallet size={21}/></span><p className="cw-muted text-sm">Green points</p><strong className="cw-metric">{balance}</strong><p className="cw-muted text-xs mt-1">{entry?'Period settled':a.hold?'Held / unavailable':a.points+' pending simulated points'}</p><button onClick={()=>nav('Wallet')} className="cw-link mt-2">View wallet →</button></Card></div>
 <div className="grid lg:grid-cols-[1.55fr_1fr] gap-4 items-start"><Trend household={h}/><div className="space-y-4">{coach}<Card><div className="cw-row"><h2>Household data completeness</h2><strong className="text-2xl text-[#248469]">{fmt(a.coverage*100,0)}%</strong></div><p className="cw-muted text-sm mt-2">{a.valid.length} of 7 eligible daily readings. Missing, away and anomalous readings are excluded from comparable totals.</p><div className="cw-progress"><div style={{width:a.coverage*100+'%'}}/></div></Card></div></div>
 <DynamicCalculator key={'DynamicCalculator-'+id} busy={busy} onSave={scenario=>saveScenario(scenario)}/>
 <EvidenceForm key={'EvidenceForm-'+id} h={h} s={s} busy={busy} save={data=>mutate('/evidence',{id,...data},'Evidence saved as pending review. No points awarded.')}/>
 </>}
 {tab==='Analytics'&&<>
 <div className="grid sm:grid-cols-3 gap-3"><Card><p className="cw-muted text-sm">Observed electricity</p><strong className="cw-metric">{fmt(a.observed)} kWh</strong><p className="cw-muted text-xs">Includes flagged readings; excludes missing</p></Card><Card><p className="cw-muted text-sm">Comparable actual / expected</p><strong className="cw-metric">{fmt(a.actual)} / {fmt(a.expected)}</strong><p className="cw-muted text-xs">kWh · matched eligible intervals</p></Card><Card><p className="cw-muted text-sm">Observed emissions</p><strong className="cw-metric">{fmt(a.observed*FACTOR)} kg</strong><p className="cw-muted text-xs">Estimated CO₂e · observed readings only</p></Card></div>
 <Trend household={h} details/><EditReading key={'EditReading-'+id} h={h} busy={busy} settled={!!entry} change={(date,actual,context)=>{void mutate('/reading',{id,date,actual,context},'Reading updated. Analytics recalculated.')}}/><ScoreDetails a={a}/></>}
 {tab==='Coach'&&<>{coach}<DynamicCalculator key={id+calculatorUtility} initialUtility={calculatorUtility} busy={busy} onSave={v=>saveScenario(v)}/><Card><h2>My experiments</h2><p className="cw-muted text-sm mt-1">Saved estimates, not verified savings or reward claims.</p>{s.experiments.filter(e=>e.householdId===id).length===0?<p className="cw-muted mt-4">No experiments yet. Create one above.</p>:s.experiments.filter(e=>e.householdId===id).map(e=><div key={e.id} className="border-t border-[#e2e9df] pt-3 mt-4 cw-row flex-wrap"><div><strong>{e.title}</strong><p className="cw-muted text-sm">{e.utility} · {e.minutesSaved} min/day · {e.days} days</p></div><div className="text-sm"><strong>{fmt(e.units,2)} {e.utility==='electricity'?'kWh':e.utility==='water'?'kL':'m³'}</strong> · {currency(e.rupees)} · {fmt(e.kgCo2e,2)} kg CO₂e</div></div>)}</Card></>}
 {tab==='Wallet'&&<>
 <section className="cw-hero"><div><p className="text-sm text-[#d4e7d4]">Available simulated Green Points</p><p className="text-5xl font-bold mt-2">{balance}</p><p className="text-sm mt-3 text-[#c5ddc6]">Internal demo points, not certified carbon credits or money.</p></div><Wallet size={48} className="text-[#c8ed9d]"/></section>
 <Card><div className="cw-row flex-wrap"><h2>Period settlement</h2><span className={'cw-status '+(entry?'cw-good':a.hold?'cw-warn':'cw-good')}>{entry?'Settled':a.hold?'Held':'Eligible for demo settlement'}</span></div>
 <div className="grid sm:grid-cols-3 gap-3 mt-5"><div className="cw-inset"><p className="cw-muted text-xs">Signed reduction</p><strong className="cw-metric">{a.complete?fmt((a.expected-a.actual)*FACTOR)+' kg':'—'}</strong></div><div className="cw-inset"><p className="cw-muted text-xs">Conservative reduction</p><strong className="cw-metric">{a.complete?fmt(Math.max(0,a.lowerKg))+' kg':'—'}</strong></div><div className="cw-inset"><p className="cw-muted text-xs">Points this period</p><strong className="cw-metric">{entry?entry.points:a.points}</strong></div></div>
 <p className="text-sm mt-4">{entry?'Period already recorded; a second settlement awards zero.':a.hold??`New improvement: ${a.newPoints} points · sustained maintenance: ${a.maintenancePoints} points.`}</p>
 <p className="cw-muted text-xs mt-2">Demo-only 5% expected-use uncertainty allowance (not a calibrated prediction interval); score multiplier 0.5 + S/100; 1 point/kg, maintenance at 25%, cap 50 per period. All seven readings must be eligible.</p>
 <div className="mt-4"><Button disabled={busy} onClick={settlePeriod}>{entry?'Test duplicate settlement':'Settle closed period'}</Button></div></Card>
 <Card><h2>Transaction history</h2>{!entry?<p className="text-sm cw-muted mt-3">No point transactions for this household.</p>:<div className="cw-row mt-4"><div><strong>Electricity improvement · {periodLabel}</strong><p className="cw-muted text-xs mt-1">{entry.reason} · {dateTime(entry.createdAt)}</p><p className="cw-muted text-xs">New: {entry.newPoints} · maintenance: {entry.maintenancePoints} · score at settlement: {entry.score===null?'—':fmt(entry.score)}</p></div><strong className="text-xl text-[#20836b]">+{entry.points}</strong></div>}</Card></>}
 {tab==='Community'&&<>
 <Card><div className="cw-row flex-wrap"><div><h2>Greenwood Enclave</h2><p className="cw-muted text-sm">Same society · 2BHK · 3 residents · electricity only</p></div><Button secondary onClick={()=>setAdmin(!admin)}>{admin?'Resident view':'RWA view'}</Button></div><div className="grid sm:grid-cols-3 gap-3 mt-4"><div className="cw-inset"><p className="cw-muted text-xs">Simulated households</p><strong className="cw-metric">{s.households.length}</strong></div><div className="cw-inset"><p className="cw-muted text-xs">Comparable complete periods</p><strong className="cw-metric">{completeGroup.length}</strong></div><div className="cw-inset"><p className="cw-muted text-xs">Aggregate estimated reduction</p><strong className="cw-metric">{completeGroup.length>=5?fmt((groupExpected-groupActual)*FACTOR)+' kg':'Suppressed'}</strong></div></div><p className="text-xs cw-muted mt-3">Synthetic data only; aggregate shown for groups of at least five. Excludes incomplete and flagged periods.</p></Card>
 {admin?<Card><h2>RWA feed review</h2><p className="cw-muted text-sm mt-1">Synthetic household identifiers · investigate flags before approval.</p><div className="overflow-x-auto mt-3"><table className="cw-table"><thead><tr><th>Flat</th><th>Coverage</th><th>Flags</th><th>Wallet</th></tr></thead><tbody>{s.households.map(x=>{const e=evaluate(x,s.households);return <tr key={x.id}><td>{x.flat}</td><td>{fmt(e.coverage*100,0)}%</td><td>{e.blockers.length?e.blockers.length+' held':'Complete'}</td><td>{s.ledger.find(y=>y.householdId===x.id)?.points??0}</td></tr>})}</tbody></table></div></Card>:<Card><div className="cw-row"><h2>Comparable peer efficiency</h2><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={h.optIn} disabled={busy||!!entry} onChange={e=>{void mutate('/opt-in',{id,optIn:e.target.checked},'Ranking preference saved.')}}/>Opt in</label></div><p className="cw-muted text-xs mt-3">No real identities; rank based on normalized average electricity within this matched complete cohort. {entry?'Preference locked for settled period.':''}</p>
 {cohort.length<5?<p className="mt-4">Ranking hidden: fewer than five comparable households.</p>:<div className="overflow-x-auto mt-4"><table className="cw-table"><thead><tr><th>Rank</th><th>Household</th><th>Avg daily kWh</th><th>Personal reduction</th></tr></thead><tbody>{[...cohort].sort((x,y)=>usage(x).mean!-usage(y).mean!).map(x=>{const u=usage(x),rank=1+cohort.filter(p=>usage(p).mean!<u.mean!).length;return <tr key={x.id}><td>{rank}</td><td>{x.id===id?'Your household':x.flat}</td><td>{fmt(u.mean!)}</td><td>{fmt(u.reduction??0)}%</td></tr>})}</tbody></table></div>}</Card>}</>}
 <footer className="cw-footer"><span><ShieldCheck size={16}/> Synthetic prototype · {s.policy} · no live integrations</span><Button secondary disabled={busy} onClick={()=>{if(window.confirm('Reset only the synthetic meter demo, experiments and points?')){void mutate('/reset',{confirm:true},'Demo reset. All meter readings restored.');setId('ishita');setTab('Home')}}}><RotateCcw size={14}/> Reset demo</Button></footer>
 </main><nav className="cw-mobile-nav" aria-label="Mobile navigation">{tabs.map(({name,icon:Icon})=><button key={name} className={name===tab?'active':''} onClick={()=>nav(name)}><Icon size={20}/>{name}</button>)}</nav>
 </div>;
}
