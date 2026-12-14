/**
 * Authorization policy, kept in one place so every route asks the same
 * question the same way.
 *
 *   - A client can read and change only their own data.
 *   - An advisor can additionally read (never change) the data of clients
 *     assigned to them in advisory_assignment.
 */
import type { Queryable } from "../db/pool";
import { ForbiddenError } from "../lib/errors";
import type { Principal } from "./principal";

export class AccessPolicy {
  constructor(private readonly db: Queryable) {}

  async canReadUser(principal: Principal, userId: string): Promise<boolean> {
    if (principal.userId === userId) return true;
    if (principal.role !== "Advisor") return false;
    const { rowCount } = await this.db.query(
      "SELECT 1 FROM advisory_assignment WHERE advisor_id = $1 AND client_id = $2",
      [principal.userId, userId],
    );
    return (rowCount ?? 0) > 0;
  }

  async assertCanReadUser(principal: Principal, userId: string): Promise<void> {
    if (!(await this.canReadUser(principal, userId))) {
      throw new ForbiddenError();
    }
  }
}
