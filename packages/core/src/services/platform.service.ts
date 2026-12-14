import type { ProductType } from "@orinth/types";

export interface PlatformStatus {
  name: string;
  status: "ok";
  supportedProductTypes: readonly ProductType[];
  timestamp: string;
}

export function getPlatformStatus(): PlatformStatus {
  return {
    name: "Orinth",
    status: "ok",
    supportedProductTypes: ["GAME_TOPUP", "SUBSCRIPTION", "DIGITAL_CODE"],
    timestamp: new Date().toISOString(),
  };
}
