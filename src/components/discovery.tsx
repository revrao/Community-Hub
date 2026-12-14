"use client";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Explore } from "./explore";
export function Discovery(props: ComponentProps<typeof Explore>) {
  const [data,setData] = useState({events:props.events,error:props.error});
  const [loading,setLoading] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(()=>{setData({events:props.events,error:props.error});return ()=>controller.current?.abort();},[props.events,props.error]);
  const changeDate = async (date:string) => {
    controller.current?.abort();
    const request = new AbortController(); controller.current=request;
    setLoading(true); setData({events:[],error:""});
    try {
      const response = await fetch("/api/events/discover?date="+encodeURIComponent(date),{signal:request.signal,cache:"no-store"});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load this date range.");
      setData(result);
    } catch(error) {
      if(!request.signal.aborted)setData({events:[],error:error instanceof Error?error.message:"Unable to load events."});
    } finally { if(!request.signal.aborted)setLoading(false); }
  };
  return <Explore {...props} {...data} loadingEvents={loading} onDateChange={date=>void changeDate(date)}/>;
}
