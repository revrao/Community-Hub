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
  await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb not null default '{}');
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;
 create table auth.identities(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id),provider text,identity_data jsonb default '{}');
 create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean default false,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,owner_id text,metadata jsonb,unique(bucket_id,name));
 alter table storage.objects enable row level security;
 grant usage on schema storage to anon,authenticated;grant select on storage.objects to anon,authenticated;grant insert,update,delete on storage.objects to authenticated;`);
  for (const file of (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(await readFile("supabase/migrations/" + file, "utf8"));
  const admin = "10000000-0000-4000-8000-000000000001",
    member = "10000000-0000-4000-8000-000000000002",
    applicant = "10000000-0000-4000-8000-000000000003",
    secondAdmin = "10000000-0000-4000-8000-000000000004";
  await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values
 ('${admin}','admin@example.test','{"display_name":"Fixture Admin"}'),
 ('${member}','organizer@example.test','{"display_name":"Alex Fixture"}'),
 ('${applicant}','pending@example.test','{"display_name":"Pending Fixture"}'),
 ('${secondAdmin}','second-admin@example.test','{"display_name":"Second Admin"}');
 insert into public.user_roles(user_id,role) values('${admin}','admin'),('${secondAdmin}','admin');`);
  async function as(id, sql) {
    await db.exec(
      `reset role;set role ${id ? "authenticated" : "anon"};select set_config('request.jwt.claim.sub','${id ?? ""}',false)`,
    );
    return (await db.query(sql)).rows;
  }
  async function denied(id, sql, pattern) {
    await assert.rejects(() => as(id, sql), pattern);
    checks++;
  }
  const directory = async (search = "", only = false, offset = 0) =>
    (
      await as(
        admin,
        `select public.admin_organizer_members('${search}',${only},${offset}) as data`,
      )
    )[0].data;
  for (const actor of [null, member, applicant]) {
    await denied(actor, "select public.admin_organizer_members()");
    await denied(actor, `select public.set_organizer('${member}',true)`);
    await denied(actor, `select email from auth.users`);
  }
  await denied(
    member,
    `insert into public.user_roles(user_id,role) values('${member}','organizer')`,
  );
  await denied(member, `select public.review_organizer('${member}',true)`);
  for (const target of [admin, secondAdmin])
    for (const grant of [true, false])
      await denied(
        admin,
        `select public.set_organizer('${target}',${grant})`,
        /Administrator accounts/,
      );
  await denied(
    admin,
    `select public.set_organizer(null,true)`,
    /Choose a member/,
  );
  await denied(
    admin,
    `select public.set_organizer('${member}',null)`,
    /Choose a member/,
  );
  await denied(
    admin,
    `select public.set_organizer('ffffffff-ffff-4fff-8fff-ffffffffffff',true)`,
    /Member not found/,
  );
  await denied(
    admin,
    `select public.admin_organizer_members('',true,-1)`,
    /Invalid directory/,
  );
  await denied(
    admin,
    `select public.admin_organizer_members(repeat('x',101),false,0)`,
    /Invalid directory/,
  );
  await as(applicant, "select public.request_organizer()");
  check((await directory()).pending_count, 1);
  check(
    (await directory("ORGANIZER@EXAMPLE.TEST")).members.map((m) => m.user_id),
    [member],
  );
  check((await directory(" alex ")).members[0].status, "user");
  check((await directory("%")).members, []); // search is literal, not a wildcard
  check((await directory("pending")).members[0].status, "pending");
  check(
    (await directory("admin")).members.every((m) => m.status === "admin"),
    true,
  );
  await as(admin, `select public.set_organizer('${member}',true)`); // no application required
  check(
    (
      await as(member, `select communityhub_private.is_organizer() as allowed`)
    )[0].allowed,
    true,
  );
  check((await directory("", true)).members[0].email, "organizer@example.test");
  check((await directory("", true)).organizer_count, 1);
  await denied(member, "select public.admin_organizer_members()");
  await denied(member, `select public.set_organizer('${applicant}',true)`);
  assert.ok((await directory("", true)).members[0].approved_at);
  checks++;
  check(
    (await as(member, "select * from public.organizer_requests")).length,
    0,
  );
  const save = (id = "null", rpc = "save_event") =>
    `select public.${rpc}(${id},'Fixture event','Fictional activity','education',now()+interval '7 days',now()+interval '7 days 2 hours','UTC','Public park','Public venue',34,-118,20) as id`;
  const event = (await as(member, save()))[0].id;
  const past = (await as(member, save()))[0].id;
  await as(admin, `select public.review_event('${event}',true,'Test')`);
  await as(admin, `select public.review_event('${past}',true,'Test')`);
  await as(applicant, `select public.register_for_event('${event}')`);
  await as(applicant, `select public.register_for_event('${past}')`);
  await db.exec(
    `reset role;update public.events set starts_at=now()-interval '3 hours',ends_at=now()-interval '1 hour' where id='${past}'`,
  );
  await as(
    member,
    `select public.verify_attendance('${past}','${applicant}',0)`,
  );
  const history = async () => {
    await db.exec("reset role");
    return (
      await db.query(
        `select (select jsonb_agg(to_jsonb(e) order by id) from public.events e) as events,(select jsonb_agg(to_jsonb(r) order by id) from public.registrations r) as registrations,(select jsonb_agg(to_jsonb(a) order by id) from public.attendance a) as attendance,(select jsonb_agg(to_jsonb(t) order by id) from public.point_transactions t) as points`,
      )
    ).rows;
  };
  const before = await history();
  await db.exec(
    `reset role;insert into public.organizer_requests(user_id) values('${member}')`,
  ); // legacy inconsistent pending request

  await as(admin, `select public.set_organizer('${member}',true)`); // idempotent, no extra audit
  check(
    (await as(member, "select status from public.organizer_requests"))[0]
      .status,
    "approved",
  );
  check(
    (
      await as(
        admin,
        `select count(*)::int as n from public.moderation_actions where target_id='${member}' and action='organizer_granted'`,
      )
    )[0].n,
    1,
  );
  await as(admin, `select public.set_organizer('${member}',false)`);
  check(await history(), before);
  check(
    (
      await as(member, `select communityhub_private.is_organizer() as allowed`)
    )[0].allowed,
    false,
  );
  check(
    (
      await as(
        member,
        `select * from public.user_roles where user_id=auth.uid()`,
      )
    ).length,
    0,
  );
  for (const sql of [
    save(),
    save(`'${event}'`),
    save("null", "save_event_with_details"),
    `select public.save_event_with_location(null,'Test','Test','education',now()+interval '1 day',now()+interval '2 days','UTC','Park','Park',34,-118,20)`,
    `select public.cancel_event('${event}')`,
    `select * from public.event_registrants('${event}')`,
    `select public.verify_attendance('${past}','${applicant}',0)`,
    "select public.consume_location_lookup()",
  ])
    await denied(member, sql);
  await denied(member, "select public.admin_organizer_members()");
  await as(admin, `select public.set_organizer('${member}',false)`);
  check(
    (
      await as(
        admin,
        `select count(*)::int as n from public.moderation_actions where target_id='${member}' and action='organizer_revoked'`,
      )
    )[0].n,
    1,
  );
  await as(admin, `select public.set_organizer('${applicant}',true)`); // pending request synchronized
  check((await directory()).pending_count, 0);
  check(
    (await as(applicant, "select status from public.organizer_requests"))[0]
      .status,
    "approved",
  );
  await denied(
    admin,
    `select public.review_organizer('${applicant}',false)`,
    /No pending request/,
  );
  await as(admin, `select public.set_organizer('${applicant}',false)`);
  check(
    (await as(applicant, "select status from public.organizer_requests"))[0]
      .status,
    "rejected",
  );
  await as(applicant, "select public.request_organizer()");
  await as(admin, `select public.review_organizer('${applicant}',false)`);
  check(
    (await as(applicant, "select status from public.organizer_requests"))[0]
      .status,
    "rejected",
  );
  await as(applicant, "select public.request_organizer()");
  await as(admin, `select public.review_organizer('${applicant}',true)`);
  check(
    (
      await as(
        applicant,
        "select role from public.user_roles where user_id=auth.uid()",
      )
    )[0].role,
    "organizer",
  );
  check(
    (await as(applicant, "select status from public.organizer_requests"))[0]
      .status,
    "approved",
  );
  check((await as(applicant, save())).length, 1);
  await denied(
    admin,
    `select public.review_organizer('${applicant}',true)`,
    /No pending request/,
  );
  await denied(applicant, `select public.request_organizer()`, /already have/);
  await as(admin, `select public.set_organizer('${applicant}',false)`);
  await as(applicant, "select public.request_organizer()");
  await as(admin, `select public.set_administrator('${applicant}',true)`);
  await denied(
    admin,
    `select public.review_organizer('${applicant}',true)`,
    /Administrator accounts/,
  );
  await denied(
    admin,
    `select public.set_organizer('${applicant}',false)`,
    /Administrator accounts/,
  );
  check(
    (
      await as(
        applicant,
        "select role from public.user_roles where user_id=auth.uid()",
      )
    )[0].role,
    "admin",
  );
  // Auth email remains private even to an organizer; profile schema/public RPCs gain none.
  check(
    (
      await as(
        member,
        "select column_name from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='email'",
      )
    ).length,
    0,
  );
  check(
    (await as(member, "select * from public.moderation_actions")).length,
    0,
  );
  await denied(
    member,
    `update public.organizer_requests set status='approved' where user_id=auth.uid()`,
  );
  const audit = await as(
    admin,
    "select * from public.moderation_actions where action in ('organizer_granted','organizer_revoked','organizer_review')",
  );
  assert.ok(
    audit.length >= 8 &&
      audit.every((row) => row.actor_id === admin && row.target_id),
  );
  checks++;
  // More than one page: no organizers are silently hidden by a fixed limit.
  await db.exec(`reset role;insert into auth.users(id,email,raw_user_meta_data) select ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'fixture'||i||'@example.test',jsonb_build_object('display_name','Paged Fixture '||i) from generate_series(1,55) i;
 insert into public.user_roles(user_id,role) select id,'organizer' from auth.users where email like 'fixture%@example.test';`);
  const first = await directory("", true),
    second = await directory("", true, 50);
  check(first.members.length, 50);
  check(second.members.length, 5);
  check(first.total_matches, 55);
  check(first.organizer_count, 55);
  check(
    new Set([...first.members, ...second.members].map((m) => m.user_id)).size,
    55,
  );
  console.log(
    `Organizer management: ${checks} isolated database/security assertions passed; no remote services used.`,
  );
} finally {
  await db.close();
}
