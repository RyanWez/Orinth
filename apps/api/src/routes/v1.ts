import { Hono } from "hono";
import type { ApiSuccessResponse } from "@orinth/types";

export const v1Router = new Hono();

v1Router.get("/meta", (c) => {
  const body: ApiSuccessResponse<{ service: string; version: string }> = {
    ok: true,
    data: {
      service: "orinth-api",
      version: "v1",
    },
  };
  return c.json(body, 200);
});
