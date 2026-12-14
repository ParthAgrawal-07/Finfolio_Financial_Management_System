import { z } from "zod";

const id = (prefix: string) =>
  z.string().regex(new RegExp(`^${prefix}[A-Za-z0-9_-]{1,40}$`), `must look like ${prefix}…`);

export const UserIdParams = z.object({ userId: id("U") });
export const AccountIdParams = z.object({ accountId: id("ACC") });
