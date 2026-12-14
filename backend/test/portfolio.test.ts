import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cents, createTestContext, loginAs, USERS } from "./helpers/app";

const ctx = createTestContext();
let token: string;

beforeAll(async () => {
  token = await loginAs(ctx.app, USERS.rahul.email);
});
afterAll(() => ctx.close());

describe("GET /api/v1/users/:userId/portfolio", () => {
  it("values every holding at the latest close and returns money as decimal strings", async () => {
    const res = await request(ctx.app).get(`/api/v1/users/${USERS.rahul.id}/portfolio`).set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    const { holdings, summary } = res.body.data;
    expect(holdings).toHaveLength(4);
    for (const holding of holdings) {
      expect(holding.price_date).toBe("2026-04-21");
      for (const field of ["average_buy_price", "current_price", "cost_basis", "market_value", "unrealised_pnl"]) {
        expect(typeof holding[field]).toBe("string");
        expect(holding[field]).toMatch(/^-?\d+\.\d{2}$/);
      }
      expect(cents(holding.market_value) - cents(holding.cost_basis)).toBe(cents(holding.unrealised_pnl));
    }

    const sum = (field: string) => holdings.reduce((total: bigint, h: Record<string, string>) => total + cents(h[field]!), 0n);
    expect(cents(summary.market_value)).toBe(sum("market_value"));
    expect(cents(summary.cost_basis)).toBe(sum("cost_basis"));
    expect(cents(summary.unrealised_pnl)).toBe(sum("unrealised_pnl"));
    expect(summary.unpriced_holdings).toBe(0);
  });

  it("uses the primary sector of multi-sector companies", async () => {
    const res = await request(ctx.app).get(`/api/v1/users/${USERS.rahul.id}/portfolio`).set("Authorization", `Bearer ${token}`);
    const reliance = res.body.data.holdings.find((h: { ticker_symbol: string }) => h.ticker_symbol === "RELIANCE");
    expect(reliance.sector).toBe("Energy");
  });

  it("reports an unpriced holding instead of valuing it at cost", async () => {
    await ctx.db.query(
      `INSERT INTO security (security_id, company_id, ticker_symbol, name, security_type, exchange)
       VALUES ('SEC90', NULL, 'NEWIPO', 'Unlisted IPO', 'Stock', 'NSE')`,
    );
    await ctx.db.query(
      `INSERT INTO portfolio (portfolio_id, user_id, portfolio_name) VALUES ('PORT90', 'U003', 'Vikram IPO')`,
    );
    await ctx.db.query(
      `INSERT INTO portfolio_holding VALUES ('PORT90', 'SEC90', 10, 100.00)`,
    );
    const vikram = await loginAs(ctx.app, USERS.vikram.email);
    const res = await request(ctx.app).get(`/api/v1/users/${USERS.vikram.id}/portfolio`).set("Authorization", `Bearer ${vikram}`);

    const ipo = res.body.data.holdings.find((h: { ticker_symbol: string }) => h.ticker_symbol === "NEWIPO");
    expect(ipo).toMatchObject({ current_price: null, market_value: null, sector: "Unclassified", cost_basis: "1000.00" });
    expect(res.body.data.summary).toMatchObject({ unpriced_holdings: 1, market_value: null, unrealised_pnl: null });
  });
});

describe("GET /api/v1/market/securities", () => {
  it("returns the latest quote, day change and analyst consensus", async () => {
    const res = await request(ctx.app).get("/api/v1/market/securities").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    const tcs = res.body.data.find((s: { ticker_symbol: string }) => s.ticker_symbol === "TCS");
    expect(tcs).toMatchObject({ exchange: "NSE", sector: "IT", trade_date: "2026-04-21", consensus_rating: "Buy" });
    expect(tcs.close_price).toMatch(/^\d+\.\d{2}$/);
    expect(tcs.change).toMatch(/^-?\d+\.\d{2}$/);
  });
});
