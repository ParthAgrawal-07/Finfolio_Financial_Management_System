import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestContext, loginAs, USERS } from "./helpers/app";

const ctx = createTestContext();
let clientToken: string;
let advisorToken: string;

beforeAll(async () => {
  clientToken = await loginAs(ctx.app, USERS.rahul.email);
  advisorToken = await loginAs(ctx.app, USERS.amit.email);
});
afterAll(() => ctx.close());

const get = (path: string, token: string) => request(ctx.app).get(path).set("Authorization", `Bearer ${token}`);

describe("role-based access", () => {
  it.each(["portfolio", "accounts", "fixed-deposits", "transactions"])("a client can read their own %s", async (resource) => {
    const res = await get(`/api/v1/users/${USERS.rahul.id}/${resource}`, clientToken);
    expect(res.status).toBe(200);
  });

  it.each(["portfolio", "accounts", "fixed-deposits", "transactions"])(
    "a client cannot read another client's %s",
    async (resource) => {
      const res = await get(`/api/v1/users/${USERS.priya.id}/${resource}`, clientToken);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
    },
  );

  it("an advisor can read an assigned client's portfolio", async () => {
    const res = await get(`/api/v1/users/${USERS.rahul.id}/portfolio`, advisorToken);
    expect(res.status).toBe(200);
  });

  it("an advisor cannot read a client who is not assigned to them", async () => {
    const res = await get(`/api/v1/users/${USERS.kavita.id}/portfolio`, advisorToken);
    expect(res.status).toBe(403);
  });

  it("an advisor cannot move money in a client's account", async () => {
    const res = await request(ctx.app)
      .post("/api/v1/accounts/ACC01/transactions")
      .set("Authorization", `Bearer ${advisorToken}`)
      .send({ txn_type: "Withdrawal", amount: "1.00" });
    expect(res.status).toBe(404);
  });

  it("lists an advisor's client book with assets under advice", async () => {
    const res = await get("/api/v1/advisors/me/clients", advisorToken);
    expect(res.status).toBe(200);
    expect(res.body.data.map((c: { user_id: string }) => c.user_id).sort()).toEqual(["U001", "U002", "U003", "U004"]);
    for (const client of res.body.data) {
      expect(client.assets_under_advice).toMatch(/^\d+\.\d{2}$/);
    }
  });

  it("refuses the client book to a client", async () => {
    const res = await get("/api/v1/advisors/me/clients", clientToken);
    expect(res.status).toBe(403);
  });

  it("validates path parameters", async () => {
    const res = await get("/api/v1/users/'; DROP TABLE app_user;--/portfolio", clientToken);
    expect(res.status).toBe(400);
  });
});
