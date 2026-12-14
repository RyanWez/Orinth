import { createOrinthAuthClient } from "@orinth/auth/client";
import { webEnv } from "./env";

export const authClient = createOrinthAuthClient(webEnv.NEXT_PUBLIC_API_URL);
