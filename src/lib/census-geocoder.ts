import { validLocation } from './event-location.ts';
const states=new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR VI GU AS MP'.split(' '));
export type AddressInput = {street:string;city:string;state:string;zip:string};
export function parseAddress(value: unknown): AddressInput | null {
 if (!value || typeof value !== 'object') return null;
 const v=value as Record<string,unknown>;
 if (['street','city','state','zip'].some(k=>typeof v[k]!=='string')) return null;
 const a=Object.fromEntries(Object.entries(v).filter(([k])=>['street','city','state','zip'].includes(k)).map(([k,s])=>[k,(s as string).trim()])) as AddressInput;
 if (!/^\d+[\w -]*\s+\S/.test(a.street) || a.street.length>180 || !a.city || a.city.length>80 || Object.values(a).some(s=>/[\u0000-\u001f\u007f]/.test(s)) || !states.has(a.state.toUpperCase()) || !/^\d{5}(-\d{4})?$/.test(a.zip)) return null;
 return {...a,state:a.state.toUpperCase()};
}
export async function findCensusLocation(address: AddressInput, fetcher:typeof fetch=fetch) {
 const url=new URL('https://geocoding.geo.census.gov/geocoder/locations/address');
 for (const [key,value] of Object.entries({...address,benchmark:'Public_AR_Current',format:'json'})) url.searchParams.set(key,value);
 const response=await fetcher(url,{signal:AbortSignal.timeout(8000),cache:'no-store',redirect:'error'});
 if (!response.ok) throw Error('Address lookup is unavailable. Try again or select the location manually.');
 const body=await response.json();
 const matches=body?.result?.addressMatches;
 if (!Array.isArray(matches)) throw Error('Address lookup returned an invalid response. Select the location manually.');
 return matches.slice(0,5).flatMap((m: {matchedAddress?:unknown;coordinates?:{x?:unknown;y?:unknown}})=>{
 const p={latitude:m.coordinates?.y,longitude:m.coordinates?.x};
 return typeof p.latitude==='number' && typeof p.longitude==='number' && validLocation(p as {latitude:number;longitude:number}) && typeof m.matchedAddress==='string' && m.matchedAddress.length<=300 ? [{latitude:p.latitude,longitude:p.longitude,address:m.matchedAddress}] : [];
 });
}
