import type { MiddlewareHandler } from "hono";
import type { Auth } from "@orinth/auth";
import { ForbiddenError, UnauthorizedError } from "@orinth/core";
import { UserRoleSchema, type UserRole } from "@orinth/types";

export interface AuthSessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export type AuthEnv = {
  Variables: {
    authUser: AuthSessionUser;
  };
};

export type SessionResolver = (headers: Headers) => Promise<AuthSessionUser | null>;

export function createBetterAuthSessionResolver(auth: Auth): SessionResolver {
  return async (headers: Headers): Promise<AuthSessionUser | null> => {
    const session = await auth.api.getSession({ headers });
    if (!session?.user) {
      return null;
    }

    const rawRole = (session.user as { role?: unknown }).role;
    const parsedRole = UserRoleSchema.safeParse(rawRole);

    return {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      role: parsedRole.success ? parsedRole.data : "CUSTOMER",
    };
  };
}

export function requireRoles(
  resolveSession: SessionResolver,
  allowedRoles: readonly UserRole[],
): MiddlewareHandler<AuthEnv> {
  return async (c, next) => {
    const user = await resolveSession(c.req.raw.headers);
    if (!user) {
      throw new UnauthorizedError("Authentication required");
    }

    if (!allowedRoles.includes(user.role)) {
      throw new ForbiddenError("Insufficient permissions");
    }

    c.set("authUser", user);
    await next();
  };
}
