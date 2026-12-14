import pino, { type Logger } from "pino";

export type { Logger };

export function createLogger(level: string, pretty = false): Logger {
  return pino({
    level,
    base: { service: "finfolio-api" },
    // Never write credentials or tokens to the logs.
    redact: ["req.headers.authorization", "req.headers.cookie", "password", "*.password"],
    ...(pretty ? {} : { timestamp: pino.stdTimeFunctions.isoTime }),
  });
}
