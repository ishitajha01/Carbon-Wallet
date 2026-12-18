import { useEffect, useState } from 'react';
import { Camera, ChevronRight, Droplets, Flame, Leaf, Sparkles, Zap, Calculator, RotateCcw, Info } from 'lucide-react';
import type { DashboardPayload } from '../api.ts';
import type { ScreenId } from '../../App.tsx';
import { estimateScenario, scenarioDefaults, type CalculatorUtility, type Scenario } from '../scenario.ts';

interface HomeScreenProps {
  dashboard: DashboardPayload | null;
  onNavigate: (screen: ScreenId) => void;
  onResetDemo: () => void;
  resetting: boolean;
  analyticsOnly?: boolean;
}

const actual = [9.5, 8.6, 10.4, 8.8, 9.1, 7.6, 8.2];
const expected = [10.1, 9.8, 10.2, 10.0, 10.4, 9.5, 9.32];
const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const number = (value: number, digits = 1) => value.toLocaleString('en-IN', { maximumFractionDigits: digits });
const inr = (value: number) => '₹' + number(value, 0);

function Trend() {
  return <section id="electricity-trend" className="rounded-3xl border border-[#e2e9df] bg-white p-5 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-bold">Your electricity trend</h2>
      <span className="text-xs font-medium bg-[#f0f4ef] px-3 py-2 rounded-full">Last 7 days</span>
    </div>
    <div className="flex gap-4 mt-4 text-xs text-[#536458]">
      <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-[#20836b]"/>Your usage</span>
      <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-[#c8d9ca]"/>Expected usage</span>
    </div>
    <div className="mt-5 grid grid-cols-[3rem_1fr] gap-2" aria-label="Synthetic last seven days electricity use compared to expected use in kilowatt hours">
      <div className="relative h-44 text-[10px] text-[#617064] tabular-nums">
        {[12,10,8,6,0].map(v => <span key={v} className="absolute right-1 -translate-y-1/2" style={{top: (1-v/12)*100+'%'}}>{v} kWh</span>)}
      </div>
      <div className="relative">
        <div className="absolute inset-x-0 top-0 h-44 pointer-events-none">{[12,10,8,6,0].map(v => <div key={v} className="absolute inset-x-0 border-t border-[#e9eee7]" style={{top:(1-v/12)*100+'%'}}/>)}</div>
        <div className="relative grid grid-cols-7 gap-2 sm:gap-4">
          {labels.map((day,i) => <div className="min-w-0" key={day}>
            <div className="flex justify-center items-end gap-1 h-44">
              <div title={day+': '+actual[i]+' kWh used'} className="w-[36%] max-w-6 bg-[#20836b] rounded-t-md" style={{height:actual[i]/12*100+'%'}}/>
              <div title={day+': '+expected[i]+' kWh expected'} className="w-[36%] max-w-6 bg-[#c8d9ca] rounded-t-md" style={{height:expected[i]/12*100+'%'}}/>
            </div>
            <div className="text-center mt-3 text-xs text-[#536458]">{day}</div>
          </div>)}
        </div>
      </div>
    </div>
    <details className="mt-4 text-xs text-[#536458]">
      <summary className="cursor-pointer font-semibold">View daily values</summary>
      <table className="w-full mt-2 text-left"><thead><tr><th>Day</th><th>Used (kWh)</th><th>Expected (kWh)</th></tr></thead><tbody>{labels.map((day,i)=><tr key={day}><td>{day}</td><td>{actual[i]}</td><td>{expected[i]}</td></tr>)}</tbody></table>
    </details>
  </section>;
}

export function DynamicCalculator({onSave, busy=false, initialUtility='electricity'}: {onSave?: (s:Scenario)=>Promise<boolean>; busy?:boolean; initialUtility?:CalculatorUtility} = {}) {
  const [scenario,setScenario] = useState<Scenario>(() => ({...scenarioDefaults[initialUtility]}));
  const [saved,setSaved] = useState(false);
  const update = (key: 'intensity'|'minutesSaved'|'days'|'rate'|'factor', value: number) => {
    setScenario(s => ({...s,[key]:value})); setSaved(false);
  };
  const output = estimateScenario(scenario);
  const unit = scenario.utility === 'electricity' ? 'kWh' : scenario.utility === 'water' ? 'kL' : 'm³';
  const fields = scenario.utility === 'electricity' ? 'Appliance power (kW)' : scenario.utility === 'water' ? 'Flow rate (litres/min)' : 'Piped gas flow (m³/hour)';
  return <section id="dynamic-calculator" className="cw-calculator rounded-3xl border border-[#e2e9df] bg-white p-5 sm:p-6">
    <div className="flex items-center gap-2"><Calculator size={20} className="text-[#20836b]"/><h2 className="text-lg font-bold">Dynamic calculator</h2></div>
    <p className="text-sm text-[#536458] mt-1">Try a small change and see its estimated impact.</p>
    <div className="flex flex-wrap gap-2 mt-4" role="group" aria-label="Scenario resource">
      {(['electricity','water','gas'] as CalculatorUtility[]).map(u => <button key={u} type="button" aria-pressed={scenario.utility===u} onClick={()=>{setScenario({...scenarioDefaults[u]});setSaved(false)}} className={'capitalize rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer '+(scenario.utility===u?'bg-[#173f35] text-white':'bg-[#f0f4ef] text-[#40564a]')}>{u}</button>)}
    </div>
    <div className="grid sm:grid-cols-2 gap-5 mt-5">
      <div>
        <label className="text-xs font-semibold text-[#536458]">{fields}<input type="number" min="0" max="10000" step=".01" value={scenario.intensity} onChange={e=>update('intensity',Math.min(10000,Math.max(0,Number(e.target.value)||0)))} className="block w-full mt-2 border border-[#d9e4d8] rounded-xl p-3 text-base text-[#173f35]"/></label>
        <label className="block mt-4 text-sm font-semibold">Minutes reduced per day <span className="float-right text-[#20836b]">{scenario.minutesSaved} min</span><input className="block w-full mt-3 accent-[#20836b]" type="range" min="0" max="180" step="5" value={scenario.minutesSaved} onChange={e=>update('minutesSaved',Number(e.target.value))}/></label>
        <label className="block mt-4 text-sm font-semibold">Days per month <span className="float-right text-[#20836b]">{scenario.days}</span><input className="block w-full mt-3 accent-[#20836b]" type="range" min="0" max="31" value={scenario.days} onChange={e=>update('days',Number(e.target.value))}/></label>
        <details className="mt-4 text-xs text-[#536458]"><summary className="cursor-pointer font-semibold">Edit estimate assumptions</summary><div className="grid grid-cols-2 gap-2 mt-3">{(['rate','factor'] as const).map(k=><label key={k}>{k==='rate'?'₹ / '+unit:'kg CO₂e / '+unit}<input type="number" min="0" max="10000" step=".01" className="block w-full border border-[#d9e4d8] rounded-lg p-2 mt-1" value={scenario[k]} onChange={e=>update(k,Math.min(10000,Math.max(0,Number(e.target.value)||0)))}/></label>)}</div><p className="mt-2">Sample factors and flat marginal rates; actual tariffs and supplier factors vary. Gas scenario uses piped-gas volume, not mass.</p></details>
      </div>
      <div aria-live="polite" className="bg-[#eaf3e9] rounded-2xl p-5 flex flex-col justify-between">
        <div><p className="text-sm text-[#536458]">Estimated savings over {scenario.days} days</p><p className="mt-2 text-4xl font-bold text-[#173f35]">{number(output.units,2)} <span className="text-xl">{unit}</span></p>
          <div className="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-[#cedecb]"><div><p className="text-xs text-[#536458]">Cost</p><p className="text-xl font-bold">{inr(output.rupees)}</p></div><div><p className="text-xs text-[#536458]">Emissions</p><p className="text-xl font-bold">{number(output.kgCo2e,2)} kg</p></div></div>
        </div><p className="mt-4 text-xs text-[#536458]">What-if estimate only. Does not affect your score or points.</p>
        <button type="button" disabled={busy} onClick={async()=>{if(onSave){setSaved(await onSave(scenario))}else setSaved(true)}} className="mt-4 disabled:opacity-50 bg-[#173f35] text-white rounded-xl p-3 text-sm font-semibold cursor-pointer">{saved?'Experiment saved':'Try this experiment'}</button>
      </div>
    </div>
  </section>;
}

export function HomeScreen({ dashboard, onNavigate, onResetDemo, resetting, analyticsOnly = false }: HomeScreenProps) {
  const [answer,setAnswer] = useState<'yes'|'no'|null>(null);
  useEffect(()=>{if(analyticsOnly) document.getElementById('electricity-trend')?.scrollIntoView({behavior:'smooth',block:'start'});},[analyticsOnly]);
  return <div className="space-y-5 max-w-5xl mx-auto">
    <div className="flex items-start justify-between gap-4">
      <div><h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Good morning, Ishita</h1><p className="text-sm mt-1 text-[#536458]">Your household · December 2026</p></div>
      <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[#815a21] bg-[#fff3d9] rounded-full px-3 py-1.5"><Info size={13}/>Demo data</span>
    </div>
    <section className="relative overflow-hidden rounded-[28px] bg-[#173f35] text-white p-6 sm:p-8 flex items-center justify-between gap-4">
      <div className="relative z-10"><p className="text-sm text-[#d8ebd8] font-medium">Household sustainability score</p><p className="mt-2 text-5xl sm:text-6xl font-bold tracking-tight">78<span className="text-2xl text-[#a9d6b2]">/100</span></p><p className="mt-3 text-sm font-semibold text-[#c4e7a6]">↑ 6 points this month</p><p className="mt-2 text-xs sm:text-sm text-[#d5e7d6]">Better than 72% of comparable households</p></div>
      <div className="hidden min-[370px]:grid shrink-0 place-items-center rounded-full w-24 h-24 sm:w-32 sm:h-32 p-2" style={{background:'conic-gradient(#c3ed9c 78%, #3b6252 0)'}}><div className="w-full h-full rounded-full bg-[#173f35] grid place-items-center"><Leaf className="text-[#c3ed9c] w-10 h-10 sm:w-14 sm:h-14" strokeWidth={1.5}/></div></div>
    </section>
    <section aria-label="Today's consumption">
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {[{label:'Electricity',value:'8.2',unit:'kWh',change:'↓ 12%',icon:Zap,background:'bg-[#fff3d2]',color:'text-[#99701c]'},{label:'Water',value:'420',unit:'L',change:'↓ 8%',icon:Droplets,background:'bg-[#e4f1f9]',color:'text-[#36718e]'},{label:'Gas',value:'0.4',unit:'kg',change:'↑ 5%',icon:Flame,background:'bg-[#fceade]',color:'text-[#a7623b]'}].map(item=><div key={item.label} className="bg-white rounded-2xl border border-[#e2e9df] p-3 sm:p-5 min-w-0"><div className={'w-9 h-9 grid place-items-center rounded-xl '+item.background+' '+item.color}><item.icon size={19}/></div><p className="mt-3 text-xs sm:text-sm text-[#536458]">{item.label}</p><p className="mt-1 text-xl sm:text-3xl font-bold tracking-tight whitespace-nowrap">{item.value} <span className="text-xs sm:text-base font-medium">{item.unit}</span></p><span className={'inline-flex mt-2 text-xs font-semibold '+(item.change.startsWith('↑')?'text-[#a7623b]':'text-[#20836b]')}>{item.change}</span></div>)}
      </div>
      <p className="mt-2 text-xs text-[#536458]">Today's consumption vs. comparable-day baseline</p>
    </section>
    <section className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2 sm:gap-4">
      {[['Estimated monthly bill','₹2,340'],['Estimated CO₂e avoided','24.8 kg'],['Green points','240']].map(([label,value])=><div className="bg-white rounded-2xl border border-[#e2e9df] p-4" key={label}><p className="text-xs sm:text-sm text-[#536458]">{label}</p><p className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight">{value}</p>{label==='Green points'&&<p className="text-xs text-[#536458] mt-1">Simulated balance</p>}</div>)}
    </section>
    <div className="grid lg:grid-cols-[1.6fr_1fr] gap-5 items-start">
      <Trend/>
      <div className="space-y-5">
        <section className="rounded-3xl p-5 bg-[#edf5e9] border border-[#d6e6d4]">
          <div className="flex items-center gap-2"><Sparkles size={19} className="text-[#20836b]"/><h2 className="font-bold">Your AI sustainability coach</h2></div>
          <p className="mt-3 text-sm leading-relaxed">{answer==='yes'?'Thanks for confirming. This could explain the simulated overnight spike; no waste is assumed.':answer==='no'?'Thanks. Review the meter or check for a running tap. This is an anomaly prompt, not a confirmed leak.':'Your overnight water consumption was unusually high yesterday. Was anyone using water during the night?'}</p>
          <p className="mt-2 text-[11px] text-[#536458]">Simulated sub-daily example</p>
          <div className="flex flex-wrap gap-2 mt-4">
            <button type="button" aria-pressed={answer==='yes'} onClick={()=>setAnswer('yes')} className="px-3 py-2 rounded-lg bg-white border border-[#d6e6d4] text-xs font-semibold cursor-pointer">Yes</button>
            <button type="button" aria-pressed={answer==='no'} onClick={()=>setAnswer('no')} className="px-3 py-2 rounded-lg bg-white border border-[#d6e6d4] text-xs font-semibold cursor-pointer">No</button>
            <button type="button" onClick={()=>onNavigate('coach')} className="px-3 py-2 rounded-lg bg-[#173f35] text-white text-xs font-semibold cursor-pointer">Investigate <ChevronRight size={12} className="inline"/></button>
          </div>
        </section>
        <section className="rounded-3xl bg-white border border-[#e2e9df] p-5">
          <div className="flex items-center justify-between gap-2"><h2 className="font-bold">Household data completeness</h2><strong className="text-[#20836b] text-2xl">65%</strong></div>
          <p className="mt-2 text-sm text-[#536458]">Complete your profile for better recommendations.</p>
          <div className="mt-4 rounded-full bg-[#edf2eb] h-2.5" role="progressbar" aria-label="Example profile completeness" aria-valuenow={65} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-[#20836b] w-[65%]"/></div>
        </section>
      </div>
    </div>
    <DynamicCalculator/>
    <section className="bg-white border border-[#e2e9df] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
      <div><p className="font-semibold text-sm">Bill history &amp; evidence</p><p className="text-xs text-[#536458]">{dashboard ? dashboard.household.nickname + ' · ' + dashboard.bills.length + ' submitted bills · existing prototype' : 'Bill service unavailable · dashboard preview still available'}</p></div>
      <div className="flex gap-2 flex-wrap"><button onClick={()=>onNavigate('scan')} type="button" className="flex gap-2 items-center rounded-xl bg-[#edf5e9] px-3 py-2 text-sm font-semibold cursor-pointer"><Camera size={16}/>Scan bill</button><button onClick={onResetDemo} disabled={resetting || !dashboard} type="button" className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[#536458] cursor-pointer disabled:opacity-50"><RotateCcw size={14}/>{resetting?'Resetting…':'Reset demo'}</button></div>
    </section>
  </div>;
}

