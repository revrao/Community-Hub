"use client";
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';
type Occurrence={id:string;starts_at:string;timezone:string;recurrence_summary:string};
export function SeriesDates({id}:{id:string}) {
  const router=useRouter();
  const [dates,setDates]=useState<Occurrence[]>([]);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    let active=true;
    void browserClient().rpc('event_series_dates',{p_event_id:id}).then(({data,error}:{data:Occurrence[]|null;error:unknown})=>{
      if(active){setDates(data??[]);setError(error?'Upcoming dates could not be loaded.':'');setLoading(false);}
    });
    return ()=>{active=false;};
  },[id]);
  const format=(date:Occurrence)=>new Date(date.starts_at).toLocaleString('en-US',{timeZone:date.timezone,dateStyle:'medium',timeStyle:'short'});
  if(!loading && !dates.length && !error)return null;
  return <section className="card card-pad series-date-picker"><h2>Recurring event</h2>
    {dates[0] && <><p>{dates[0].recurrence_summary}</p><p className="small muted">Next available · {format(dates[0])}</p>
      <label>Choose a date<select value={dates.some(date=>date.id===id)?id:''} onChange={e=>{if(e.target.value)router.push('/events/'+e.target.value,{scroll:false});}}>
        {!dates.some(date=>date.id===id) && <option value="">Viewing a past occurrence</option>}
        {dates.map(date=><option key={date.id} value={date.id}>{format(date)}</option>)}
      </select></label><p className="small muted">Each date has its own event details.</p></>}
    {loading && <p role="status">Loading upcoming dates…</p>}{error && <p role="status">{error}</p>}
  </section>;
}
