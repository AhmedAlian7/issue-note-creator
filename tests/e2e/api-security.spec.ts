import { readdir } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import { db } from "@/server/db";
import { digest } from "@/server/auth";
import { test, expect } from "@playwright/test";

const id = "00000000-0000-4000-8000-000000000001";
const base = "src/app/api";
const routes = [
  ["GET", "cron/reports"],
  ["POST", "cron/reports"],
  ["GET", "health"],
  ["POST", "customers/[id]/aliases"],
  ["GET", "notes/[id]/pdf"],
  ["POST", "products/[id]/aliases"],
  ["POST", "products/[id]/images/sign"],
  ["POST", "products/[id]/images"],
  ["PUT", "products/[id]/images"],
  ["PATCH", "products/[id]/images"],
  ["DELETE", "products/[id]/images"],
  ["POST", "products/import"],
  ["POST", "products/suggest"],
  ["GET", "reports/export"],
  ["GET", "reports/pdf/[id]"],
  ["GET", "users"],
  ["POST", "telegram/webhook"],
  ["POST", "voice/edit"],
  ["POST", "voice/parse"],
  ["POST", "warehouse"],
];

test("every API route rejects requests without its credentials", async ({
  request,
  baseURL,
}) => {
  const files = (await readdir(base, { recursive: true }))
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file.endsWith("/route.ts"))
    .map((file) => file.replace("/route.ts", ""));
  expect([...new Set(routes.map(([, route]) => route))].sort()).toEqual(
    files.sort(),
  );
  for (const [method, route] of routes) {
    const response = await request.fetch("/api/" + route.replace("[id]", id), {
      method,
      headers: { Origin: baseURL! },
    });
    expect(response.status(), method + " /api/" + route).toBe(401);
    expect(response.headers()["x-request-id"]).toMatch(/^[\da-f-]{36}$/);
  }
});

test("picture commands, both PDF modes and image administration enforce session and role", async ({
  request,
  baseURL,
}) => {
  const origin = { Origin: baseURL! };
  for (const action of [
    "previewPicture",
    "retryPictures",
    "pictureProduct",
    "suggestPrintName",
  ]) {
    const response = await request.post("/api/warehouse", {
      headers: origin,
      data: { action, id },
    });
    expect(response.status()).toBe(401);
  }
  expect(
    (await request.get("/api/notes/" + id + "/pdf?download=1")).status(),
  ).toBe(401);
  for (const role of ["KEEPER", "ADMIN"] as const) {
    const token = randomBytes(32).toString("hex");
    await db.user.create({
      data: {
        name: role,
        role,
        username: randomUUID(),
        sessions: {
          create: {
            tokenHash: digest(token),
            expiresAt: new Date(Date.now() + 60000),
          },
        },
      },
    });
    const headers = { ...origin, Cookie: "__Host-warehouse=" + token };
    const response = await request.post("/api/warehouse", {
      headers,
      data: { action: "retryPictures", id, approved: true },
    });
    expect(response.status()).toBe(403);
    if (role === "KEEPER") {
      for (const [method, route] of routes.filter(
        ([, path]) => path.startsWith("products/") && !path.endsWith("aliases"),
      )) {
        expect(
          (
            await request.fetch("/api/" + route.replace("[id]", id), {
              method,
              headers,
            })
          ).status(),
          method + " " + route,
        ).toBe(403);
      }
    }
  }
});

test("cross-origin writes are rejected before the handler", async ({
  request,
}) => {
  const response = await request.post("/api/warehouse", {
    headers: { Origin: "https://unrelated.example.test" },
    data: { action: "confirm", id },
  });
  expect(response.status()).toBe(403);
  expect(response.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(response.headers()["referrer-policy"]).toBe(
    "strict-origin-when-cross-origin",
  );
});

test("the app remains ready when Telegram is unavailable", async ({
  request,
}) => {
  const response = await request.get("/api/health", {
    headers: { Authorization: "Bearer isolated-playwright-health-secret" },
  });
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({
    ok: true,
    database: true,
    chromium: true,
    telegram: "down",
  });
});
