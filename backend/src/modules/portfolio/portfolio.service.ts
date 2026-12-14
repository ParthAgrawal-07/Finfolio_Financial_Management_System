import type { Cache } from "../../cache/cache";
import type { HoldingRow, PortfolioRepository, PortfolioSummary } from "./portfolio.repository";

export interface PortfolioView {
  user_id: string;
  summary: PortfolioSummary;
  holdings: HoldingRow[];
  as_of: string;
}

export class PortfolioService {
  constructor(
    private readonly repository: PortfolioRepository,
    private readonly cache: Cache,
    private readonly ttlSeconds: number,
  ) {}

  async forUser(userId: string): Promise<{ value: PortfolioView; hit: boolean }> {
    return this.cache.getOrLoad(`portfolio:${userId}`, this.ttlSeconds, async () => {
      const [holdings, summary] = await Promise.all([
        this.repository.holdings(userId),
        this.repository.summary(userId),
      ]);
      return { user_id: userId, summary, holdings, as_of: new Date().toISOString() };
    });
  }
}
