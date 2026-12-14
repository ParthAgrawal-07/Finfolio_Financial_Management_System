import jwt from "jsonwebtoken";
import { z } from "zod";
import { UnauthorizedError } from "../lib/errors";
import type { Principal } from "./principal";

const ISSUER = "finfolio-api";
const AUDIENCE = "finfolio-web";

const ClaimsSchema = z.object({
  sub: z.string().min(1),
  role: z.enum(["Client", "Advisor"]),
  name: z.string(),
});

export class TokenService {
  constructor(
    private readonly secret: string,
    readonly ttlSeconds: number,
  ) {}

  issue(principal: Principal): string {
    return jwt.sign({ role: principal.role, name: principal.name }, this.secret, {
      algorithm: "HS256",
      subject: principal.userId,
      issuer: ISSUER,
      audience: AUDIENCE,
      expiresIn: this.ttlSeconds,
    });
  }

  verify(token: string): Principal {
    let payload: unknown;
    try {
      // Pin the algorithm: never let the token header choose it.
      payload = jwt.verify(token, this.secret, { algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE });
    } catch {
      throw new UnauthorizedError("The access token is invalid or has expired");
    }
    const claims = ClaimsSchema.safeParse(payload);
    if (!claims.success) throw new UnauthorizedError("The access token is malformed");
    return { userId: claims.data.sub, role: claims.data.role, name: claims.data.name };
  }
}
