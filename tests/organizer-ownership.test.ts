import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = await readFile("src/app/organizer/actions.ts", "utf8");

for (const role of [null, "member", "organizer", "admin"]) {
  for (const administrative of [false, true]) {
    test(`management list enforces ${role ?? "anonymous"} access and ${administrative ? "admin" : "personal"} scope`, async () => {
      const records = [
        { id: "own", organizer_id: "current", external_organizer: null },
        { id: "own-external", organizer_id: "current", external_organizer: "Host" },
        { id: "other", organizer_id: "other", external_organizer: null },
        { id: "other-external", organizer_id: "other", external_organizer: "Host" },
      ];
      let queries = 0;
      const guards: unknown[][] = [];
      const module = { exports: {} as { managedEvents: (admin: boolean) => Promise<{ data: typeof records; error: string }> } };
      const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
      runInNewContext(code, {
        module, exports: module.exports,
        require(name: string) {
          if (name.endsWith("/access")) return {
            async roleAccess(path: string, admin: boolean) {
              guards.push([path, admin]);
              if (!role) throw new Error("login redirect");
              return { allowed: admin ? role === "admin" : ["admin", "organizer"].includes(role), user: { id: "current" } };
            },
          };
          if (name.endsWith("/supabase/server")) return {
            async serverClient() {
              return { from(table: string) {
                queries++;
                assert.equal(table, "events");
                let selected = records;
                return {
                  select(fields: string) {
                    assert.match(fields, /event_series\(id,status,generated_through,local_start,cancelled_from,rule\)/);
                    return this;
                  },
                  eq(field: string, value: string) {
                    assert.equal(field, "organizer_id");
                    assert.equal(value, "current");
                    selected = selected.filter(row => row.organizer_id === value);
                    return this;
                  },
                  not(field: string, operator: string, value: null) {
                    assert.equal(field, "external_organizer");
                    assert.equal(operator, "is");
                    assert.equal(value, null);
                    selected = selected.filter(row => row.external_organizer !== null);
                    return this;
                  },
                  async order() { return { data: selected, error: null }; },
                };
              } };
            },
          };
          throw new Error("Unexpected import " + name);
        },
      });
      if (!role) {
        await assert.rejects(module.exports.managedEvents(administrative), /login redirect/);
      } else {
        const result = await module.exports.managedEvents(administrative);
        const allowed = administrative ? role === "admin" : ["admin", "organizer"].includes(role);
        assert.deepEqual(Array.from(result.data, row => row.id), allowed
          ? administrative ? ["own-external", "other-external"] : ["own", "own-external"]
          : []);
        assert.equal(queries, allowed ? 1 : 0);
      }
      assert.deepEqual(guards, [[administrative ? "/admin/events" : "/organizer", administrative]]);
      if (!role) assert.equal(queries, 0);
    });
  }
}
