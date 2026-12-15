import type {
  CurrencyCode,
  ListPublicProductsQuery,
  Money,
  PaginatedResponse,
  PublicProductDetailDto,
  PublicProductSummaryDto,
} from "@orinth/types";

interface PreviewOfferFixture {
  id: string;
  name: string;
  group: string;
  prices: Record<CurrencyCode, number>;
  stock: number | null;
  minQuantity: number;
  maxQuantity: number;
}

interface PreviewProductFixture extends Omit<
  PublicProductDetailDto,
  "offers" | "startingPrice" | "offerCount"
> {
  offers: PreviewOfferFixture[];
}

export interface BrandArtworkTheme {
  monogram: string;
  bgHex: string;
  accentHex: string;
  label: string;
}

const BRAND_ARTWORK_MAP: Record<string, BrandArtworkTheme> = {
  "mobile-legends": {
    monogram: "MLBB",
    bgHex: "#1D356B",
    accentHex: "#60A5FA",
    label: "MOBA Arena",
  },
  "pubg-mobile": {
    monogram: "PUBG",
    bgHex: "#2A303E",
    accentHex: "#F59E0B",
    label: "Battle Royale",
  },
  "honor-of-kings": {
    monogram: "HOK",
    bgHex: "#3E1F2A",
    accentHex: "#FB923C",
    label: "5v5 Legends",
  },
  "genshin-impact": {
    monogram: "GI",
    bgHex: "#1E3A4C",
    accentHex: "#38BDF8",
    label: "Open World RPG",
  },
  "blood-strike": {
    monogram: "BS",
    bgHex: "#2F2329",
    accentHex: "#F87171",
    label: "Tactical FPS",
  },
  "magic-chess": {
    monogram: "MCGG",
    bgHex: "#2B2552",
    accentHex: "#A78BFA",
    label: "Auto Battler",
  },
  "free-fire": {
    monogram: "FF",
    bgHex: "#2C2822",
    accentHex: "#FBBF24",
    label: "Survival Shooter",
  },
  telegram: {
    monogram: "TG",
    bgHex: "#193954",
    accentHex: "#34D399",
    label: "Membership",
  },
};

export function getBrandArtworkTheme(brand: string, slug: string): BrandArtworkTheme {
  const keySource = `${slug} ${brand}`.toLowerCase();
  for (const [key, theme] of Object.entries(BRAND_ARTWORK_MAP)) {
    if (keySource.includes(key)) {
      return theme;
    }
  }

  const letters = brand
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return {
    monogram: letters || "TOPUP",
    bgHex: "#23304C",
    accentHex: "#60A5FA",
    label: "Digital Top-Up",
  };
}

