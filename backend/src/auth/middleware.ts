import type { RequestHandler } from "express";
import { UnauthorizedError } from "../lib/errors";
import type { Principal } from "./principal";
import type { TokenService } from "./tokens";

export function authenticate(tokens: TokenService): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization ?? "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || !token) {
      throw new UnauthorizedError();
    }
    req.principal = tokens.verify(token);
    next();
  };
}

/** For handlers mounted behind `authenticate`. */
export function principalOf(req: { principal?: Principal }): Principal {
  if (!req.principal) throw new UnauthorizedError();
  return req.principal;
}
