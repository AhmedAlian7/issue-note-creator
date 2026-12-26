// Installed separately from releases. Run from the Altare volume root with Node 24.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { setTimeout as sleep } from "node:timers/promises";

const repo = "AhmedAlian7/issue-note-creator";
const production = Number(process.env.SERVER_PORT);
const probe = production === 3100 ? 3101 : 3100;
const origin = process.env.APP_BASE_URL;
const stateFile = "private/altare-state.json";
function log(message) {
  const line = new Date().toISOString() + " " + message;
  console.log(line);
  if (import.meta.main) {
    try {
      appendFileSync("deployment.log", line + "\n");
    } catch {
      // A full log volume must not prevent rollback.
    }
  }
}
const buildEnv = {
  ...process.env,
  CIRCLE_NODE_TOTAL: "2",
  NODE_OPTIONS: "--max-old-space-size=2304",
};
for (const key of [
  "DATABASE_URL",
  "SESSION_SECRET",
  "HEALTH_SECRET",
  "CRON_SECRET",
  "NODE_ENV",
]) {
  delete buildEnv[key];
}

export function parseRevision(value) {
  const line = value.trim();
  if (!/^[a-f0-9]{40} [0-9]+ [0-9]+$/.test(line))
    throw Error("Invalid release marker");
  return line;
}

async function revision() {
  const url =
    "https://raw.githubusercontent.com/" + repo + "/altare-verified/revision";
  const res = await fetch(url + "?poll=" + Math.floor(Date.now() / 120000), {
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw Error("Release marker HTTP " + res.status);
  return parseRevision(await res.text());
}

async function build(sha, dir) {
  // Only the inactive slot may be replaced. Never derive a disk path from Git.
  if (!["blue", "green"].includes(dir)) throw Error("Invalid slot");
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir);
  const response = await fetch(
    "https://codeload.github.com/" + repo + "/tar.gz/" + sha,
    {
      signal: AbortSignal.timeout(120000),
    },
  );
  if (!response.ok) throw Error("Source download HTTP " + response.status);
  await pipeline(response.body, createWriteStream(dir + "/source.tgz"));
  async function run(command, args) {
    const child = spawn(command, args, {
      cwd: dir,
      env: buildEnv,
      stdio: "inherit",
      timeout: 600000,
    });
    const [exit] = await once(child, "exit");
    if (exit !== 0) throw Error(command + " " + args[0] + " failed");
  }
  await run("tar", ["-xzf", "source.tgz", "--strip-components=1"]);
  await run("pnpm", ["install", "--frozen-lockfile"]);
  await run("pnpm", ["build"]);
  await run("pnpm", [
    "exec",
    "playwright",
    "install",
    "chromium",
    "--only-shell",
  ]);
  await rm(dir + "/.next/cache", { recursive: true, force: true });
}

function launch(dir, port) {
  const host = port === production ? "0.0.0.0" : "127.0.0.1";
  return spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      host,
      "-p",
      String(port),
    ],
    {
      cwd: dir,
      stdio: "inherit",
      env: { ...process.env, PORT: String(port) },
    },
  );
}

function running(child) {
  return child?.pid && child.exitCode === null && child.signalCode === null;
}

async function stop(child) {
  if (!running(child)) return;
  const exited = once(child, "exit");
  const timer = setTimeout(() => child.kill("SIGKILL"), 12000);
  child.kill("SIGTERM");
  try {
    await exited;
  } finally {
    clearTimeout(timer);
  }
}

