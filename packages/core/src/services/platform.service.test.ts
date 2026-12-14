import { describe, expect, it } from "vitest";
import { getPlatformStatus } from "./platform.service";

describe("getPlatformStatus", () => {
  it("returns ok status and supported product types", () => {
    const status = getPlatformStatus();

    expect(status.name).toBe("Orinth");
    expect(status.status).toBe("ok");
    expect(status.supportedProductTypes).toEqual(["GAME_TOPUP", "SUBSCRIPTION", "DIGITAL_CODE"]);
    expect(Number.isNaN(Date.parse(status.timestamp))).toBe(false);
  });
});
