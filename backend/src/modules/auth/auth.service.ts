import bcrypt from "bcryptjs";
import type { Queryable } from "../../db/pool";
import { UnauthorizedError } from "../../lib/errors";
import type { Principal, Role } from "../../auth/principal";
import type { TokenService } from "../../auth/tokens";

// Compared against when the email is unknown, so a failed login takes the
// same time whether or not the account exists (no user enumeration).
const DUMMY_HASH = "$2b$10$tupz8z0GLtyzzPCCg39nPuJ8mpxlnWOMM/qVNLNrxdwqBirIYynCK";

export interface UserProfile {
  user_id: string;
  first_name: string;
  last_name: string;
  role: Role;
  email: string;
}

export interface LoginResult {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  user: UserProfile;
}

export class AuthService {
  constructor(
    private readonly db: Queryable,
    private readonly tokens: TokenService,
  ) {}

  async login(email: string, password: string): Promise<LoginResult> {
    const { rows } = await this.db.query<UserProfile & { password_hash: string }>(
      `SELECT u.user_id, u.first_name, u.last_name, u.role, e.email, u.password_hash
         FROM user_email e
         JOIN app_user u ON u.user_id = e.user_id
        WHERE lower(e.email) = lower($1)`,
      [email],
    );
    const row = rows[0];
    const passwordMatches = await bcrypt.compare(password, row?.password_hash ?? DUMMY_HASH);
    if (!row || !passwordMatches) {
      throw new UnauthorizedError("Email or password is incorrect");
    }

    const { password_hash: _hash, ...user } = row;
    const principal: Principal = {
      userId: user.user_id,
      role: user.role,
      name: `${user.first_name} ${user.last_name}`,
    };
    return {
      access_token: this.tokens.issue(principal),
      token_type: "Bearer",
      expires_in: this.tokens.ttlSeconds,
      user,
    };
  }

  async profile(userId: string): Promise<UserProfile> {
    const { rows } = await this.db.query<UserProfile>(
      `SELECT u.user_id, u.first_name, u.last_name, u.role,
              (SELECT min(email) FROM user_email WHERE user_id = u.user_id) AS email
         FROM app_user u
        WHERE u.user_id = $1`,
      [userId],
    );
    const user = rows[0];
    if (!user) throw new UnauthorizedError("This account no longer exists");
    return user;
  }
}
