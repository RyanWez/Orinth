import { createAuthClient } from "better-auth/react";

export function createOrinthAuthClient(baseURL: string) {
  return createAuthClient({
    baseURL,
  });
}

export type OrinthAuthClient = ReturnType<typeof createOrinthAuthClient>;
