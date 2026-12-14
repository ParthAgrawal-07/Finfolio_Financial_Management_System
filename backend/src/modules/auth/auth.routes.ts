import { Router, type RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { principalOf } from "../../auth/middleware";
import { parse } from "../../lib/validate";
import type { AuthService } from "./auth.service";

const LoginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export function authRoutes(auth: AuthService, authenticate: RequestHandler, loginsPerMinute: number): Router {
  const router = Router();

  // Slow down password guessing from a single address.
  const loginLimiter = rateLimit({
    windowMs: 60_000,
    limit: loginsPerMinute,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ error: { code: "RATE_LIMITED", message: "Too many login attempts; try again in a minute" } });
    },
  });

  router.post("/login", loginLimiter, async (req, res) => {
    const { email, password } = parse(LoginSchema, req.body);
    res.json(await auth.login(email, password));
  });

  router.get("/me", authenticate, async (req, res) => {
    res.json({ data: await auth.profile(principalOf(req).userId) });
  });

  return router;
}
