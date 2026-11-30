import { NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/request-origin';
import { serverClient } from '@/lib/supabase/server';
import { parseAddress,findCensusLocation } from '@/lib/census-geocoder';
export async function POST(request:Request) {
 const reply=(error:string,status:number)=>NextResponse.json({error},{status,headers:{'Cache-Control':'no-store'}});
 if (!sameOrigin(request)) return reply('This request is not allowed.',403);
 // Bound the body before parsing, including chunked requests.
 const reader=request.body?.getReader();
 if (!reader) return reply('Enter a US street address, city, two-letter state and ZIP.',400);
 let text=''; const decoder=new TextDecoder();let size=0;
 try { while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();return reply('Address is too long.',413);}text+=decoder.decode(value,{stream:true});}text+=decoder.decode(); }catch{return reply('Invalid address request.',400);}
 let address;try{address=parseAddress(JSON.parse(text));}catch{return reply('Invalid address request.',400);}
 if (!address) return reply('Enter a US street number and street, city, two-letter state and ZIP. Venue names alone are not supported.',400);
 try {
 const db=await serverClient(); const {data:{user}}=await db.auth.getUser();
 if (!user) return reply('Please sign in.',401);
 const {data:role,error:roleError}=await db.from('user_roles').select('role').eq('user_id',user.id).maybeSingle();
 if(roleError || !['organizer','admin'].includes(role?.role??''))return reply('Approved organizer access required.',403);
 const quota=await db.rpc('consume_location_lookup');
 if(quota.error)return reply('Address lookup is unavailable. Select the location manually.',503);
 if(!quota.data)return NextResponse.json({error:'Too many lookups. Wait five minutes or select the location manually.'},{status:429,headers:{'Cache-Control':'no-store','Retry-After':'300'}});
 const matches=await findCensusLocation(address);
 return NextResponse.json({matches},{headers:{'Cache-Control':'no-store'}});
 }catch{return reply('Address lookup is unavailable. Try again or select the location manually.',503);}
}
