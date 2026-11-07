import { test } from "node:test";
import assert from "node:assert/strict";
import { createCalendar, calendarAvailable } from "../src/lib/calendar.ts";
import { verifiedMinutes } from "../src/lib/attendance-review.ts";
const event = {id:"event-1",title:"Neighbors, together; café",startsAt:"2026-11-01T01:30:00-07:00",endsAt:"2026-11-01T01:30:00-08:00",place:"Park, west",address:"12 Main; Los Angeles",description:"Bring water\\supplies\r\nEND:VEVENT\r\nBEGIN:VEVENT"};
test("calendar export uses actual UTC instants across DST and a stable event UID",()=>{
 const result=createCalendar(event,false,new Date("2026-10-31T12:00:00Z"));
 assert.match(result,/DTSTART:20261101T083000Z\r\nDTEND:20261101T093000Z/);
 assert.match(result,/UID:event-1@communityhub/);
 assert.match(result,/DTSTAMP:20261031T120000Z/);
 assert.ok(result.endsWith("END:VCALENDAR\r\n"));
});
test("calendar text escaping prevents content-line injection and preserves Unicode with octet-safe folding",()=>{
 const result=createCalendar({...event,title:event.title+" 🌳".repeat(80)});
 const unfolded=result.replace(/\r\n /g,"");
 assert.match(unfolded,/SUMMARY:Neighbors\\, together\\; café/);
 assert.ok(unfolded.includes("DESCRIPTION:Bring water\\\\supplies\\nEND:VEVENT\\nBEGIN:VEVENT"));
 assert.equal(result.split("\r\n").filter(l=>l==="BEGIN:VEVENT").length,1);
 for(const line of result.split("\r\n")) assert.ok(new TextEncoder().encode(line).length<=75);
 assert.equal(new TextDecoder("utf-8",{fatal:true}).decode(new TextEncoder().encode(result)),result);
});
test("invalid calendar schedules are unavailable and demo exports clearly identify fictional events",()=>{
 assert.equal(calendarAvailable({...event,endsAt:event.startsAt}),false);
 assert.throws(()=>createCalendar({...event,startsAt:"invalid"}));
 const result=createCalendar(event,true).replace(/\r\n /g,"");
 assert.match(result,/SUMMARY:\[DEMO\]/); assert.match(result,/Do not attend/);
 assert.match(result,/STATUS:TENTATIVE/);assert.match(result,/TRANSP:TRANSPARENT/);
 assert.doesNotMatch(result,/BEGIN:VALARM|ATTENDEE:/);
});
test("volunteer minutes must be explicit whole minutes within the event duration",()=>{
 for(const value of ["", " ", "-1", "1.5", "121", "NaN"]) assert.throws(()=>verifiedMinutes(value,true,120));
 assert.equal(verifiedMinutes("0",true,120),0); // UI additionally requires explicit zero-minute confirmation.
 assert.equal(verifiedMinutes("90",true,120),90);
 assert.equal(verifiedMinutes("",false,120),0);
});
