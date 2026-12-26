import test from "node:test";
import assert from "node:assert/strict";
import {
  nextReportDelay,
  checkReports,
  parseRevision,
  rollout,
} from "./altare.mjs";

const marker = "a".repeat(40) + " 100 1";
const current = { slot: "blue", marker: "b".repeat(40) + " 99 1" };
function fixture() {
  const events = [];
  const ops = {
    prepare: async (_, slot) => events.push("prepare " + slot),
    activate: async (slot) => events.push("activate " + slot),
    revision: async () => marker,
    publicLogin: async () => events.push("login"),
    save: async (state) => events.push("save " + state.slot),
  };
  return { ops, events };
}

test("only accepts a full commit ID and numeric run identifiers", () => {
  assert.equal(parseRevision(marker + "\n"), marker);
  for (const value of ["main", "../blue", marker + " extra", "<html>"]) {
    assert.throws(() => parseRevision(value));
  }
});
test("switches only once and saves after the public check", async () => {
  const { ops, events } = fixture();
  const live = await rollout(current, marker, ops);
  assert.deepEqual(live, { slot: "green", marker });
  await rollout(live, marker, ops);
  assert.deepEqual(events, [
    "prepare green",
    "activate green",
    "login",
    "save green",
  ]);
});
test("a broken build never touches production", async () => {
  const { ops, events } = fixture();
  ops.prepare = async () => {
    throw Error("broken");
  };
  await assert.rejects(rollout(current, marker, ops), /broken/);
  assert.deepEqual(events, []);
});
test("a superseded candidate cannot go live", async () => {
  const { ops, events } = fixture();
  ops.revision = async () => marker + "0";
  assert.equal(await rollout(current, marker, ops), current);
  assert.deepEqual(events, ["prepare green"]);
});
test("rolls back and rejects a bad promotion until a new run", async () => {
  const { ops, events } = fixture();
  ops.publicLogin = async () => {
    throw Error("unavailable");
  };
  const state = await rollout(current, marker, ops);
  assert.deepEqual(state, { ...current, rejected: marker });
  await rollout(state, marker, ops);
  assert.deepEqual(events, [
    "prepare green",
    "activate green",
    "activate blue",
    "save blue",
  ]);
});

test("report checks run at seven past each UTC hour", () => {
  assert.equal(nextReportDelay(Date.parse("2026-12-31T23:06:59Z")), 1000);
  assert.equal(nextReportDelay(Date.parse("2026-12-31T23:07:00Z")), 3600000);
  assert.equal(nextReportDelay(Date.parse("2026-12-31T23:59:00Z")), 480000);
});

test("startup checks credentials without dispatching reports", async () => {
  await checkReports("test", true, async (url, options) => {
    assert.equal(url, "https://italiannotes.netlify.app/api/cron/reports");
    assert.equal(options.method, "POST");
    assert.ok(options.body);
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.Authorization, "Bearer test");
    return Response.json({ error: "invalid" }, { status: 400 });
  });
  await assert.rejects(
    checkReports("test", true, async () => new Response(null, { status: 401 })),
    /401/,
  );
});

test("hourly checks validate the application response", async () => {
  await checkReports("test", false, async (_, options) => {
    assert.equal(options.body, undefined);
    return Response.json({ ok: true, results: [] });
  });
  await assert.rejects(
    checkReports("test", false, async () =>
      Response.json({ ok: true, results: [{ status: "failed" }] }),
    ),
    /Delivery failed/,
  );
});
