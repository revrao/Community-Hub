import { test } from "node:test";
import assert from "node:assert/strict";
import {
  startMapSession,
  classifyMapFailure,
  mapFailureMessage,
  type MapFailure,
} from "../src/lib/map-runtime.ts";
function fixture() {
  let creates = 0,
    removes = 0,
    resizes = 0,
    stopped = 0;
  const failures: MapFailure[] = [];
  const options = {
    supported: () => true,
    create: () => {
      creates++;
      return {
        resize() {
          resizes++;
        },
        remove() {
          removes++;
        },
      };
    },
    onFailure: (code: MapFailure) => failures.push(code),
    subscribeResize: (_resize: () => void) => () => {
      stopped++;
    },
  };
  return {
    options,
    failures,
    counts: () => ({ creates, removes, resizes, stopped }),
  };
}
test("WebGL support failure renders a useful reason without constructing a map or making a request", () => {
  const f = fixture();
  const s = startMapSession({ ...f.options, supported: () => false });
  assert.equal(s, null);
  assert.equal(f.counts().creates, 0);
  assert.deepEqual(f.failures, ["unsupported"]);
  assert.match(mapFailureMessage("unsupported"), /WebGL 2/);
});
test("missing or failing ResizeObserver uses window resize while preserving the working map", () => {
  for (const broken of [false, true]) {
    const f = fixture();
    const s = startMapSession({
      ...f.options,
      observe: broken
        ? () => {
            throw Error("ResizeObserver unavailable");
          }
        : undefined,
    });
    assert.ok(s);
    s.map.resize();
    assert.equal(f.counts().creates, 1);
    assert.equal(f.counts().resizes, 1);
    assert.equal(f.failures.length, 0);
    s.dispose();
    s.dispose();
    assert.equal(f.counts().removes, 1);
    assert.equal(f.counts().stopped, 1);
  }
});
test("initialization failures stay distinct from unsupported browsers; tokens/URLs never enter diagnostic messages", () => {
  assert.equal(
    classifyMapFailure({
      status: 401,
      message: "https://private.example/token",
    }),
    "authorization",
  );
  assert.equal(
    classifyMapFailure({ message: "Failed to initialize WebGL" }),
    "unsupported",
  );
  assert.equal(
    classifyMapFailure({ message: "ResizeObserver is not defined" }),
    "initialization",
  );
  assert.equal(classifyMapFailure({ message: "Failed to fetch" }), "network");
  const f = fixture();
  assert.equal(
    startMapSession({
      ...f.options,
      create: () => {
        throw Error("worker blocked");
      },
    }),
    null,
  );
  assert.deepEqual(f.failures, ["initialization"]);
  for (const code of [
    "authorization",
    "configuration",
    "context_lost",
    "network",
    "library",
    "initialization",
  ] as const)
    assert.doesNotMatch(
      mapFailureMessage(code),
      /private\.example|pk\.|token=/,
    );
});
test("one map session remains the same resource during updates; resize cleanup runs once", () => {
  const f = fixture();
  let resize: () => void = () => {};
  const s = startMapSession({
    ...f.options,
    observe: (handler) => {
      resize = handler;
      return () => {};
    },
  })!;
  for (let i = 0; i < 25; i++) resize();
  assert.equal(f.counts().creates, 1);
  assert.equal(f.counts().resizes, 25);
  s.dispose();
  assert.equal(f.counts().removes, 1);
});

test("filter and location props cannot reconstruct the map: initialization effect depends only on explicit retry", async () => {
  const { readFile } = await import("node:fs/promises");
  const ts = await import("typescript");
  const source = await readFile("src/components/event-map.tsx", "utf8");
  const tree = ts.createSourceFile(
    "event-map.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  let checked = false;
  const visit = (node: import("typescript").Node) => {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(tree) === "useEffect" &&
      node.arguments[0]?.getText(tree).includes("startMapSession(")
    ) {
      assert.equal(node.arguments[1].getText(tree), "[attempt]");
      checked = true;
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  assert.ok(checked);
  assert.doesNotMatch(source, /navigator\.userAgent|watchPosition/);
});
