import { describe, expect, it } from "vitest";
import { getOfferGroupSortRank, OFFER_GROUPS, resolveOfferGroup } from "./offer-group";

describe("resolveOfferGroup", () => {
  it("groups Mobile Legends (Global) offers into First Top-Up Bonus, Passes & Memberships, and Diamonds", () => {
    expect(resolveOfferGroup("50 + 5 Diamonds (First Top-Up Bonus)")).toBe(
      OFFER_GROUPS.FIRST_TOPUP,
    );
    expect(resolveOfferGroup("500 + 65 Diamonds (First Top-Up Bonus)")).toBe(
      OFFER_GROUPS.FIRST_TOPUP,
    );

    expect(resolveOfferGroup("Weekly Pass")).toBe(OFFER_GROUPS.PASSES);
    expect(resolveOfferGroup("Weekly Diamond Pass")).toBe(OFFER_GROUPS.PASSES);
    expect(resolveOfferGroup("Weekly Elite Pack")).toBe(OFFER_GROUPS.PASSES);
    expect(resolveOfferGroup("Monthly Elite Pack")).toBe(OFFER_GROUPS.PASSES);
    expect(resolveOfferGroup("Twilight Pass")).toBe(OFFER_GROUPS.PASSES);

    expect(resolveOfferGroup("78 + 8 Diamonds")).toBe(OFFER_GROUPS.DIAMONDS);
    expect(resolveOfferGroup("284 Diamonds")).toBe(OFFER_GROUPS.DIAMONDS);
    expect(resolveOfferGroup("4649 + 883 Diamonds")).toBe(OFFER_GROUPS.DIAMONDS);
  });

  it("groups PUBG Mobile offers cleanly into First Top-Up Bonus, Passes, Value Packs, UC Top-Up, and WOW Coins", () => {
    expect(resolveOfferGroup("First Purchase Pack")).toBe(OFFER_GROUPS.FIRST_TOPUP);

    expect(resolveOfferGroup("Prime (1 Month)")).toBe(OFFER_GROUPS.PASSES);
    expect(resolveOfferGroup("Prime Plus (6 Months)")).toBe(OFFER_GROUPS.PASSES);
    expect(resolveOfferGroup("Elite Pass LV1-50")).toBe(OFFER_GROUPS.PASSES);
    expect(resolveOfferGroup("Elite Pass Plus LV1-100")).toBe(OFFER_GROUPS.PASSES);

    expect(resolveOfferGroup("Weekly Deal Pack 1")).toBe(OFFER_GROUPS.VALUE_PACKS);
    expect(resolveOfferGroup("Weekly Mythic Emblem Value Pack")).toBe(OFFER_GROUPS.VALUE_PACKS);
    expect(resolveOfferGroup("Upgradable Firearm Materials Pack")).toBe(OFFER_GROUPS.VALUE_PACKS);
    expect(resolveOfferGroup("Mythic Emblem Pack")).toBe(OFFER_GROUPS.VALUE_PACKS);

    expect(resolveOfferGroup("60 UC")).toBe(OFFER_GROUPS.UC);
    expect(resolveOfferGroup("325 UC")).toBe(OFFER_GROUPS.UC);
    expect(resolveOfferGroup("60 WOW Coins")).toBe(OFFER_GROUPS.WOW_COINS);
    expect(resolveOfferGroup("8100 WOW Coins")).toBe(OFFER_GROUPS.WOW_COINS);
  });

  it("groups Free Fire and Genshin Impact multi-category offers", () => {
    expect(resolveOfferGroup("Weekly Lite")).toBe(OFFER_GROUPS.PASSES);
    expect(resolveOfferGroup("Weekly Membership")).toBe(OFFER_GROUPS.PASSES);
    expect(resolveOfferGroup("Monthly Membership")).toBe(OFFER_GROUPS.PASSES);
    expect(resolveOfferGroup("Level Up Package - Level 6")).toBe(OFFER_GROUPS.LEVEL_UP);
    expect(resolveOfferGroup("Level Up Package - Level 30")).toBe(OFFER_GROUPS.LEVEL_UP);
    expect(resolveOfferGroup("100 Diamonds")).toBe(OFFER_GROUPS.DIAMONDS);

    expect(resolveOfferGroup("Blessing of the Welkin Moon")).toBe(OFFER_GROUPS.PASSES);
    expect(resolveOfferGroup("60 Genesis Crystals")).toBe(OFFER_GROUPS.GENESIS_CRYSTALS);
    expect(resolveOfferGroup("6480 + 1600 Genesis Crystals")).toBe(OFFER_GROUPS.GENESIS_CRYSTALS);
  });

  it("keeps single-category titles unified and falls back to Packages", () => {
    expect(resolveOfferGroup("16 Tokens")).toBe(OFFER_GROUPS.TOKENS);
    expect(resolveOfferGroup("8360 Tokens")).toBe(OFFER_GROUPS.TOKENS);
    expect(resolveOfferGroup("5 Diamonds")).toBe(OFFER_GROUPS.DIAMONDS);
    expect(resolveOfferGroup("3 Months Premium")).toBe(OFFER_GROUPS.PACKAGES);
  });

  it("prefers trimmed admin customGroupName over automatic detection", () => {
    expect(resolveOfferGroup("78 + 8 Diamonds", "  VIP Promo  ")).toBe("VIP Promo");
    expect(resolveOfferGroup("78 + 8 Diamonds", "   ")).toBe(OFFER_GROUPS.DIAMONDS);
    expect(resolveOfferGroup("Weekly Pass", null)).toBe(OFFER_GROUPS.PASSES);
  });

  it("orders First Top-Up Bonus and Passes before standard currencies", () => {
    expect(getOfferGroupSortRank(OFFER_GROUPS.FIRST_TOPUP)).toBeLessThan(
      getOfferGroupSortRank(OFFER_GROUPS.PASSES),
    );
    expect(getOfferGroupSortRank(OFFER_GROUPS.PASSES)).toBeLessThan(
      getOfferGroupSortRank("Custom VIP"),
    );
    expect(getOfferGroupSortRank("Custom VIP")).toBeLessThan(
      getOfferGroupSortRank(OFFER_GROUPS.VALUE_PACKS),
    );
    expect(getOfferGroupSortRank(OFFER_GROUPS.VALUE_PACKS)).toBeLessThan(
      getOfferGroupSortRank(OFFER_GROUPS.DIAMONDS),
    );
    expect(getOfferGroupSortRank(OFFER_GROUPS.UC)).toBeLessThan(
      getOfferGroupSortRank(OFFER_GROUPS.WOW_COINS),
    );
  });
});
