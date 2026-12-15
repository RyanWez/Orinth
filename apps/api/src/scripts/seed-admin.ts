import "dotenv/config";
import { z } from "zod";
import { createAuth } from "@orinth/auth/server";
import { parseEnv } from "@orinth/config";
import { DrizzleCatalogRepository } from "@orinth/core";
import { createDb, eq, schema } from "@orinth/db";

function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

const seedAdminEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  SEED_ADMIN_EMAIL: z.preprocess(emptyToUndefined, z.email().default("admin@orinth.local")),
  SEED_ADMIN_PASSWORD: z.preprocess(emptyToUndefined, z.string().min(8).default("OrinthAdmin123!")),
  SEED_ADMIN_NAME: z.preprocess(emptyToUndefined, z.string().min(1).default("Orinth Admin")),
  SEED_USD_MMK_RATE: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .regex(/^\d+(?:\.\d{1,4})?$/)
      .default("4500"),
  ),
});

function parseDecimalToScaled4(raw: string): number {
  const [whole = "0", frac = ""] = raw.split(".");
  const paddedFrac = `${frac}0000`.slice(0, 4);
  return Number(whole) * 10_000 + Number(paddedFrac);
}

async function main() {
  const env = parseEnv(seedAdminEnvSchema, process.env);
  const { db, pool } = createDb(env.DATABASE_URL);

  try {
    const auth = createAuth({
      db,
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.BETTER_AUTH_URL,
    });

    const normalizedEmail = env.SEED_ADMIN_EMAIL.toLowerCase();
    const [existingUser] = await db
      .select()
      .from(schema.user)
      .where(eq(schema.user.email, normalizedEmail))
      .limit(1);

    if (!existingUser) {
      await auth.api.signUpEmail({
        body: {
          email: normalizedEmail,
          password: env.SEED_ADMIN_PASSWORD,
          name: env.SEED_ADMIN_NAME,
        },
      });
      console.log(`Created admin user account for ${normalizedEmail}`);
    } else {
      console.log(`Admin user ${normalizedEmail} already exists, ensuring ADMIN role`);
    }

    const [adminUser] = await db
      .update(schema.user)
      .set({
        role: "ADMIN",
        emailVerified: true,
        updatedAt: new Date(),
      })
      .where(eq(schema.user.email, normalizedEmail))
      .returning();

    if (!adminUser) {
      throw new Error(`Failed to locate seeded user ${normalizedEmail}`);
    }

    const repo = new DrizzleCatalogRepository(db);
    const rateScaled4 = parseDecimalToScaled4(env.SEED_USD_MMK_RATE);
    const rate = await repo.upsertExchangeRate({
      baseCurrency: "USD",
      quoteCurrency: "MMK",
      rateScaled4,
      roundingStepMinor: 50,
      updatedBy: adminUser.id,
    });

    console.log(
      `Seeded ADMIN user (${adminUser.id}) and USD -> MMK rate (rateScaled4=${rate.rateScaled4}, roundingStep=${rate.roundingStepMinor})`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Failed to seed admin bootstrap data:", error);
  process.exit(1);
});
