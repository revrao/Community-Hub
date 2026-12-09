import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb not null default '{}');
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
// Minimal Supabase Auth/Storage schemas for exercising the real policies locally.
await db.exec(`create table auth.identities(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,provider text not null,identity_data jsonb not null default '{}');
create schema storage;
create table storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text not null,owner_id text,metadata jsonb,unique(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema storage to anon,authenticated;
grant select on storage.objects to anon,authenticated;
grant insert,update,delete on storage.objects to authenticated;`);
const migrations = (await readdir("supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
for (const file of migrations) {
  const sql = await readFile("supabase/migrations/" + file, "utf8");
  if (file === "202611300008_external_event_listings.sql") {
    const legacyUser = "00000000-0000-4000-8000-000000000088";
    const legacyEvent = "00000000-0000-4000-8000-000000000089";
    await db.exec(`
      insert into auth.users(id) values('${legacyUser}');
      insert into public.user_roles(user_id,role) values('${legacyUser}','organizer');
      insert into public.events(id,organizer_id,title,description,category,starts_at,ends_at,location_name,address,latitude,longitude,capacity,status)
      values('${legacyEvent}','${legacyUser}','Pre-migration listing','Existing data','volunteering',now()+interval '1 day',now()+interval '2 days','Original venue','Original address',34,-118,42,'approved');
      insert into public.registrations(event_id,user_id) values('${legacyEvent}','${legacyUser}');
    `);
    const readLegacy = async () => (await db.query(`
      select to_jsonb(u) as account, to_jsonb(p) as profile, to_jsonb(ur) as role,
        to_jsonb(r) as registration, to_jsonb(e) as event,
        'public.save_event(uuid,text,text,text,timestamptz,timestamptz,text,text,text,double precision,double precision,integer)'::regprocedure::oid as legacy_rpc
      from public.registrations r
      join public.events e on e.id=r.event_id
      join auth.users u on u.id=r.user_id
      join public.profiles p on p.id=u.id
      join public.user_roles ur on ur.user_id=u.id
      where e.id='${legacyEvent}'
    `)).rows[0];
    const before = await readLegacy();
    await db.exec(sql);
    const after = await readLegacy();
    assert.deepEqual(after, {
      ...before,
      event: {
        ...before.event,
        registration_mode: "communityhub",
        external_organizer: null, external_organization: null,
        external_website: null, external_contact: null,
      },
    });
    await assert.rejects(() => db.exec(sql), { code: "42701" });
    await db.exec("rollback");
    assert.deepEqual(await readLegacy(), after);
    await db.exec(`
      delete from public.registrations where event_id='${legacyEvent}';
      delete from public.events where id='${legacyEvent}';
      delete from auth.users where id='${legacyUser}';
    `);
    console.log("Existing accounts, roles, profiles, events and registrations preserved; repeat application rolls back.");
  } else {
    await db.exec(sql);
  }
  console.log("Migration passed:", file);
}
const member = "00000000-0000-4000-8000-000000000001",
  other = "00000000-0000-4000-8000-000000000002",
  organizer = "00000000-0000-4000-8000-000000000003",
  admin = "00000000-0000-4000-8000-000000000004";
await db.exec(
  `insert into auth.users(id) values('${member}'),('${other}'),('${organizer}'),('${admin}');`,
);
async function asUser(id, sql) {
  await db.exec(
    `reset role;set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`,
  );
  return db.query(sql);
}
async function denied(id, sql) {
  await assert.rejects(() => asUser(id, sql));
}
assert.equal(
  (await asUser(member, "select * from public.profiles")).rows.length,
  1,
);
await asUser(
  member,
  "update public.profiles set display_name='Saved Member',interests=ARRAY['Environment'] where id=auth.uid()",
);
assert.equal(
  (await asUser(member, "select display_name from public.profiles")).rows[0]
    .display_name,
  "Saved Member",
);
assert.equal(
  (
    await asUser(
      member,
      `update public.profiles set display_name='Hacked' where id='${other}' returning id`,
    )
  ).rows.length,
  0,
);
await denied(
  member,
  `insert into public.user_roles(user_id,role) values('${member}','admin')`,
);
await denied(
  member,
  "update public.profiles set id='00000000-0000-4000-8000-000000000099' where id=auth.uid()",
);
await db.exec(
  "reset role;set role anon;select set_config('request.jwt.claim.sub','',false);",
);
await assert.rejects(() => db.query("select * from public.profiles"));
console.log(
  "Phase 1: profile creation, persistence, owner-only edits, private reads, and role escalation checks passed.",
);

await db.exec(
  `reset role;insert into public.user_roles(user_id,role) values('${organizer}','organizer'),('${admin}','admin');`,
);
const eventId = "10000000-0000-4000-8000-000000000001";
await db.exec(`insert into public.events(id,organizer_id,title,description,category,starts_at,ends_at,timezone,location_name,address,latitude,longitude,capacity)
 values('${eventId}','${organizer}','Test event','Community cleanup','volunteering',now()+interval '2 days',now()+interval '2 days 3 hours','UTC','Public Park','Park Street',37.034,-122.026,1);`);
await db.exec(
  "reset role;set role anon;select set_config('request.jwt.claim.sub','',false);",
);
assert.equal(
  (await db.query("select * from public.event_previews")).rows.length,
  0,
);
await denied(
  member,
  `select public.review_event('${eventId}',true,'approved')`,
);
await asUser(admin, `select public.review_event('${eventId}',true,'approved')`);
await db.exec(
  "reset role;set role anon;select set_config('request.jwt.claim.sub','',false);",
);
assert.equal(
  (await db.query("select * from public.event_previews")).rows.length,
  1,
);
const preview = (await db.query(`select * from public.event_previews where id='${eventId}'`)).rows[0];
assert.deepEqual(Object.keys(preview).sort(), ["id", "title", "category", "starts_at", "ends_at", "timezone", "latitude", "longitude"].sort());
assert.equal(preview.title, "Test event");
assert.equal(preview.latitude, 37);
assert.equal(preview.longitude, -122);
await assert.rejects(() => db.query("select * from public.event_list"), /permission denied/);
await assert.rejects(() => db.query("select * from public.events"), /permission denied/);
await assert.rejects(() => db.query(`select public.event_organizer_name('${eventId}')`), /permission denied/);
await assert.rejects(() => db.query(`select public.event_availability('${eventId}')`), /permission denied/);
const fullEvent = (await asUser(member, `select * from public.event_list where id='${eventId}'`)).rows[0];
assert.equal(fullEvent.description, "Community cleanup");
assert.equal(fullEvent.location_name, "Public Park");
assert.equal(fullEvent.address, "Park Street");
assert.equal(fullEvent.latitude, 37.034);
await db.exec("reset role;set role anon;select set_config('request.jwt.claim.sub','',false)");
await assert.rejects(() =>
  db.query(`select public.register_for_event('${eventId}')`),
);
await asUser(member, `select public.register_for_event('${eventId}')`);
await asUser(member, `select public.register_for_event('${eventId}')`);
assert.equal(
  (await asUser(member, `select count(*)::int as n from public.registrations`))
    .rows[0].n,
  1,
);
await denied(other, `select public.register_for_event('${eventId}')`);
await denied(
  member,
  `insert into public.registrations(event_id,user_id) values('${eventId}','${other}')`,
);
await denied(
  member,
  `update public.events set status='approved' where id='${eventId}'`,
);
await denied(member, `select public.event_registrants('${eventId}')`);
assert.equal(
  (
    await asUser(
      organizer,
      `select * from public.event_registrants('${eventId}')`,
    )
  ).rows.length,
  1,
);
await asUser(member, `select public.cancel_registration('${eventId}')`);
await asUser(other, `select public.register_for_event('${eventId}')`);
assert.equal(
  (await asUser(other, `select public.event_availability('${eventId}') as n`))
    .rows[0].n,
  0,
);
await asUser(other, `select public.cancel_registration('${eventId}')`);
await asUser(member, `select public.register_for_event('${eventId}')`);
assert.equal(
  (await asUser(member, `select points from public.my_stats()`)).rows[0].points,
  0,
);
await denied(
  organizer,
  `select public.verify_attendance('${eventId}','${member}',60)`,
);
await denied(
  member,
  `insert into public.point_transactions(user_id,attendance_id,points) values('${member}',gen_random_uuid(),9000)`,
);
await db.exec(
  `reset role;update public.events set starts_at=now()-interval '4 hours',ends_at=now()-interval '1 hour' where id='${eventId}';`,
);
await denied(
  member,
  `select public.verify_attendance('${eventId}','${member}',60)`,
);
await denied(
  organizer,
  `select public.verify_attendance('${eventId}','${organizer}',60)`,
);
await denied(
  organizer,
  `select public.verify_attendance('${eventId}','${other}',60)`,
);
await denied(
  organizer,
  `select public.verify_attendance('${eventId}','${member}',999)`,
);
await asUser(
  organizer,
  `select public.verify_attendance('${eventId}','${member}',120)`,
);
await asUser(
  organizer,
  `select public.verify_attendance('${eventId}','${member}',120)`,
);
const stats = (await asUser(member, "select * from public.my_stats()")).rows[0];
assert.equal(stats.points, 50);
assert.equal(stats.events, 1);
assert.equal(Number(stats.hours), 2);
await denied(member, "update public.attendance set volunteer_minutes=999");
await denied(member, "update public.point_transactions set points=999");
await db.exec(
  "reset role;set role anon;select set_config('request.jwt.claim.sub','',false);",
);
let board = await db.query("select * from public.community_leaderboard('all')");
assert.equal(board.rows.length, 1);
assert.equal(board.rows[0].points, 50);
await asUser(
  member,
  "update public.profiles set leaderboard_visible=false where id=auth.uid()",
);
await db.exec(
  "reset role;set role anon;select set_config('request.jwt.claim.sub','',false);",
);
assert.equal(
  (await db.query("select * from public.community_leaderboard('all')")).rows
    .length,
  0,
);
await denied(member, "select * from public.admin_organizer_requests()");
await asUser(other, "select public.request_organizer()");
await denied(member, `select public.review_organizer('${other}',true)`);
await asUser(admin, `select public.review_organizer('${other}',true)`);
assert.equal(
  (await asUser(other, "select role from public.user_roles")).rows[0].role,
  "organizer",
);
await asUser(
  member,
  `select public.report_event('${eventId}','Misleading event description')`,
);
await denied(
  member,
  `select public.report_event('${eventId}','Repeated report')`,
);
const report = (await asUser(member, "select id from public.reports")).rows[0];
await denied(
  member,
  `select public.resolve_report('${report.id}',true,'Not appropriate')`,
);
await asUser(
  admin,
  `select public.resolve_report('${report.id}',true,'Removed after review')`,
);
await db.exec(
  "reset role;set role anon;select set_config('request.jwt.claim.sub','',false);",
);
assert.equal(
  (await db.query("select * from public.event_previews")).rows.length,
  0,
);
const created = await asUser(
  other,
  `select public.save_event(null,'New event','Real description','community_event',now()+interval '3 days',now()+interval '3 days 2 hours','UTC','Plaza','Public Plaza',38,-122,25) as id`,
);
assert.ok(created.rows[0].id);
await denied(
  member,
  `select public.save_event(null,'New event','Real description','community_event',now()+interval '3 days',now()+interval '3 days 2 hours','UTC','Plaza','Public Plaza',38,-122,25)`,
);
await denied(
  organizer,
  `select public.save_event('${created.rows[0].id}','Other event','Real description','community_event',now()+interval '3 days',now()+interval '3 days 2 hours','UTC','Plaza','Public Plaza',38,-122,25)`,
);
// Owner checks also cover newer save entry points and removal/participant RPCs.
for (const rpc of ["save_event_with_details", "save_event_with_location"]) {
  await denied(organizer, `select public.${rpc}('${created.rows[0].id}','Other event','Real description','education',now()+interval '3 days',now()+interval '3 days 2 hours','UTC','Plaza','Public Plaza',38,-122,25)`);
}
await denied(member, `select public.cancel_event('${created.rows[0].id}')`);
await denied(member, `select public.withdraw_external_event('${created.rows[0].id}')`);
await denied(organizer, `select public.withdraw_external_event('${created.rows[0].id}')`);
await denied(organizer, `select public.cancel_event('${created.rows[0].id}')`);
await denied(organizer, `select * from public.event_registrants('${created.rows[0].id}')`);
await denied(other, `select public.verify_attendance('${eventId}','${member}',0)`);
console.log(
  "Phases 2–4: approved visibility, capacity, duplicate RSVP, cancellation, organizer ownership, attendee privacy, no RSVP points, post-event verification, exactly-once awards, leaderboard opt-out, role approval, and moderation tests passed.",
);

await db.exec("reset role;");
const protectedTables = (
  await db.query(
    "select relname,relrowsecurity from pg_class join pg_namespace n on n.oid=relnamespace where n.nspname='public' and relkind='r'",
  )
).rows;
assert.ok(protectedTables.length >= 10);
assert.ok(protectedTables.every((t) => t.relrowsecurity));
await denied(
  member,
  "update public.profiles set created_at=now() where id=auth.uid()",
);
await denied(member, "delete from public.user_roles");
assert.equal(
  (await asUser(member, "select * from public.moderation_actions")).rows.length,
  0,
);
assert.equal(
  (await asUser(other, "select * from public.point_transactions")).rows.length,
  0,
);
await db.exec("reset role;");
const injected = "00000000-0000-4000-8000-000000000005";
await db.exec(
  `insert into auth.users(id,raw_user_meta_data) values('${injected}','{"display_name":"Signup test","role":"admin"}')`,
);
assert.equal(
  (await asUser(injected, "select * from public.user_roles")).rows.length,
  0,
);
await denied(injected, "select * from public.admin_organizer_requests()");
console.log(
  "Additional security checks passed: RLS on every table, protected profile columns, private moderation/points, and rejected signup-metadata role injection.",
);

// Profile photo policy and Google identity lifecycle checks.
await db.exec('reset role;');
const googleUser='00000000-0000-4000-8000-000000000006';
await db.exec(`insert into auth.users(id,raw_user_meta_data) values('${googleUser}','{"full_name":"Google New Member"}');
insert into auth.identities(user_id,provider,identity_data) values('${googleUser}','google','{"picture":"https://lh3.googleusercontent.com/test-photo"}');`);
let googleProfile=(await asUser(googleUser,'select * from public.profiles')).rows[0];
assert.equal(googleProfile.display_name,'Google New Member');assert.equal(googleProfile.google_avatar_url,'https://lh3.googleusercontent.com/test-photo');
await asUser(googleUser,"update public.profiles set display_name='My edited name' where id=auth.uid()");
await asUser(googleUser,'select public.sync_google_profile()');await asUser(googleUser,'select public.sync_google_profile()');
assert.equal((await asUser(googleUser,'select count(*)::int as n from public.profiles')).rows[0].n,1);
assert.equal((await asUser(googleUser,'select display_name from public.profiles')).rows[0].display_name,'My edited name');
const photo1=googleUser+'/11111111-1111-4111-8111-111111111111.webp';
const photo2=googleUser+'/22222222-2222-4222-8222-222222222222.webp';
await denied(other,`insert into storage.objects(bucket_id,name,owner_id,metadata) values('avatars','${photo1}','${other}','{"mimetype":"image/webp","size":100}')`);
await asUser(googleUser,`insert into storage.objects(bucket_id,name,owner_id,metadata) values('avatars','${photo1}','${googleUser}','{"mimetype":"image/webp","size":100}')`);
await asUser(googleUser,`select public.set_profile_avatar('${photo1}')`);
await denied(other,`select public.set_profile_avatar('${photo1}')`);
await denied(googleUser,`select public.set_profile_avatar('${other}/11111111-1111-4111-8111-111111111111.webp')`);
await denied(googleUser,"update public.profiles set avatar_path=null where id=auth.uid()");
await denied(googleUser,"update public.profiles set google_avatar_url='https://example.com/evil' where id=auth.uid()");
assert.equal((await asUser(other,`select * from storage.objects where name='${photo1}'`)).rows.length,0);
assert.equal((await asUser(other,`delete from storage.objects where name='${photo1}' returning id`)).rows.length,0);
assert.equal((await asUser(other,`update storage.objects set name='${photo2}' where name='${photo1}' returning id`)).rows.length,0);
await db.exec("reset role;set role anon;select set_config('request.jwt.claim.sub','',false);");
assert.equal((await db.query(`select * from storage.objects where name='${photo1}'`)).rows.length,0);
await assert.rejects(()=>db.query("select public.set_profile_avatar(null)"));
await db.exec(`reset role;update auth.identities set identity_data='{"picture":"https://lh3.googleusercontent.com/updated"}' where user_id='${googleUser}';`);
googleProfile=(await asUser(googleUser,'select * from public.profiles')).rows[0];
assert.equal(googleProfile.avatar_path,photo1);assert.equal(googleProfile.google_avatar_url,'https://lh3.googleusercontent.com/updated');assert.equal(googleProfile.display_name,'My edited name');
await asUser(googleUser,`insert into storage.objects(bucket_id,name,owner_id,metadata) values('avatars','${photo2}','${googleUser}','{"mimetype":"image/webp","size":200}')`);
assert.equal((await asUser(googleUser,`select public.set_profile_avatar('${photo2}') as previous`)).rows[0].previous,photo1);
await asUser(googleUser,`delete from storage.objects where name='${photo1}'`);
assert.equal((await asUser(googleUser,`select public.set_profile_avatar(null) as previous`)).rows[0].previous,photo2);
await asUser(googleUser,`delete from storage.objects where name='${photo2}'`);
googleProfile=(await asUser(googleUser,'select * from public.profiles')).rows[0];assert.equal(googleProfile.avatar_path,null);assert.equal(googleProfile.google_avatar_url,'https://lh3.googleusercontent.com/updated');
await db.exec(`reset role;update auth.identities set identity_data='{"picture":"https://evil.test/pixel"}' where user_id='${googleUser}';`);
assert.equal((await asUser(googleUser,'select google_avatar_url from public.profiles')).rows[0].google_avatar_url,null);
// Only current photos of opted-in verified participants are available to others.
const publicPhoto=member+'/33333333-3333-4333-8333-333333333333.webp';
await asUser(member,`insert into storage.objects(bucket_id,name,owner_id,metadata) values('avatars','${publicPhoto}','${member}','{"mimetype":"image/webp","size":100}')`);
await asUser(member,`select public.set_profile_avatar('${publicPhoto}')`);
await asUser(member,'update public.profiles set leaderboard_visible=true where id=auth.uid()');
await db.exec("reset role;set role anon;select set_config('request.jwt.claim.sub','',false);");
assert.equal((await db.query(`select * from public.leaderboard_photos(ARRAY['${member}','${googleUser}']::uuid[])`)).rows.length,1);
assert.equal((await db.query(`select * from storage.objects where name='${publicPhoto}'`)).rows.length,1);
await asUser(member,'update public.profiles set leaderboard_visible=false where id=auth.uid()');
await db.exec("reset role;set role anon;select set_config('request.jwt.claim.sub','',false);");
assert.equal((await db.query(`select * from storage.objects where name='${publicPhoto}'`)).rows.length,0);
console.log('Photo security passed: bucket privacy, ownership, path constraints, replacement/removal, private photos, leaderboard consent, Google fallback, name preservation and idempotent profile sync.');
// Administrator management uses real migrations and authenticated database roles.
await denied(member, "select * from public.admin_members('',true)");
await denied(member, `select public.set_administrator('${member}',true)`);
await db.exec("reset role;set role anon;select set_config('request.jwt.claim.sub','',false);");
await assert.rejects(() => db.query("select * from public.admin_members('',true)"));
await assert.rejects(() => db.query(`select public.set_administrator('${member}',true)`));
await denied(admin, `select public.set_administrator('${admin}',false)`);
assert.equal((await asUser(admin,"select * from public.admin_members('',true)")).rows.length,1);
await asUser(admin, `select public.set_administrator('${organizer}',true)`);
assert.equal((await asUser(organizer,"select * from public.admin_members('',true)")).rows.length,2);
await asUser(admin, `select public.set_administrator('${organizer}',false)`);
assert.equal((await asUser(organizer,"select role from public.user_roles where user_id=auth.uid()")).rows[0].role,'organizer');
await denied(organizer,"select * from public.admin_members('',true)");
await asUser(admin, `select public.set_administrator('${member}',true)`);
await asUser(member, `select public.set_administrator('${member}',false)`);
await denied(member,"select * from public.admin_members('',true)");
await denied(member, `update public.user_roles set role='admin' where user_id='${member}'`);
await denied(admin, `delete from public.user_roles where user_id='${admin}'`);
await denied(admin, `select public.set_administrator('ffffffff-ffff-4fff-8fff-ffffffffffff',true)`);
const auditChanges = await asUser(admin,"select * from public.moderation_actions where action in ('admin_granted','admin_removed')");
assert.equal(auditChanges.rows.length,4);
assert.ok(auditChanges.rows.every(row => row.actor_id && row.target_id));
assert.equal((await asUser(member,"select * from public.moderation_actions")).rows.length,0);
const directory = (await asUser(admin,"select * from public.admin_members('Saved',false)")).rows;
assert.ok(directory.some(row => row.user_id===member));
assert.ok(directory.every(row => !('email' in row)));
await db.exec("reset role;set role anon;select set_config('request.jwt.claim.sub','',false);");
assert.equal((await db.query(`select * from public.leaderboard_administrators(ARRAY['${admin}']::uuid[])`)).rows.length,0);
await asUser(admin, `select public.set_administrator('${member}',true)`);
await asUser(member, 'update public.profiles set leaderboard_visible=true where id=auth.uid()');
await db.exec("reset role;set role anon;select set_config('request.jwt.claim.sub','',false);");
assert.equal((await db.query(`select * from public.leaderboard_administrators(ARRAY['${member}']::uuid[])`)).rows.length,1);
await asUser(member, 'update public.profiles set leaderboard_visible=false where id=auth.uid()');
await db.exec("reset role;set role anon;select set_config('request.jwt.claim.sub','',false);");
assert.equal((await db.query(`select * from public.leaderboard_administrators(ARRAY['${member}']::uuid[])`)).rows.length,0);
await asUser(admin, `select public.set_administrator('${member}',false)`);
console.log('Admin management passed: anonymous/member denial, last-admin protection, promotion, organizer restoration, self-removal/revocation, audit logs, private directory and denied direct writes.');
for (const category of ['volunteering','community_event','networking','education','sports','arts','wellness']) {
 const saved = await asUser(organizer, `select public.save_event(null,'Expanded category','A future public activity','${category}',now()+interval '7 days',now()+interval '7 days 2 hours','America/Los_Angeles','Public Park','Park Avenue',34,-118,20) as id`);
 const id=saved.rows[0].id;
 assert.equal((await asUser(organizer,`select category from public.events where id='${id}'`)).rows[0].category,category);
 await asUser(organizer,`select public.save_event('${id}','Edited category','A future public activity','${category}',now()+interval '7 days',now()+interval '7 days 2 hours','America/Los_Angeles','Public Park','Park Avenue',34,-118,20)`);
 await denied(member,`select public.save_event(null,'Unauthorized','A future public activity','${category}',now()+interval '7 days',now()+interval '7 days 2 hours','UTC','Public Park','Park Avenue',34,-118,20)`);
 await asUser(admin,`select public.review_event('${id}',true,'Category test approval')`);
 await asUser(member,`select public.register_for_event('${id}')`);
 await db.exec(`reset role;update public.events set starts_at=now()-interval '3 hours',ends_at=now()-interval '1 hour' where id='${id}'`);
 await asUser(organizer,`select public.verify_attendance('${id}','${member}',120)`);
 const attendanceRecord=(await asUser(organizer,`select id,volunteer_minutes from public.attendance where event_id='${id}' and user_id='${member}'`)).rows[0];
 assert.equal(attendanceRecord.volunteer_minutes,category==='volunteering'?120:0);
 assert.equal((await asUser(member,`select points from public.point_transactions where attendance_id='${attendanceRecord.id}'`)).rows[0].points,category==='volunteering'?50:10);

}
await denied(organizer, `select public.save_event(null,'Invalid category','A future public activity','arbitrary',now()+interval '7 days',now()+interval '7 days 2 hours','UTC','Public Park','Park Avenue',34,-118,20)`);
console.log('Expanded categories passed: all seven values create/edit through existing RPCs; unauthorized users and arbitrary values are denied.');
// External listing and registration-mode regression/security checks; isolated PGlite only.
const listing = (id='null', extra='', rpc='save_event_with_details') => `select public.${rpc}(${id},'External test','Permissioned public listing','education',now()+interval '8 days',now()+interval '8 days 2 hours','America/Los_Angeles','Public Library','123 Public Street',34,-118,20${extra}) as id`;
await denied(member, listing());
await denied(organizer,listing('null',",p_external_organizer=>'Host',p_external_organization=>'Group',p_permission_confirmed=>true"));
await denied(admin,listing('null',",p_external_organizer=>'Host',p_external_organization=>'Group'"));
await denied(admin,listing('null',",p_external_organizer=>'Host',p_external_organization=>'Group',p_permission_confirmed=>null"));
await denied(admin,listing('null',",p_external_organizer=>'Host',p_external_organization=>'Group',p_permission_confirmed=>true,p_external_website=>'javascript:alert(1)'"));
const external=(await asUser(admin,listing('null',",p_external_organizer=>'Actual Host',p_external_organization=>'Neighborhood Group',p_permission_confirmed=>true,p_external_website=>'https://example.org/event',p_external_contact=>'Public office'"))).rows[0].id;
assert.equal((await asUser(admin,`select registration_mode from public.events where id='${external}'`)).rows[0].registration_mode,'view_only');
await db.exec('reset role;set role anon;'+"select set_config('request.jwt.claim.sub','',false)");
assert.equal((await db.query(`select * from public.event_previews where id='${external}'`)).rows.length,0);
await assert.rejects(() => db.query(`select public.event_availability('${external}')`), /permission denied/);
await denied(member, `select public.event_availability('${external}')`);
await assert.rejects(() => asUser(member, `select * from public.event_registrants('${external}')`), /You cannot view these registrations/);
await db.exec("reset role; set role anon; select set_config('request.jwt.claim.sub','',false)");
await assert.rejects(()=>db.query(`select public.withdraw_external_event('${external}')`));
await assert.rejects(()=>db.query(`select public.consume_location_lookup()`));
await asUser(admin,`select public.review_event('${external}',true,'Test approval')`);
await db.exec('reset role;set role anon;'+"select set_config('request.jwt.claim.sub','',false)");
const externalPreview=(await db.query(`select * from public.event_previews where id='${external}'`)).rows[0];
assert.equal(externalPreview.title, "External test");
assert.ok(!Object.keys(externalPreview).some(key => key.startsWith("external") || key.startsWith("organizer")));
const publicListing=(await asUser(member,`select * from public.event_list where id='${external}'`)).rows[0];
assert.equal(publicListing.organizer_name,'Actual Host');assert.equal(publicListing.external_organization,'Neighborhood Group');
assert.equal(publicListing.external_website,'https://example.org/event');assert.ok(!('confirmed_by' in publicListing));assert.ok(!('permission_confirmed' in publicListing));
assert.equal((await asUser(member,`select public.event_availability('${external}') as spots`)).rows[0].spots,null);
await denied(member,`select public.register_for_event('${external}')`);
await denied(member,`insert into public.registrations(event_id,user_id) values('${external}','${member}')`);
await denied(organizer,listing(`'${external}'`));
await denied(admin,listing(`'${external}'`, "", "save_event"));
await denied(organizer,`select public.withdraw_external_event('${external}')`);
await denied(organizer,`select public.cancel_event('${external}')`);
await denied(member,`select * from communityhub_private.event_listing_permissions`);
await denied(admin,`select * from communityhub_private.event_listing_permissions`);
await db.exec('reset role');
assert.equal((await db.query(`select count(*)::int as n from communityhub_private.event_listing_permissions where event_id='${external}'`)).rows[0].n,1);
assert.equal((await db.query(`select count(*)::int as n from public.registrations where event_id='${external}'`)).rows[0].n,0);
await asUser(admin,`select public.set_administrator('${member}',true)`);
await asUser(member,listing(`'${external}'`,",p_external_organizer=>'Another Admin Edit',p_external_organization=>'Neighborhood Group',p_permission_confirmed=>true"));
assert.equal((await asUser(member,`select organizer_id from public.events where id='${external}'`)).rows[0].organizer_id,admin);
await asUser(admin,`select public.set_administrator('${member}',false)`);
await denied(admin,`select public.verify_attendance('${external}','${member}',0)`);
await asUser(admin,listing(`'${external}'`,",p_external_organizer=>'Updated Host',p_external_organization=>'Neighborhood Group',p_permission_confirmed=>true"));
assert.equal((await asUser(admin,`select status from public.events where id='${external}'`)).rows[0].status,'pending');
await asUser(admin,`select public.withdraw_external_event('${external}')`);
assert.equal((await asUser(admin,`select status from public.events where id='${external}'`)).rows[0].status,'cancelled');
// Existing positional clients still create normal events and registration/cancellation still works.
const normal=(await asUser(organizer,listing("null", "", "save_event"))).rows[0].id;
assert.equal((await asUser(organizer,`select registration_mode from public.events where id='${normal}'`)).rows[0].registration_mode,'communityhub');
await asUser(admin,`select public.review_event('${normal}',true,'Test approval')`);
await asUser(member,`select public.register_for_event('${normal}')`);
await denied(organizer,listing(`'${normal}'`,",p_registration_mode=>'view_only'"));
await asUser(member,`select public.cancel_registration('${normal}')`);
await denied(organizer,listing(`'${normal}'`,",p_registration_mode=>'view_only'"));
await asUser(member,`select public.register_for_event('${normal}')`);
const organizerView=(await asUser(organizer,listing('null',",p_registration_mode=>'view_only',p_external_website=>'https://example.org/event'"))).rows[0].id;
await asUser(admin,`select public.review_event('${organizerView}',true,'Test approval')`);
await denied(member,`select public.register_for_event('${organizerView}')`);
// An external creator demoted back to organizer cannot edit/cancel/verify through older RPCs.
await asUser(admin,`select public.set_administrator('${organizer}',true)`);
const demotedListing=(await asUser(organizer,listing('null',",p_external_organizer=>'Host',p_external_organization=>'Group',p_permission_confirmed=>true"))).rows[0].id;
await asUser(admin,`select public.set_administrator('${organizer}',false)`);
await denied(organizer,listing(`'${demotedListing}'`,",p_external_organizer=>'Host',p_external_organization=>'Group',p_permission_confirmed=>true"));
await denied(organizer,`select public.cancel_event('${demotedListing}')`);
await denied(organizer,`select * from public.event_registrants('${demotedListing}')`);
await denied(organizer,`select public.verify_attendance('${demotedListing}','${member}',0)`);
// An external listing can still be published after its original admin loses all roles.
await asUser(admin, `select public.set_administrator('${member}',true)`);
const departedCreatorListing = (await asUser(member, listing("null",
  ",p_external_organizer=>'Host',p_external_organization=>'Group',p_permission_confirmed=>true"))).rows[0].id;
await asUser(admin, `select public.set_administrator('${member}',false)`);
await denied(member, `select public.review_event('${departedCreatorListing}',true,'Unauthorized')`);
await asUser(admin, listing(`'${departedCreatorListing}'`,
  ",p_external_organizer=>'Host',p_external_organization=>'Group',p_permission_confirmed=>true"));
await asUser(admin, `select public.review_event('${departedCreatorListing}',true,'Approved by active admin')`);
assert.equal((await asUser(admin, `select status from public.events where id='${departedCreatorListing}'`)).rows[0].status, "approved");
await denied(member, `select public.register_for_event('${departedCreatorListing}')`);
// Quota cannot be reset by clients and is shared through the DB.
await denied(member,'select public.consume_location_lookup()');
for(let i=0;i<10;i++)assert.equal((await asUser(organizer,'select public.consume_location_lookup() as allowed')).rows[0].allowed,true);
assert.equal((await asUser(organizer,'select public.consume_location_lookup() as allowed')).rows[0].allowed,false);
await denied(organizer,'delete from communityhub_private.location_lookup_limits');
await db.exec(`reset role;update communityhub_private.location_lookup_limits set window_start=now()-interval '6 minutes'`);
assert.equal((await asUser(organizer,'select public.consume_location_lookup() as allowed')).rows[0].allowed,true);
// Even a legacy client can safely edit a view-only event without re-enabling RSVP.
await asUser(organizer, listing(`'${organizerView}'`, "", "save_event"));
assert.deepEqual((await asUser(organizer, `select registration_mode,external_website from public.events where id='${organizerView}'`)).rows[0],
  { registration_mode: "view_only", external_website: "https://example.org/event" });
// Confirm RLS independently of grants, which already deny direct access.
await db.exec("reset role; begin");
for (const table of ["event_listing_permissions", "location_lookup_limits"]) {
  const qualified = "communityhub_private." + table;
  assert.equal((await db.query(`select relrowsecurity from pg_class where oid='${qualified}'::regclass`)).rows[0].relrowsecurity, true);
  assert.ok((await db.query(`select count(*)::int as n from ${qualified}`)).rows[0].n > 0);
  await db.exec(`grant select on ${qualified} to anon,authenticated; set role anon`);
  assert.deepEqual((await db.query(`select * from ${qualified}`)).rows, []);
  for (const id of [member, organizer, admin]) {
    assert.deepEqual((await asUser(id, `select * from ${qualified}`)).rows, []);
  }
  await db.exec("reset role");
}
await db.exec("rollback");
console.log('External listings passed: admin-only attribution and permission log, public visibility, normal-event compatibility, view-only RPC/direct-write denial, registration history protection, withdrawal, demoted-admin denial, and durable lookup quota.');
// ZIP creation shares the existing role and registration guards.
const zipListing = (zip, extra = "") =>
  `select public.save_event_with_location(null,'ZIP event','Local event','education',
    now()+interval '10 days',now()+interval '10 days 2 hours','UTC','Agawam, MA',
    'Agawam, MA · ZIP 01001',42.08,-72.62,20,p_location_zip=>'${zip}'${extra}) as id`;
await denied(member, zipListing("01001"));
for (const invalid of ["1001", "01X01", "90210"]) {
  await assert.rejects(() => asUser(organizer, zipListing(invalid)), /Choose a valid five-digit ZIP/);
}
const zipEvent = (await asUser(organizer, zipListing("01001"))).rows[0].id;
assert.deepEqual((await asUser(organizer,
  `select location_zip,latitude,longitude from public.event_list where id='${zipEvent}'`)).rows[0],
  { location_zip: "01001", latitude: 42.08, longitude: -72.62 });
await asUser(admin, `select public.review_event('${zipEvent}',true,'Approved')`);
await asUser(member, `select public.register_for_event('${zipEvent}')`);
await asUser(organizer, listing(`'${zipEvent}'`, "", "save_event"));
assert.equal((await asUser(organizer,
  `select location_zip from public.event_list where id='${zipEvent}'`)).rows[0].location_zip, null);
const externalZip = (await asUser(admin, zipListing("01001",
  ",p_external_organizer=>'Host',p_external_organization=>'Group',p_permission_confirmed=>true"))).rows[0].id;
await asUser(admin, `select public.review_event('${externalZip}',true,'Approved')`);
assert.deepEqual((await asUser(member,
  `select location_zip,registration_mode,organizer_name from public.event_list where id='${externalZip}'`)).rows[0],
  { location_zip: "01001", registration_mode: "view_only", organizer_name: "Host" });
await denied(member, `select public.register_for_event('${externalZip}')`);
console.log("ZIP locations passed: leading zero, adjusted coordinates, legacy edit, permissions and view-only registration.");
await db.close();