async function healthy(child, port) {
  for (let attempt = 0; attempt < 10 && running(child); attempt++) {
    try {
      const res = await fetch("http://127.0.0.1:" + port + "/api/health", {
        headers: { Authorization: "Bearer " + process.env.HEALTH_SECRET },
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
      const status = await res.json();
      if (
        res.ok &&
        status.database &&
        status.chromium &&
        status.ok &&
        running(child)
      )
        return;
    } catch {
      /* startup may still be in progress */
    }
    await sleep(2000);
  }
  throw Error("Database or Chromium readiness failed");
}

async function publicLogin() {
  for (let n = 0; n < 5; n++) {
    try {
      const res = await fetch(new URL("/login", origin), {
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok && (await res.text()).includes('name="username"')) return;
    } catch {
      /* allow the HTTPS proxy to reconnect */
    }
    await sleep(3000);
  }
  throw Error("Public login check failed");
}

async function save(state) {
  await writeFile(stateFile + ".tmp", JSON.stringify(state));
  await rename(stateFile + ".tmp", stateFile);
}

export async function rollout(state, marker, ops) {
  if (state.marker === marker || state.rejected === marker) return state;
  const slot = state.slot === "blue" ? "green" : "blue";
  const sha = marker.split(" ")[0];
  log("Preparing " + sha + " in " + slot);
  await ops.prepare(sha, slot);
  if ((await ops.revision()) !== marker) return state;
  try {
    await ops.activate(slot);
    await ops.publicLogin();
    const next = { slot, marker };
    await ops.save(next);
    log("Live " + sha);
    return next;
  } catch (error) {
    log("Rolling back to " + state.slot + ": " + error.message);
    await ops.activate(state.slot);
    const restored = { ...state, rejected: marker };
    await ops.save(restored);
    return restored;
  }
}

export function nextReportDelay(now) {
  const hour = 3600000;
  return hour - ((now + hour - 7 * 60000) % hour);
}

export async function checkReports(secret, probeOnly, request = fetch) {
  if (!secret) throw Error("Missing report credential");
  const response = await request(
    "https://italiannotes.netlify.app/api/cron/reports",
    {
      // A nonempty body is rejected after authentication and before delivery.
      ...(probeOnly ? { method: "POST", body: "probe" } : {}),
      headers: { Authorization: "Bearer " + secret },
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    },
  );
  if (response.status !== (probeOnly ? 400 : 200))
    throw Error("HTTP " + response.status);
  const data = await response.json();
  if (probeOnly && data.error) return;
  if (probeOnly || !data.ok || !Array.isArray(data.results))
    throw Error("Invalid report response");
  if (data.results.some((item) => item.status === "failed"))
    throw Error("Delivery failed");
}

async function scheduleReports() {
  for (let probeOnly = true; ; probeOnly = false) {
    if (!probeOnly) await sleep(nextReportDelay(Date.now()));
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const secret = await readFile("private/report-token", "utf8");
        await checkReports(secret.trim(), probeOnly);
        log(
          probeOnly
            ? "Report timer authenticated, hourly at :07"
            : "Report check OK",
        );
        break;
      } catch (error) {
        log("Report timer attempt " + attempt + ": " + error.message);
        if (attempt < 3) await sleep(10000);
      }
    }
  }
}

async function main() {
  let state = { slot: "app-login" };
  try {
    state = JSON.parse(await readFile(stateFile, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (!["app-login", "blue", "green"].includes(state.slot))
    throw Error("Invalid active slot");
  let live = launch(state.slot, production);
  let candidate;
  const shutdown = async () => {
    await Promise.all([stop(candidate), stop(live)]);
    process.exit(0);
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  const ops = {
    revision,
    publicLogin,
    save,
    async prepare(sha, slot) {
      await build(sha, slot);
      candidate = launch(slot, probe);
      try {
        await healthy(candidate, probe);
      } finally {
        await stop(candidate);
      }
    },
    async activate(slot) {
      await stop(live);
      live = launch(slot, production);
      await healthy(live, production);
    },
  };
  log("Serving " + state.slot);
  void scheduleReports();
  let failed,
    failures = 0;
  for (;;) {
    if (!running(live)) live = launch(state.slot, production);
    let marker;
    try {
      marker = await revision();
      if (marker !== failed || failures < 3) {
        state = await rollout(state, marker, ops);
        failed = undefined;
        failures = 0;
      }
    } catch (error) {
      log("Altare update: " + error.message);
      if (marker) {
        failures = marker === failed ? failures + 1 : 1;
        failed = marker;
      }
    }
    for (let i = 0; i < 24 && running(live); i++) await sleep(5000);
    if (!running(live)) await sleep(3000);
  }
}
if (import.meta.main) await main();