const PREVIEW_FIXTURES: readonly PreviewProductFixture[] = [
  {
    id: "prev_mlbb_global",
    slug: "mobile-legends-global",
    productType: "GAME_TOPUP",
    brand: "Mobile Legends",
    name: "Mobile Legends: Bang Bang",
    region: "GLOBAL",
    deliveryMode: "INSTANT",
    imageUrl: null,
    isFeatured: true,
    note: "Enter your User ID and Zone ID (4-5 digits in parentheses). Diamonds arrive straight to your account within seconds.",
    inputFields: [
      {
        key: "player_id",
        label: "Player ID",
        type: "text",
        required: true,
        placeholder: "e.g. 123456789",
      },
      {
        key: "zone_id",
        label: "Zone ID",
        type: "text",
        required: true,
        placeholder: "e.g. 2561",
      },
    ],
    offers: [
      {
        id: "off_mlbb_first_50",
        name: "50 + 5 Diamonds (First Top-Up Bonus)",
        group: "First Top-Up Bonus",
        prices: { MMK: 5450, USD: 121, THB: 4150, SGD: 162 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_mlbb_first_150",
        name: "150 + 15 Diamonds (First Top-Up Bonus)",
        group: "First Top-Up Bonus",
        prices: { MMK: 15900, USD: 353, THB: 12150, SGD: 475 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_mlbb_weekly",
        name: "Weekly Diamond Pass",
        group: "Passes & Memberships",
        prices: { MMK: 7950, USD: 175, THB: 5900, SGD: 235 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_mlbb_twilight",
        name: "Twilight Pass",
        group: "Passes & Memberships",
        prices: { MMK: 39500, USD: 875, THB: 29900, SGD: 1190 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_mlbb_86",
        name: "86 Diamonds",
        group: "Diamonds",
        prices: { MMK: 6400, USD: 142, THB: 4900, SGD: 195 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_mlbb_172",
        name: "172 Diamonds",
        group: "Diamonds",
        prices: { MMK: 12750, USD: 284, THB: 9700, SGD: 385 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_mlbb_257",
        name: "257 Diamonds",
        group: "Diamonds",
        prices: { MMK: 18700, USD: 415, THB: 14200, SGD: 560 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_mlbb_706",
        name: "706 Diamonds",
        group: "Diamonds",
        prices: { MMK: 49500, USD: 1100, THB: 37900, SGD: 1490 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ],
  },
  {
    id: "prev_pubg_global",
    slug: "pubg-mobile-global",
    productType: "GAME_TOPUP",
    brand: "PUBG Mobile",
    name: "PUBG Mobile UC",
    region: "GLOBAL",
    deliveryMode: "INSTANT",
    imageUrl: null,
    isFeatured: true,
    note: "Direct Character ID reload. Supports Global accounts (excludes KR/JP/TW/VN servers).",
    inputFields: [
      {
        key: "player_id",
        label: "Player ID",
        type: "text",
        required: true,
        placeholder: "e.g. 5123456789",
      },
    ],
    offers: [
      {
        id: "off_pubg_60",
        name: "60 UC",
        group: "UC Top-Up",
        prices: { MMK: 4250, USD: 95, THB: 3200, SGD: 129 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_pubg_325",
        name: "325 UC (300 + 25 Bonus)",
        group: "UC Top-Up",
        prices: { MMK: 21050, USD: 468, THB: 16200, SGD: 635 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_pubg_660",
        name: "660 UC (600 + 60 Bonus)",
        group: "UC Top-Up",
        prices: { MMK: 42100, USD: 935, THB: 32200, SGD: 1265 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_pubg_1800",
        name: "1800 UC (1500 + 300 Bonus)",
        group: "UC Top-Up",
        prices: { MMK: 104500, USD: 2320, THB: 79900, SGD: 3140 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ],
  },
  {
    id: "prev_hok_global",
    slug: "honor-of-kings-global",
    productType: "GAME_TOPUP",
    brand: "Honor of Kings",
    name: "Honor of Kings",
    region: "GLOBAL",
    deliveryMode: "INSTANT",
    imageUrl: null,
    isFeatured: true,
    note: "Enter your Honor of Kings UID from your in-game profile settings. Tokens deliver instantly.",
    inputFields: [
      {
        key: "player_id",
        label: "Player UID",
        type: "text",
        required: true,
        placeholder: "e.g. 9876543210",
      },
    ],
    offers: [
      {
        id: "off_hok_80",
        name: "80 Tokens",
        group: "Tokens",
        prices: { MMK: 4500, USD: 100, THB: 3450, SGD: 135 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_hok_240",
        name: "240 Tokens",
        group: "Tokens",
        prices: { MMK: 13500, USD: 300, THB: 10300, SGD: 405 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_hok_800",
        name: "800 Tokens",
        group: "Tokens",
        prices: { MMK: 43500, USD: 966, THB: 33400, SGD: 1310 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_hok_weekly_plus",
        name: "Weekly Card Plus",
        group: "Passes & Memberships",
        prices: { MMK: 11200, USD: 249, THB: 8600, SGD: 340 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ],
  },
  {
    id: "prev_genshin_global",
    slug: "genshin-impact-global",
    productType: "GAME_TOPUP",
    brand: "Genshin Impact",
    name: "Genshin Impact",
    region: "GLOBAL",
    deliveryMode: "INSTANT",
    imageUrl: null,
    isFeatured: false,
    note: "Select the matching Server for your UID before checkout. Double-bonus applies to eligible first-time tiers.",
    inputFields: [
      {
        key: "player_id",
        label: "UID",
        type: "text",
        required: true,
        placeholder: "e.g. 800123456",
      },
      {
        key: "server",
        label: "Server",
        type: "select",
        required: true,
        options: [
          { value: "os_asia", label: "Asia" },
          { value: "os_usa", label: "America" },
          { value: "os_euro", label: "Europe" },
          { value: "os_cht", label: "TW / HK / MO" },
        ],
      },
    ],
    offers: [
      {
        id: "off_gi_welkin",
        name: "Blessing of the Welkin Moon",
        group: "Passes & Memberships",
        prices: { MMK: 20500, USD: 455, THB: 15800, SGD: 620 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_gi_300",
        name: "300 + 30 Genesis Crystals",
        group: "Genesis Crystals",
        prices: { MMK: 20500, USD: 455, THB: 15800, SGD: 620 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_gi_980",
        name: "980 + 110 Genesis Crystals",
        group: "Genesis Crystals",
        prices: { MMK: 61900, USD: 1375, THB: 47500, SGD: 1860 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_gi_1980",
        name: "1980 + 260 Genesis Crystals",
        group: "Genesis Crystals",
        prices: { MMK: 124500, USD: 2765, THB: 95500, SGD: 3740 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ],
  },
  {
    id: "prev_bloodstrike_global",
    slug: "blood-strike-global",
    productType: "GAME_TOPUP",
    brand: "Blood Strike",
    name: "Blood Strike Gold",
    region: "GLOBAL",
    deliveryMode: "INSTANT",
    imageUrl: null,
    isFeatured: false,
    note: "Direct Blood Strike User ID top-up.",
    inputFields: [
      {
        key: "player_id",
        label: "Player ID",
        type: "text",
        required: true,
        placeholder: "Enter Blood Strike ID",
      },
    ],
    offers: [
      {
        id: "off_bs_100",
        name: "100 + 5 Gold",
        group: "Gold",
        prices: { MMK: 4200, USD: 93, THB: 3200, SGD: 125 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_bs_300",
        name: "300 + 20 Gold",
        group: "Gold",
        prices: { MMK: 12400, USD: 275, THB: 9500, SGD: 375 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_bs_1000",
        name: "1000 + 100 Gold",
        group: "Gold",
        prices: { MMK: 41200, USD: 915, THB: 31500, SGD: 1240 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ],
  },
  {
    id: "prev_magic_chess",
    slug: "magic-chess-gogo",
    productType: "GAME_TOPUP",
    brand: "Magic Chess: Go Go",
    name: "Magic Chess: Go Go",
    region: "GLOBAL",
    deliveryMode: "INSTANT",
    imageUrl: null,
    isFeatured: false,
    note: "Enter your User ID and Server ID for instant Diamond delivery.",
    inputFields: [
      {
        key: "player_id",
        label: "User ID",
        type: "text",
        required: true,
        placeholder: "e.g. 10948271",
      },
      {
        key: "zone_id",
        label: "Server ID",
        type: "text",
        required: true,
        placeholder: "e.g. 5012",
      },
    ],
    offers: [
      {
        id: "off_mc_86",
        name: "86 Diamonds",
        group: "Diamonds",
        prices: { MMK: 6450, USD: 143, THB: 4950, SGD: 195 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_mc_172",
        name: "172 Diamonds",
        group: "Diamonds",
        prices: { MMK: 12800, USD: 284, THB: 9800, SGD: 385 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_mc_weekly",
        name: "Weekly Card",
        group: "Passes & Memberships",
        prices: { MMK: 8000, USD: 178, THB: 6100, SGD: 240 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ],
  },
  {
    id: "prev_free_fire",
    slug: "free-fire-global",
    productType: "GAME_TOPUP",
    brand: "Free Fire",
    name: "Free Fire Diamonds",
    region: "SG / MY / GLOBAL",
    deliveryMode: "INSTANT",
    imageUrl: null,
    isFeatured: false,
    note: "Enter your Free Fire Player ID (numeric UID). Instant delivery.",
    inputFields: [
      {
        key: "player_id",
        label: "Player UID",
        type: "text",
        required: true,
        placeholder: "e.g. 204819201",
      },
    ],
    offers: [
      {
        id: "off_ff_100",
        name: "100 Diamonds",
        group: "Diamonds",
        prices: { MMK: 4400, USD: 98, THB: 3400, SGD: 134 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_ff_310",
        name: "310 Diamonds",
        group: "Diamonds",
        prices: { MMK: 13200, USD: 293, THB: 10100, SGD: 395 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_ff_520",
        name: "520 Diamonds",
        group: "Diamonds",
        prices: { MMK: 21800, USD: 484, THB: 16700, SGD: 655 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ],
  },
  {
    id: "prev_telegram_premium",
    slug: "telegram-premium",
    productType: "SUBSCRIPTION",
    brand: "Telegram",
    name: "Telegram Premium",
    region: "GLOBAL",
    deliveryMode: "INSTANT",
    imageUrl: null,
    isFeatured: false,
    note: "Enter your Telegram @username without logging in. Gift subscription activates automatically.",
    inputFields: [
      {
        key: "telegram_username",
        label: "Telegram Username",
        type: "text",
        required: true,
        placeholder: "e.g. @yourhandle",
      },
    ],
    offers: [
      {
        id: "off_tg_3m",
        name: "3 Months Premium",
        group: "Packages",
        prices: { MMK: 56500, USD: 1255, THB: 43200, SGD: 1690 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_tg_6m",
        name: "6 Months Premium",
        group: "Packages",
        prices: { MMK: 75500, USD: 1675, THB: 57800, SGD: 2260 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
      {
        id: "off_tg_12m",
        name: "12 Months Premium",
        group: "Packages",
        prices: { MMK: 132000, USD: 2930, THB: 101000, SGD: 3950 },
        stock: null,
        minQuantity: 1,
        maxQuantity: 1,
      },
    ],
  },
];

function toMoney(amountMinor: number, currency: CurrencyCode): Money {
  return { amountMinor, currency };
}

function mapFixtureToDetail(
  fixture: PreviewProductFixture,
  currency: CurrencyCode,
): PublicProductDetailDto {
  const offers = fixture.offers
    .map((offer) => ({
      id: offer.id,
      name: offer.name,
      group: offer.group,
      price: toMoney(offer.prices[currency], currency),
      stock: offer.stock,
      minQuantity: offer.minQuantity,
      maxQuantity: offer.maxQuantity,
    }))
    .sort((a, b) => a.price.amountMinor - b.price.amountMinor);

  const startingPrice = offers[0]?.price ?? null;

  return {
    id: fixture.id,
    slug: fixture.slug,
    productType: fixture.productType,
    brand: fixture.brand,
    name: fixture.name,
    region: fixture.region,
    deliveryMode: fixture.deliveryMode,
    imageUrl: fixture.imageUrl,
    isFeatured: fixture.isFeatured,
    startingPrice,
    offerCount: offers.length,
    note: fixture.note,
    inputFields: fixture.inputFields,
    offers,
  };
}

export function getPreviewProducts(
  query: ListPublicProductsQuery,
): PaginatedResponse<PublicProductSummaryDto> {
  const currency = query.currency ?? "MMK";
  const qLower = query.q?.toLowerCase();

  const filtered = PREVIEW_FIXTURES.filter((item) => {
    if (query.productType && item.productType !== query.productType) return false;
    if (query.brand && item.brand !== query.brand) return false;
    if (query.region && item.region !== query.region) return false;
    if (query.featured !== undefined && item.isFeatured !== query.featured) return false;
    if (qLower) {
      const haystack = `${item.name} ${item.brand} ${item.region}`.toLowerCase();
      if (!haystack.includes(qLower)) return false;
    }
    return true;
  });

  const start = (query.page - 1) * query.pageSize;
  const paged = filtered.slice(start, start + query.pageSize).map((item) => {
    const detail = mapFixtureToDetail(item, currency);
    return {
      id: detail.id,
      slug: detail.slug,
      productType: detail.productType,
      brand: detail.brand,
      name: detail.name,
      region: detail.region,
      deliveryMode: detail.deliveryMode,
      imageUrl: detail.imageUrl,
      isFeatured: detail.isFeatured,
      startingPrice: detail.startingPrice,
      offerCount: detail.offerCount,
    } satisfies PublicProductSummaryDto;
  });

  return {
    items: paged,
    page: query.page,
    pageSize: query.pageSize,
    total: filtered.length,
    totalPages: Math.max(1, Math.ceil(filtered.length / query.pageSize)),
  };
}

export function getPreviewProductBySlug(
  slug: string,
  currency: CurrencyCode = "MMK",
): PublicProductDetailDto | null {
  const found = PREVIEW_FIXTURES.find((item) => item.slug === slug);
  return found ? mapFixtureToDetail(found, currency) : null;
}
