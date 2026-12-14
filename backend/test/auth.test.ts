import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createTestContext, DEMO_PASSWORD, loginAs, USERS } from "./helpers/app";

const ctx = createTestContext();
afterAll(() => ctx.close());

describe("POST /api/v1/auth/login", () => {
  it("returns a bearer token and the profile for valid credentials", async () => {
    const res = await request(ctx.app)
      .post("/api/v1/auth/login")
      .send({ email: USERS.rahul.email.toUpperCase(), password: DEMO_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      token_type: "Bearer",
      expires_in: 3600,
      user: { user_id: "U001", first_name: "Rahul", role: "Client" },
    });
    expect(res.body.user).not.toHaveProperty("password_hash");
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const wrongPassword = await request(ctx.app)
      .post("/api/v1/auth/login")
      .send({ email: USERS.rahul.email, password: "not-the-password" });
    const unknownEmail = await request(ctx.app)
      .post("/api/v1/auth/login")
      .send({ email: "nobody@finfolio.example", password: "not-the-password" });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
  });

  it("rejects a malformed body with field-level details", async () => {
    const res = await request(ctx.app).post("/api/v1/auth/login").send({ email: "not-an-email" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.details.fieldErrors).toHaveProperty("email");
    expect(res.body.error.details.fieldErrors).toHaveProperty("password");
  });

  it("rate-limits repeated login attempts", async () => {
    const limited = createTestContext({ LOGIN_RATE_LIMIT_PER_MINUTE: "2" });
    try {
      const attempt = () =>
        request(limited.app).post("/api/v1/auth/login").send({ email: USERS.rahul.email, password: "x" });
      await attempt();
      await attempt();
      const third = await attempt();
      expect(third.status).toBe(429);
      expect(third.body.error.code).toBe("RATE_LIMITED");
    } finally {
      await limited.close();
    }
  });
});

describe("authentication on protected routes", () => {
  it("returns the caller's profile from GET /auth/me", async () => {
    const token = await loginAs(ctx.app, USERS.amit.email);
    const res = await request(ctx.app).get("/api/v1/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ user_id: "U011", role: "Advisor" });
  });

  it("rejects requests without a token", async () => {
    const res = await request(ctx.app).get("/api/v1/users/U001/portfolio");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("rejects a token signed with another secret", async () => {
    const forged = jwt.sign({ role: "Advisor", name: "Mallory" }, "a-different-secret-that-is-long-enough!", {
      subject: "U011",
      issuer: "finfolio-api",
      audience: "finfolio-web",
    });
    const res = await request(ctx.app).get("/api/v1/auth/me").set("Authorization", `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  it('rejects an unsigned "alg: none" token', async () => {
    const unsigned = jwt.sign({ role: "Advisor", name: "Mallory" }, "", {
      algorithm: "none",
      subject: "U011",
      issuer: "finfolio-api",
      audience: "finfolio-web",
    });
    const res = await request(ctx.app).get("/api/v1/auth/me").set("Authorization", `Bearer ${unsigned}`);
    expect(res.status).toBe(401);
  });

  it("echoes a request id on every response", async () => {
    const res = await request(ctx.app).get("/health").set("X-Request-Id", "trace-123");
    expect(res.headers["x-request-id"]).toBe("trace-123");
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const token = await loginAs(ctx.app, USERS.rahul.email);
    const res = await request(ctx.app).get("/api/v1/nope").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});
