export const OFFER_GROUPS = {
  FIRST_TOPUP: "First Top-Up Bonus",
  PASSES: "Passes & Memberships",
  LEVEL_UP: "Level Up Packages",
  VALUE_PACKS: "Value & Special Packs",
  DIAMONDS: "Diamonds",
  UC: "UC Top-Up",
  GENESIS_CRYSTALS: "Genesis Crystals",
  TOKENS: "Tokens",
  VALORANT_POINTS: "Valorant Points",
  GOLD: "Gold",
  WOW_COINS: "WOW Coins",
  COINS: "Coins",
  PACKAGES: "Packages",
} as const;

const OFFER_GROUP_PATTERNS: ReadonlyArray<{ pattern: RegExp; group: string }> = [
  // Must run before currency/pack rules so "50 + 5 Diamonds (First Top-Up Bonus)" and "First Purchase Pack" stay grouped here.
  {
    pattern: /first\s*(top[-\s]?up|purchase|recharge)|double\s*(diamond|bonus)/i,
    group: OFFER_GROUPS.FIRST_TOPUP,
  },
  {
    pattern: /level\s*up\s*(package|pass)/i,
    group: OFFER_GROUPS.LEVEL_UP,
  },
  // Passes & subscriptions run before value packs while intentionally excluding "Weekly Deal Pack" / "Weekly Mythic Emblem Value Pack".
  {
    pattern:
      /\b(weekly\s*(pass|diamond\s*pass|membership|lite|elite(\s*pack)?|card(\s*plus)?)|monthly\s*(pass|membership|elite(\s*pack)?|card)|twilight\s*pass|elite\s*pass(\s*plus)?|battle\s*pass|royale\s*pass|starlight(\s*member(ship)?|\s*pass)?|prime(\s*plus)?|welkin\s*moon|supply\s*pass|express\s*supply|membership|subscription)\b/i,
    group: OFFER_GROUPS.PASSES,
  },
  {
    pattern:
      /\b(deal\s*pack|value\s*pack|emblem\s*pack|materials?\s*pack|starter\s*pack|bundle|crate|chest|gift\s*box)\b/i,
    group: OFFER_GROUPS.VALUE_PACKS,
  },
  { pattern: /\bwow\s*coins?\b/i, group: OFFER_GROUPS.WOW_COINS },
  { pattern: /\bgenesis\s*crystals?\b/i, group: OFFER_GROUPS.GENESIS_CRYSTALS },
  { pattern: /\bvalorant\s*points?\b/i, group: OFFER_GROUPS.VALORANT_POINTS },
  { pattern: /\bdiamonds?\b/i, group: OFFER_GROUPS.DIAMONDS },
  { pattern: /\buc\b/i, group: OFFER_GROUPS.UC },
  { pattern: /\btokens?\b/i, group: OFFER_GROUPS.TOKENS },
  { pattern: /\bgold\b/i, group: OFFER_GROUPS.GOLD },
  { pattern: /\bcoins?\b/i, group: OFFER_GROUPS.COINS },
];

const GROUP_SORT_RANKS: Record<string, number> = {
  [OFFER_GROUPS.FIRST_TOPUP]: 10,
  [OFFER_GROUPS.PASSES]: 20,
  [OFFER_GROUPS.LEVEL_UP]: 25,
  [OFFER_GROUPS.VALUE_PACKS]: 30,
  [OFFER_GROUPS.DIAMONDS]: 40,
  [OFFER_GROUPS.UC]: 40,
  [OFFER_GROUPS.GENESIS_CRYSTALS]: 40,
  [OFFER_GROUPS.TOKENS]: 40,
  [OFFER_GROUPS.VALORANT_POINTS]: 40,
  [OFFER_GROUPS.GOLD]: 40,
  [OFFER_GROUPS.COINS]: 40,
  [OFFER_GROUPS.PACKAGES]: 40,
  [OFFER_GROUPS.WOW_COINS]: 50,
};

/**
 * Resolves the customer-facing package group for an offer, preferring an explicit admin override.
 */
export function resolveOfferGroup(offerName: string, customGroupName?: string | null): string {
  const custom = customGroupName?.trim();
  if (custom) {
    return custom;
  }

  for (const rule of OFFER_GROUP_PATTERNS) {
    if (rule.pattern.test(offerName)) {
      return rule.group;
    }
  }

  return OFFER_GROUPS.PACKAGES;
}

/**
 * Returns a deterministic display rank so bonus tiers and passes appear before standard currency tiers.
 */
export function getOfferGroupSortRank(group: string): number {
  return GROUP_SORT_RANKS[group] ?? 28;
}
