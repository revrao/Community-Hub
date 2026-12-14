import { test } from 'node:test';
import assert from 'node:assert/strict';
import { horizonReminder, type SeriesHorizon } from '../src/lib/series-horizon.ts';
const now=new Date('2027-06-01T12:00:00Z');
const series:SeriesHorizon={id:'series',status:'approved',local_start:'2027-01-01T09:00:00',generated_through:'2027-06-20',cancelled_from:null,rule:{ending:'open'}};
test('approaching, threshold, expired and extended horizons use a deterministic calendar clock',()=>{
 assert.equal(horizonReminder(series,[],now),19);
 assert.equal(horizonReminder({...series,generated_through:'2027-07-01'},[],now),30);
 assert.equal(horizonReminder({...series,generated_through:'2027-07-02'},[],now),null);
 assert.equal(horizonReminder({...series,generated_through:'2027-05-30'},[],now),-2);
 assert.equal(horizonReminder({...series,generated_through:'2027-06-01'},[],now),0);
 assert.equal(horizonReminder({...series,generated_through:'2027-11-28'},[],now),null);
});
test('one-time, cancelled, rejected and missing metadata have no reminder',()=>{
 assert.equal(horizonReminder(null,[],now),null);
 for(const status of ['cancelled','rejected'])assert.equal(horizonReminder({...series,status},[],now),null);
 assert.equal(horizonReminder({...series,generated_through:null},[],now),null);
 assert.equal(horizonReminder({...series,cancelled_from:'2027-06-10'},[],now),null);
});
test('natural date/count endings and maximum supported lifetime suppress extension',()=>{
 assert.equal(horizonReminder({...series,rule:{ending:'until',until:'2027-06-15'}},[],now),null);
 assert.equal(horizonReminder({...series,rule:{ending:'until',until:'2027-12-01'}},[],now),19);
 const counted={...series,rule:{ending:'count',count:2}};
 // Cancelled and modified occurrences still count as generated slots.
 assert.equal(horizonReminder(counted,[{series_id:'series'},{series_id:'series'}],now),null);
 assert.equal(horizonReminder(counted,[{series_id:'series'},{series_id:'other'}],now),19);
 assert.equal(horizonReminder({...series,local_start:'2022-01-01'},[],now),null);
});
