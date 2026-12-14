"use client";
import { useEffect, useState, type ReactNode } from "react";
import { recurrenceChoice, chooseRecurrence, recurrenceSummary, weekdays, type RecurrenceRule } from '@/lib/recurrence-ui';
export { defaultRecurrence, type RecurrenceRule } from '@/lib/recurrence-ui';
export function RecurrenceControls({rule,onChange,start,startDate,times,defaultWeekday=true}:{startDate:ReactNode;times:ReactNode;defaultWeekday?:boolean;rule:RecurrenceRule|null;onChange:(rule:RecurrenceRule|null)=>void;start:string}) {
  const [selectedChoice,setSelectedChoice]=useState<string|null>(null);
  const [weekdaysTouched,setWeekdaysTouched]=useState(false);
  useEffect(()=>{
    const selected=new Date(start);
    if(defaultWeekday && !weekdaysTouched && rule?.frequency==="weekly" && Number.isFinite(+selected))onChange({...rule,weekdays:[selected.getDay()]});
  },[start]);
  const choice=selectedChoice ?? recurrenceChoice(rule);
  const update=(patch:Partial<RecurrenceRule>)=>rule && onChange({...rule,...patch});
  const date=new Date(start);
  const invalidWeekday=rule?.frequency==='weekly' && (!rule.weekdays.length || Number.isFinite(+date) && !rule.weekdays.includes(date.getDay()));
  const advanced=rule && (choice==='custom' || rule.ending==='count');
  return <div className="stack recurrence-form">
    <label>Repeats<select value={choice} onChange={e=>{setSelectedChoice(e.target.value);setWeekdaysTouched(false);onChange(chooseRecurrence(e.target.value,start,rule));}}>
      <option value="once">Does not repeat</option><option value="daily">Daily</option><option value="weekly">Weekly</option>
      <option value="multiple">Multiple days a week</option><option value="biweekly">Every two weeks</option><option value="monthly">Monthly</option>
      {choice==='custom' && <option value="custom">Custom schedule</option>}
    </select></label>
    {rule && <>
      {rule.frequency==='weekly' && <fieldset><legend>{choice==='multiple'?'Days of the week':'Day of the week'}</legend>
        <div className="row wrap recurrence-weekdays">{[1,2,3,4,5,6,0].map(day=><button type="button" key={day} className="btn outline" aria-label={weekdays[day]} aria-pressed={rule.weekdays.includes(day)} onClick={()=>{setWeekdaysTouched(true);update({weekdays:choice==='weekly'||choice==='biweekly'?[day]:rule.weekdays.includes(day)?rule.weekdays.filter(d=>d!==day):[...rule.weekdays,day]});}}>{weekdays[day].slice(0,3)}</button>)}</div>
        {invalidWeekday && <p className="small" role="alert">Include the start date’s weekday, or change the start date.</p>}
      </fieldset>}
      {rule.frequency==='monthly' && <label>Repeat on<select value={rule.monthly} onChange={e=>update({monthly:e.target.value})}><option value="date">Same calendar date</option><option value="ordinal">Same weekday of the month</option></select></label>}
      <div className="two-inputs">{startDate}{!advanced && <label>End date (optional)<input type="date" min={start.slice(0,10)} value={rule.ending==='until'?rule.until:''} onChange={e=>update({until:e.target.value,ending:e.target.value?'until':'open'})}/></label>}</div>
      {advanced && <details><summary>Existing advanced schedule</summary>
        <p className="small muted">Your saved interval and ending are preserved.</p>
        <label>Interval<input required type="number" min={1} max={12} value={rule.interval} onChange={e=>update({interval:Number(e.target.value)})}/></label>
        <label>Ending<select value={rule.ending} onChange={e=>update({ending:e.target.value})}><option value="open">Ongoing</option><option value="until">End date</option><option value="count">Number of dates</option></select></label>
        {rule.ending==='count' && <label>Number of dates<input required type="number" min={1} max={180} value={rule.count} onChange={e=>update({count:Number(e.target.value)})}/></label>}
        {rule.ending==='until' && <label>End date<input required type="date" min={start.slice(0,10)} value={rule.until} onChange={e=>update({until:e.target.value})}/></label>}
      </details>}
      {times}
      {!advanced && <p className="small muted">Leave the end date blank for an ongoing series.</p>}
      <p className="recurrence-summary" aria-live="polite">{recurrenceSummary(rule,start)}</p>
    </>}
  </div>;
}
