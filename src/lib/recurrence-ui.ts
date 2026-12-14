export type RecurrenceRule = {
  frequency: string; interval: number; weekdays: number[];
  monthly: string; ending: string; count: number; until: string;
};
export const defaultRecurrence: RecurrenceRule = {frequency:'weekly',interval:1,weekdays:[],monthly:'date',ending:'open',count:6,until:''};
export const weekdays = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export function recurrenceChoice(rule: RecurrenceRule | null): string {
  if(!rule)return 'once';
  if(rule.interval===1 && rule.frequency==='weekly')return rule.weekdays.length>1?'multiple':'weekly';
  if(rule.interval===2 && rule.frequency==='weekly' && rule.weekdays.length<=1)return 'biweekly';
  return rule.interval===1 && ['daily','monthly'].includes(rule.frequency)?rule.frequency:'custom';
}
export function chooseRecurrence(choice:string,start:string,previous:RecurrenceRule|null):RecurrenceRule|null {
  if(choice==='once')return null;
  const date=new Date(start);
  const weekday=Number.isFinite(+date)?date.getDay():1;
  return {...defaultRecurrence,ending:previous?.ending??'open',count:previous?.count??6,until:previous?.until??'',
    frequency:choice==='daily'?'daily':choice==='monthly'?'monthly':'weekly',interval:choice==='biweekly'?2:1,
    weekdays:choice==='multiple' && (previous?.weekdays.length??0)>1 ? previous!.weekdays : [weekday]};
}
export function recurrenceSummary(rule:RecurrenceRule|null,start:string):string {
  if(!rule)return 'One-time event';
  const date=new Date(start);
  const valid=Number.isFinite(+date);
  const time=valid?date.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}).replace(/\s+(AM|PM)/,'\u00a0$1'):'';
  let pattern=rule.frequency==='daily'?(rule.interval===1?'Every day':`Every ${rule.interval} days`):rule.frequency==='weekly'
    ? `${rule.interval===1?'Every':`Every ${rule.interval} weeks on`} ${[...rule.weekdays].sort((a,b)=>a-b).map(d=>weekdays[d]).join(' and ')}`
    : `${rule.monthly==='ordinal' && valid ? ['First','Second','Third','Fourth','Fifth'][Math.floor((date.getDate()-1)/7)]+' '+weekdays[date.getDay()] : valid?'Day '+date.getDate():'Same date'} of ${rule.interval===1?'every month':`every ${rule.interval} months`}`;
  if(time)pattern+=' at '+time;
  if(rule.ending==='until' && rule.until)pattern+=' through '+new Date(rule.until+'T12:00:00').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'});
  if(rule.ending==='count')pattern+=` · ${rule.count} occurrences`;
  return pattern;
}

const dayMilliseconds = 86_400_000;

export function scheduleDayOffset(start: string, end: string): number {
  const difference = Date.parse(end.slice(0, 10) + "T00:00:00Z") -
    Date.parse(start.slice(0, 10) + "T00:00:00Z");
  return Number.isFinite(difference) ? Math.max(0, difference / dayMilliseconds) : 0;
}

export function scheduleEndDate(start: string, days: number): string {
  const date = Date.parse(start.slice(0, 10) + "T00:00:00Z") + days * dayMilliseconds;
  return Number.isFinite(date) && Number.isInteger(days) && days >= 0
    ? new Date(date).toISOString().slice(0, 10)
    : "";
}
