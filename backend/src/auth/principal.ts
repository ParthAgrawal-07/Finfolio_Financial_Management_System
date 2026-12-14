export type Role = "Client" | "Advisor";

/** The authenticated caller, taken from a verified access token. */
export interface Principal {
  userId: string;
  role: Role;
  name: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      principal?: Principal;
    }
  }
}
