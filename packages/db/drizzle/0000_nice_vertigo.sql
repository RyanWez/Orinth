CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" text DEFAULT 'CUSTOMER' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "supplier" (
	"code" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"default_margin_bps" integer DEFAULT 500 NOT NULL,
	"health_status" text DEFAULT 'UNKNOWN' NOT NULL,
	"last_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "supplier_sync_run" (
	"id" text PRIMARY KEY NOT NULL,
	"supplier_code" text NOT NULL,
	"scope" text NOT NULL,
	"target_category_id" text,
	"triggered_by" text NOT NULL,
	"status" text NOT NULL,
	"products_upserted" integer DEFAULT 0 NOT NULL,
	"offers_upserted" integer DEFAULT 0 NOT NULL,
	"offers_deactivated" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "exchange_rate" (
	"id" text PRIMARY KEY NOT NULL,
	"base_currency" text DEFAULT 'USD' NOT NULL,
	"quote_currency" text NOT NULL,
	"rate_scaled_4" bigint NOT NULL,
	"rounding_step_minor" integer DEFAULT 1 NOT NULL,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_offer" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"supplier_code" text NOT NULL,
	"external_offer_id" text NOT NULL,
	"name" text NOT NULL,
	"custom_name" text,
	"supplier_cost_usd4" bigint NOT NULL,
	"margin_bps_override" integer,
	"fixed_selling_price_minor" bigint,
	"fixed_selling_currency" text,
	"stock" integer,
	"min_quantity" integer DEFAULT 1 NOT NULL,
	"max_quantity" integer DEFAULT 1 NOT NULL,
	"is_published" boolean DEFAULT true NOT NULL,
	"supplier_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_product" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"product_type" text NOT NULL,
	"brand" text NOT NULL,
	"name" text NOT NULL,
	"custom_name" text,
	"region" text DEFAULT 'GLOBAL' NOT NULL,
	"delivery_mode" text DEFAULT 'INSTANT' NOT NULL,
	"note" text,
	"image_url" text,
	"custom_image_url" text,
	"input_fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"primary_supplier_code" text NOT NULL,
	"external_category_id" text NOT NULL,
	"default_margin_bps" integer,
	"is_featured" boolean DEFAULT false NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"supplier_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_product_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_sync_run" ADD CONSTRAINT "supplier_sync_run_supplier_code_supplier_code_fk" FOREIGN KEY ("supplier_code") REFERENCES "public"."supplier"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_offer" ADD CONSTRAINT "catalog_offer_product_id_catalog_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."catalog_product"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_product" ADD CONSTRAINT "catalog_product_primary_supplier_code_supplier_code_fk" FOREIGN KEY ("primary_supplier_code") REFERENCES "public"."supplier"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "supplier_sync_run_supplier_started_idx" ON "supplier_sync_run" USING btree ("supplier_code","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "exchange_rate_pair_uidx" ON "exchange_rate" USING btree ("base_currency","quote_currency");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_offer_product_supplier_offer_uidx" ON "catalog_offer" USING btree ("product_id","supplier_code","external_offer_id");--> statement-breakpoint
CREATE INDEX "catalog_offer_product_active_idx" ON "catalog_offer" USING btree ("product_id","is_published","supplier_active","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_product_supplier_category_uidx" ON "catalog_product" USING btree ("primary_supplier_code","external_category_id");--> statement-breakpoint
CREATE INDEX "catalog_product_public_list_idx" ON "catalog_product" USING btree ("is_published","supplier_active","sort_order");--> statement-breakpoint
CREATE INDEX "catalog_product_brand_idx" ON "catalog_product" USING btree ("brand");