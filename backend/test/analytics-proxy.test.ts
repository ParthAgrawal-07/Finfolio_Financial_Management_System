import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestContext, loginAs, USERS, type TestContext } from "./helpers/app";

let upstream: Server;
let ctx: TestContext;
let token: string;
const seenPaths: string[] = [];

beforeAll(async () => {
  upstream = createServer((req, res) => {
    seenPaths.push(req.url ?? "");
    if (req.url?.startsWith("/analytics/profit-ranking")) {
      res.writeHead(500).end();
      return;
    }
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ data: [], path: req.url }));
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const { port } = upstream.address() as AddressInfo;
  ctx = createTestContext({ ANALYTICS_URL: `http://127.0.0.1:${port}` });
  token = await loginAs(ctx.app, USERS.rahul.email);
});
afterAll(async () => {
  await ctx.close();
  await new Promise((resolve) => upstream.close(resolve));
});

describe("analytics gateway", () => {
  it("forwards to the analytics service", async () => {
    const res = await request(ctx.app).get("/api/v1/analytics/revenue-running-total").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.path).toBe("/analytics/revenue-running-total");
  });

  it("checks access before forwarding a per-user request", async () => {
    const before = seenPaths.length;
    const res = await request(ctx.app).get(`/api/v1/analytics/pnl-summary/${USERS.priya.id}`).set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(seenPaths.length).toBe(before);
  });

  it("maps an upstream failure to 502 without leaking its details", async () => {
    const res = await request(ctx.app).get("/api/v1/analytics/profit-ranking").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("UPSTREAM_UNAVAILABLE");
  });

  it("returns 502 when the analytics service is down", async () => {
    const down = createTestContext({ ANALYTICS_URL: "http://127.0.0.1:9" });
    try {
      const res = await request(down.app).get("/api/v1/analytics/revenue-running-total").set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(502);
    } finally {
      await down.close();
    }
  });
});
