import { createOrinthAuthClient } from "@orinth/auth/client";
import { adminEnv } from "./env";

export const authClient = createOrinthAuthClient(adminEnv.NEXT_PUBLIC_API_URL);
