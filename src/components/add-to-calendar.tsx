"use client";
import type { Event } from "@/lib/data";
import { calendarAvailable, createCalendar } from "@/lib/calendar";
export function AddToCalendar({event, demo = false}: { event: Event; demo?: boolean }) {
  if (!calendarAvailable(event)) return null;
  return <button type="button" className="btn outline calendar-action" onClick={() => {
    const blob = new Blob([createCalendar(event,demo)], {type:"text/calendar;charset=utf-8"});
    const url = URL.createObjectURL(blob), anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${demo ? "demo-" : ""}communityhub-event.ics`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  }}>{demo ? "Add demo event to calendar" : "Add to Calendar"}</button>;
}
