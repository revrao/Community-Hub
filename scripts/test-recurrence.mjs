// Isolated PostgreSQL engine only. Does not read environment files or contact Supabase.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite();
let checks = 0;
const check = (actual, expected) => {
  assert.deepEqual(actual, expected);
  checks++;
};
try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb not null default '{}');
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;
 create table auth.identities(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),provider text,identity_data jsonb default '{}');
 create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean default false,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,owner_id text,metadata jsonb,unique(bucket_id,name));
 alter table storage.objects enable row level security;
 grant usage on schema storage to anon,authenticated;grant select on storage.objects to anon,authenticated;grant insert,update,delete on storage.objects to authenticated;`);
  const permissionMigration = "202612150015_recurring_external_listing_permissions.sql";
  for (const file of (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql") && f !== permissionMigration)
    .sort())
    await db.exec(await readFile("supabase/migrations/" + file, "utf8"));

  const owner="30000000-0000-4000-8000-000000000001", other="30000000-0000-4000-8000-000000000002",
   admin="30000000-0000-4000-8000-000000000003", member="30000000-0000-4000-8000-000000000004";
  await db.exec(`insert into auth.users(id) values('${owner}'),('${other}'),('${admin}'),('${member}');
    insert into public.user_roles(user_id,role) values('${owner}','organizer'),('${other}','organizer'),('${admin}','admin');`);
  async function as(id,sql){await db.exec(`reset role;set role ${id?"authenticated":"anon"};select set_config('request.jwt.claim.sub','${id??""}',false)`);return (await db.query(sql)).rows;}
  async function denied(id,sql){await assert.rejects(()=>as(id,sql));checks++;}
  const literal=value=>"'"+JSON.stringify(value).replaceAll("'","''")+"'::jsonb";
  const rule={frequency:"daily",interval:1,ending:"count",count:6};
  const dates=async(start,r,through="2028-06-01")=>{
    await db.exec("reset role");
    return (await db.query(`select local_start::text as date from communityhub_private.recurrence_dates('${start}',${literal(r)},'${through}')`)).rows.map(row=>row.date);
  };
  check((await dates("2028-02-27 09:00",rule)).length,6);
  check((await dates("2028-02-27 09:00",rule))[2],"2028-02-29 09:00:00");
  check(await dates("2028-01-31 09:00",{...rule,frequency:"monthly",count:3}),["2028-01-31 09:00:00","2028-03-31 09:00:00","2028-05-31 09:00:00"]);
  check((await dates("2028-01-01 09:00",{...rule,frequency:"monthly",monthly:"ordinal",count:3}))[2],"2028-03-04 09:00:00");
  check((await dates("2028-01-03 09:00",{...rule,frequency:"weekly",weekdays:[1,3],count:4})).slice(0,2),["2028-01-03 09:00:00","2028-01-05 09:00:00"]);
  check((await dates("2028-01-03 09:00",{...rule,frequency:"weekly",interval:2,weekdays:[1],count:3}))[1],"2028-01-17 09:00:00");
  check((await dates("2028-01-01 09:00",{...rule,ending:"until",until:"2028-01-03"})).length,3);
  await assert.rejects(()=>dates("2028-01-01",{...rule,interval:0}));checks++;
  await db.exec("reset role");
  const instant=async(time)=>(await db.query(`select communityhub_private.recurrence_instant('${time}','America/Los_Angeles')::text as instant`)).rows[0].instant;
  check(await instant("2028-03-04 09:00"),"2028-03-04 17:00:00+00");
  check(await instant("2028-03-18 09:00"),"2028-03-18 16:00:00+00");
  await assert.rejects(()=>instant("2028-03-12 02:30"));checks++;
  await assert.rejects(()=>instant("2028-11-05 01:30"));checks++;
  const start=new Date(Date.now()+86400000*3);start.setUTCHours(17,0,0,0);
  const values={p_title:"Series test",p_description:"Private description",p_category:"education",p_starts_at:start.toISOString(),
   p_ends_at:new Date(+start+3600000).toISOString(),p_timezone:"America/Los_Angeles",p_location_name:"Private venue",
   p_address:"Private address",p_latitude:34.12345,p_longitude:-118.12345,p_capacity:20,p_registration_mode:"view_only"};
  const create=`select public.save_recurring_event(${literal(values)},${literal(rule)}) as id`;
  for(const actor of [null,member])await denied(actor,create);
  const id=(await as(owner,create))[0].id;
  const series=(await as(owner,`select series_id from public.events where id='${id}'`))[0].series_id;
  const getRows=async()=>(await as(owner,`select * from public.events where series_id='${series}' order by scheduled_local`));
  check((await getRows()).length,6);
  check((await as(owner,`select public.extend_event_series('${series}') as count`))[0].count,0);
  for(const actor of [null,member,other]){
    await denied(actor,`select public.extend_event_series('${series}')`);
    await denied(actor,`select public.manage_event_series('${id}','all',true)`);
    await denied(actor,`select public.review_event_series('${id}',true,'Approved')`);
  }
  check((await as(other,`select * from public.event_series where id='${series}'`)).length,0);
  check((await as(null,"select public.discover_events() as rows"))[0].rows.length,0);
  await as(admin,`select public.review_event_series('${id}',true,'Approved')`);
  const publicData=(await as(null,"select public.discover_events() as rows"))[0].rows;
  check(publicData.length,1);
  for(const field of ["description","address","organizer_id","external_contact","external_website"])check(field in publicData[0],false);
  check(publicData[0].latitude,34.1);
  await denied(null,`select * from public.event_series_dates('${id}')`);
  await denied(member,`select public.register_for_event('${id}')`);
  await as(owner,`select public.manage_event_series('${id}','one',false,${literal({...values,p_title:"Changed once"})})`);
  check((await getRows()).filter(r=>r.title==="Changed once").length,1);
  check((await getRows()).filter(r=>r.status==="pending").length,1);
  const second=(await getRows())[1];
  await as(owner,`select public.manage_event_series('${second.id}','following',true)`);
  check((await getRows()).filter(r=>r.status==="cancelled").length,5);
  await denied(owner,`select public.manage_event_series('00000000-0000-4000-8000-000000000099','all',true)`);
  await as(owner,`select public.manage_event_series('${id}','all',true)`);
  check((await getRows()).every(r=>r.status==="cancelled"),true);
  const openId=(await as(owner,`select public.save_recurring_event(${literal(values)},${literal({...rule,ending:"open"})}) as id`))[0].id;
  const openSeries=(await as(owner,`select series_id from public.events where id='${openId}'`))[0].series_id;
  const openRows=(await as(owner,`select id from public.events where series_id='${openSeries}'`));
  assert.ok(openRows.length<=180);checks++;
  check((await as(owner,`select public.extend_event_series('${openSeries}') as count`))[0].count,0);

  const editId=(await as(owner,create))[0].id;
  const editSeries=(await as(owner,`select series_id from public.events where id='${editId}'`))[0].series_id;
  const rowsFor=async()=>as(owner,`select * from public.events where series_id='${editSeries}' order by scheduled_local`);
  let editRows=await rowsFor();
  await as(admin,`select public.review_event_series('${editId}',true,'Approved')`);
  await as(owner,`select public.manage_event_series('${editRows[2].id}','following',false,${literal({...values,p_title:"Future revision"})})`);
  check((await rowsFor()).filter(r=>r.title==="Future revision").length,4);
  check((await rowsFor()).filter(r=>r.status==="pending").length,4);
  await db.exec(`reset role;update public.events set starts_at=now()-interval '2 hours',ends_at=now()-interval '1 hour' where id='${editId}'`);
  const historical=(await rowsFor())[0];
  await as(owner,`select public.manage_event_series('${editRows[1].id}','all',true)`);
  check((await rowsFor())[0],historical);
  check((await rowsFor()).filter(r=>r.status==="cancelled").length,5);
  await as(admin,`select public.review_event_series('${openId}',true,'Approved')`);
  const tomorrow=(await as(null,"select public.discover_events('tomorrow') as rows"))[0].rows;
  check(tomorrow.length,0);
  const next=(await as(null,"select public.discover_events('30days') as rows"))[0].rows;
  assert.ok(next.some(r=>r.id===openId));checks++;
  check(next.filter(r=>r.series_id===openSeries).length,1);
  const replaceId=(await as(owner,create))[0].id;
  await as(owner,`select public.manage_event_series('${replaceId}','following',false,${literal(values)},${literal({...rule,interval:2})})`);
  const chain=(await as(owner,`select * from public.event_series where continues_series=(select series_id from public.events where id='${replaceId}')`));
  check(chain.length,1);check(chain[0].status,"pending");check(chain[0].organizer_id,owner);
  const changedId=(await as(owner,`select id from public.events where series_id='${chain[0].id}' order by scheduled_local`))[0].id;
  await denied(other,`select public.manage_event_series('${changedId}','all',false,${literal(values)},${literal(rule)})`);
  await denied(owner,`select public.manage_event_series('${changedId}','one',false,${literal(values)},${literal(rule)})`);
  // Use the real SQL permissions with separate organizer, member, admin and service actors.
  const coverVersion = "70000000-0000-4000-8000-000000000001";
  const newVersion = "70000000-0000-4000-8000-000000000002";
  const save = (event, actor, version) =>
    `select public.save_event_cover('${event}','${actor}',${version ? "'"+version+"'" : "null"},'Photographer and permission')`;
  const viaServer = async (sql) => {
    await db.exec("reset role; set role service_role");
    return db.query(sql);
  };
  const coverAccess = async (actor, event, version, review = false) => (await as(actor,
    `select public.event_cover_access('${event}','${version}',${review}) as status`))[0].status;
  const reviewCover = (event, version, status) =>
    `select public.review_event_cover('${event}','${version}','${status}')`;
  await denied(owner, save(openId, owner, coverVersion));
  await assert.rejects(() => viaServer(save(openId, other, coverVersion))); checks++;
  await viaServer(save(openId, owner, coverVersion));
  check(await coverAccess(null, openId, coverVersion),null);
  check(await coverAccess(member, openId, coverVersion),null);
  check(await coverAccess(other, openId, coverVersion, true),null);
  check(await coverAccess(owner, openRows.find(row=>row.id!==openId).id, coverVersion, true),"pending");
  check((await as(other,"select * from public.pending_event_covers()")).length,0);
  check((await as(admin,"select * from public.pending_event_covers()"))[0].version,coverVersion);
  await denied(owner,reviewCover(openId,coverVersion,"public"));
  await as(admin,reviewCover(openId,coverVersion,"signed_in"));
  check(await coverAccess(null,openId,coverVersion),null);
  check(await coverAccess(member,openId,coverVersion),"signed_in");
  check(await coverAccess(member,openRows.find(row=>row.id!==openId).id,coverVersion),"signed_in");
  check((await as(null,`select * from public.event_cover_versions(array['${openId}'::uuid])`)).length,0);
  check((await as(member,`select * from public.event_cover_versions(array['${openId}'::uuid])`)).length,1);
  await viaServer(save(openId,owner,newVersion));
  check(await coverAccess(owner,openId,coverVersion,true),null);
  await denied(admin,reviewCover(openId,coverVersion,"public"));
  await as(admin,reviewCover(openId,newVersion,"public"));
  check(await coverAccess(null,openId,newVersion),"public");
  await viaServer(save(openId,owner,null));
  check(await coverAccess(null,openId,newVersion),null);
  await viaServer(save(replaceId,owner,coverVersion));
  check(await coverAccess(owner,changedId,coverVersion,true),"pending");
  await as(admin,reviewCover(replaceId,coverVersion,"rejected"));
  check(await coverAccess(member,changedId,coverVersion),null);
  await db.exec(`reset role; create policy test_permissive_bucket on storage.objects for all to anon,authenticated using(true) with check(true);
    insert into storage.objects(bucket_id,name) values ('event-covers','cover.webp')`);
  for (const actor of [null,owner,other,admin])
    check((await as(actor,"select * from storage.objects where bucket_id='event-covers'")).length,0);
  await denied(owner,"insert into storage.objects(bucket_id,name) values('event-covers','bypass.webp')");
  const external = {
    ...values, p_external_organizer: "External organizer", p_external_organization: "External organization",
    p_permission_confirmed: true,
  };
  const createExternal = (input = external) =>
    `select public.save_recurring_event(${literal(input)},${literal(rule)}) as id`;
  const approveSeries = id => `select public.review_event_series('${id}',true,'Approved')`;
  const inspectPermissions = async id => {
    await db.exec("reset role");
    return (await db.query(`select e.id,e.status,p.confirmed_by,p.confirmed_at
      from public.events e left join lateral (select * from communityhub_private.event_listing_permissions p
        where p.event_id=e.id order by p.confirmed_at desc limit 1) p on true
      where e.series_id=(select series_id from public.events where id='${id}')
      order by e.scheduled_local`)).rows;
  };

  const legacyExternal = (await as(admin,createExternal()))[0].id;
  const before = await inspectPermissions(legacyExternal);
  check(before.filter(row=>row.confirmed_by).length,1);
  await assert.rejects(()=>as(admin,approveSeries(legacyExternal)),/External listings require a publication permission confirmation/);checks++;
  check((await inspectPermissions(legacyExternal)).every(row=>row.status==="pending"),true);

  const mismatched = (await as(admin,createExternal()))[0].id;
  const mismatchId = (await inspectPermissions(mismatched)).at(-1).id;
  await db.query("update public.events set external_organization='Different organization' where id=$1",[mismatchId]);
  const unconfirmed = (await as(admin,createExternal()))[0].id;
  await db.exec("reset role");
  await db.query("delete from communityhub_private.event_listing_permissions where event_id=$1",[unconfirmed]);
  await db.exec(await readFile("supabase/migrations/" + permissionMigration,"utf8"));
  check((await inspectPermissions(mismatched)).at(-1).confirmed_by,null);
  await assert.rejects(()=>as(admin,approveSeries(mismatched)),/External listings require a publication permission confirmation/);checks++;
  const ordinaryAfterMigration = (await as(owner,create))[0].id;
  check((await inspectPermissions(ordinaryAfterMigration)).filter(row=>row.confirmed_by).length,0);
  await as(admin,approveSeries(ordinaryAfterMigration));
  const recovered = await inspectPermissions(legacyExternal);
  check(recovered.length,6);
  check(recovered.every(row=>row.confirmed_by===admin && +row.confirmed_at===+before[0].confirmed_at),true);
  await as(admin,approveSeries(legacyExternal));
  check((await inspectPermissions(legacyExternal)).every(row=>row.status==="approved"),true);
  check((await inspectPermissions(unconfirmed)).every(row=>!row.confirmed_by),true);
  await assert.rejects(()=>as(admin,approveSeries(unconfirmed)),/External listings require a publication permission confirmation/);checks++;

  const saveOne = confirmed => `select public.save_event_with_location(null,'One-time listing','Description','education',
    '${values.p_starts_at}','${values.p_ends_at}','America/Los_Angeles','Venue','Address',34,-118,1,null,
    'view_only','External Organizer','External Organization',null,null,${confirmed}) as id`;
  await denied(admin,saveOne(false));
  const oneTime = (await as(admin,saveOne(true)))[0].id;
  await as(admin,`select public.review_event('${oneTime}',true,'Approved')`);
  await denied(owner,createExternal());
  await denied(admin,createExternal({...external,p_permission_confirmed:false}));

  const newExternal = (await as(admin,createExternal()))[0].id;
  check((await inspectPermissions(newExternal)).filter(row=>row.confirmed_by===admin).length,6);
  await as(admin,approveSeries(newExternal));
  const generated = (await inspectPermissions(newExternal)).at(-1).id;
  // Isolate the generation path by making a previously generated future slot vacant.
  await db.query("delete from communityhub_private.event_listing_permissions where event_id=$1",[generated]);
  await db.query("delete from public.events where id=$1",[generated]);
  const extend = id => `select public.extend_event_series((select series_id from public.events where id='${id}')) as added`;
  await denied(owner,extend(newExternal));
  await denied(admin,extend(unconfirmed));
  check((await as(admin,extend(newExternal)))[0].added,1);
  check((await as(admin,extend(newExternal)))[0].added,0);
  check((await inspectPermissions(newExternal)).every(row=>row.status==="approved" && row.confirmed_by===admin),true);

  const change = (input, replacement = null) => `select public.manage_event_series(
    '${newExternal}','all',false,${literal(input)},${replacement ? literal(replacement) : "null"})`;
  await denied(admin,change({...external,p_permission_confirmed:false}));
  await as(admin,change({...external,p_title:"Updated external listing"}));
  await as(admin,approveSeries(newExternal));
  await as(admin,change(external,{...rule,interval:2}));
  const replacement = (await as(admin,`select e.id from public.events e join public.event_series s on e.series_id=s.id
    where s.continues_series=(select series_id from public.events where id='${newExternal}')
    order by e.scheduled_local limit 1`))[0].id;
  check((await inspectPermissions(replacement)).every(row=>row.confirmed_by===admin),true);
  await as(admin,approveSeries(replacement));

  console.log("Recurring events: "+checks+" isolated recurrence, publication, cover access and storage checks passed.");
}finally{await db.close();}
