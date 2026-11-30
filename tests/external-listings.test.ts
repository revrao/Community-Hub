import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventActions, safeEventWebsite} from '../src/lib/event-actions.ts';
import {eventFromRow,filterEvents} from '../src/lib/data.ts';
import {parseAddress,findCensusLocation} from '../src/lib/census-geocoder.ts';
const address={street:'4600 Silver Hill Rd',city:'Suitland',state:'MD',zip:'20746'};
test('only unambiguous HTTPS event links without credentials are shown', () => {
  assert.equal(safeEventWebsite('https://example.org/event?q=1'), 'https://example.org/event?q=1');
  for (const value of ['javascript:alert(1)', 'http://example.org/', 'https:///example.org/',
    'https://example.org@other.example/', 'https://example.org\\@other.example/', 'https://']) {
    assert.equal(safeEventWebsite(value), null);
  }
});
test('Census input requires US street address parts, not venue-only search',()=>{
 assert.deepEqual(parseAddress(address),address);
 for(const v of [null,{}, {...address,street:'Central Library'},{...address,state:'California'},{...address,zip:'SW1A 1AA'},{...address,street:'1'.repeat(181)}])assert.equal(parseAddress(v),null);
});
test('Census lookup makes one bounded request to fixed free provider and returns candidate coordinates',async()=>{
 let count=0;
 const fetcher:typeof fetch=async(input,options)=>{
  count++;const url=new URL(String(input));assert.equal(url.origin,'https://geocoding.geo.census.gov');assert.equal(url.pathname,'/geocoder/locations/address');assert.equal(url.searchParams.get('street'),address.street);assert.equal(url.searchParams.get('benchmark'),'Public_AR_Current');assert.equal(options?.cache,'no-store');assert.equal(options?.redirect,'error');assert.ok(options?.signal);
  return Response.json({result:{addressMatches:[{matchedAddress:'4600 SILVER HILL RD, SUITLAND, MD, 20746',coordinates:{x:-76.93,y:38.84}},{matchedAddress:'invalid',coordinates:{x:999,y:200}}]}});
 };
 assert.deepEqual(await findCensusLocation(address,fetcher),[{latitude:38.84,longitude:-76.93,address:'4600 SILVER HILL RD, SUITLAND, MD, 20746'}]);assert.equal(count,1);
});
test('Census empty results, unavailable, timeout and malformed responses do not invent coordinates',async()=>{
 assert.deepEqual(await findCensusLocation(address,async()=>Response.json({result:{addressMatches:[]}})),[]);
 for(const fetcher of [async()=>new Response('',{status:503}),async()=>Response.json({error:'bad'}),async()=>{throw new DOMException('timeout','TimeoutError');}])await assert.rejects(()=>findCensusLocation(address,fetcher));
});
test('view-only listings preserve discovery and saving but never show registration actions',()=>{
 const event=eventFromRow({id:'external',organizer_id:'creator',organizer_name:'External host',external_organizer:'External host',external_organization:'Neighborhood Group',registration_mode:'view_only',title:'Public workshop',category:'education',starts_at:'2030-12-01T18:00:00Z',ends_at:'2030-12-01T20:00:00Z',timezone:'America/Los_Angeles',location_name:'Library',address:'Street',latitude:34,longitude:-118,capacity:1,status:'approved'});
 assert.equal(event.organizer,'External host');assert.equal(event.externalOrganization,'Neighborhood Group');
 for(const registration of [null,'registered','cancelled'] as const){const actions=eventActions(event,registration,10,new Date('2030-01-01'));assert.equal(actions.register,false);assert.equal(actions.cancel,false);}
 assert.equal(eventActions(event,null,null,new Date('2030-01-01')).save,true);
 assert.equal(filterEvents([event],'workshop',['education'],'any','any',null,new Date('2030-01-01')).length,1);
 assert.equal(eventFromRow({...event,id:'legacy',category:'volunteering',starts_at:event.startsAt,ends_at:event.endsAt,organizer_id:'creator'}).registrationMode,'communityhub');
});
