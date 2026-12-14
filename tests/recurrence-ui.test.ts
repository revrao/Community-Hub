import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseRecurrence,defaultRecurrence,recurrenceChoice,recurrenceSummary} from '../src/lib/recurrence-ui.ts';
const start='2027-03-01T19:00';
test('standard choices reuse existing rule types and start weekday',()=>{
 assert.equal(chooseRecurrence('once',start,null),null);
 for(const choice of ['daily','weekly','biweekly','monthly']){
  const rule=chooseRecurrence(choice,start,null)!;
  assert.equal(recurrenceChoice(rule),choice);
  assert.equal(rule.ending,'open');assert.deepEqual(rule.weekdays,[1]);
 }
 assert.equal(chooseRecurrence('biweekly',start,null)!.interval,2);
});
test('multiple weekdays support two through six days and automatic readable summaries',()=>{
 for(let count=2;count<=6;count++){
  const rule={...defaultRecurrence,weekdays:Array.from({length:count},(_,i)=>i+1)};
  assert.equal(recurrenceChoice(rule),'multiple');
  assert.match(recurrenceSummary(rule,start),/Monday/);
 }
 assert.equal(recurrenceSummary({...defaultRecurrence,weekdays:[1,4]},start),'Every Monday and Thursday at 7:00\u00a0PM');
});
test('existing advanced intervals and count endings survive viewing and explicit frequency changes',()=>{
 const rule={...defaultRecurrence,interval:3,ending:'count',count:17,weekdays:[1]};
 assert.equal(recurrenceChoice(rule),'custom');
 assert.equal(chooseRecurrence('daily',start,rule)!.count,17);
 assert.equal(chooseRecurrence('daily',start,rule)!.ending,'count');
 assert.match(recurrenceSummary(rule,start),/17 occurrences/);
});
test('daily, monthly ordinal, ongoing and optional end summaries',()=>{
 assert.match(recurrenceSummary({...defaultRecurrence,frequency:'daily'},start),/^Every day/);
 assert.match(recurrenceSummary({...defaultRecurrence,frequency:'monthly',monthly:'ordinal'},'2027-03-07T10:00'),/^First Sunday of every month at 10:00/);
 assert.match(recurrenceSummary({...defaultRecurrence,ending:'until',until:'2027-03-27'},start),/through March 27, 2027/);
 assert.equal(recurrenceSummary(null,start),'One-time event');
});

test('overnight and multi-day offsets use calendar dates across DST and month boundaries', async () => {
 const { scheduleDayOffset, scheduleEndDate } = await import('../src/lib/recurrence-ui.ts');
 assert.equal(scheduleDayOffset('2027-03-13T23:00','2027-03-14T02:00'),1);
 assert.equal(scheduleDayOffset('2027-03-13T23:00','2027-03-16T02:00'),3);
 assert.equal(scheduleEndDate('2027-03-13',3),'2027-03-16');
 assert.equal(scheduleEndDate('2028-02-28',2),'2028-03-01');
 assert.equal(scheduleEndDate('2027-03-13',0),'2027-03-13');
 assert.equal(scheduleEndDate('',1),'');
});
