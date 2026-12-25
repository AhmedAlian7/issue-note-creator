import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";

afterEach(() => vi.unstubAllEnvs());

function request(origin: string) {
  return new NextRequest("https://italiannotes.netlify.app/login", {
    method: "POST",
    headers: {
      origin,
      host: "italiannotes.netlify.app",
      "x-forwarded-proto": "https",
      "next-action": "test-action",
    },
  });
}

it("accepts same-origin server actions when APP_BASE_URL is stale", () => {
  vi.stubEnv("APP_BASE_URL", "http://localhost:3000");

  const response = proxy(request("https://italiannotes.netlify.app"));

  expect(response.status).toBe(200);
});

it("rejects cross-origin server actions", () => {
  const response = proxy(request("https://unrelated.example.test"));

  expect(response.status).toBe(403);
});

it.each(["/login", "/api/notes"])(
  "requires the public HTTPS origin behind a TLS proxy on %s",
  (path) => {
    vi.stubEnv("APP_BASE_URL", "https://notes.example.test/");
    function submit(origin?: string) {
      const headers = new Headers({
        host: "internal:3000",
        "x-forwarded-proto": "http",
      });
      if (path === "/login") headers.set("next-action", "test-action");
      if (origin) headers.set("origin", origin);
      return proxy(
        new NextRequest("http://internal:3000" + path, {
          method: "POST",
          headers,
        }),
      );
    }
    const accepted = submit("https://notes.example.test");
    expect(accepted.status).toBe(200);
    if (path === "/login") {
      expect(
        accepted.headers.get("x-middleware-request-x-forwarded-host"),
      ).toBe("notes.example.test");
    }
    expect(submit("http://internal:3000").status).toBe(403);
    expect(submit("https://other.example.test").status).toBe(403);
    expect(submit().status).toBe(403);
  },
);
