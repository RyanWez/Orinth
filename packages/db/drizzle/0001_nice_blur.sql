CREATE TABLE "order_fulfillments" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"supplier_code" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"supplier_order_id" text,
	"status" text DEFAULT 'QUEUED' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"fail_code" text,
	"failure_reason" text,
	"delivered_payload" jsonb,
	"raw_payload" jsonb,
	"submitted_at" timestamp with time zone,
	"last_polled_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_fulfillments_order_id_unique" UNIQUE("order_id"),
	CONSTRAINT "order_fulfillments_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" text PRIMARY KEY NOT NULL,
	"order_number" text NOT NULL,
	"tracking_token" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"user_id" text,
	"product_id" text NOT NULL,
	"offer_id" text NOT NULL,
	"supplier_code" text NOT NULL,
	"product_name" text NOT NULL,
	"product_slug" text NOT NULL,
	"product_type" text NOT NULL,
	"external_category_id" text NOT NULL,
	"offer_name" text NOT NULL,
	"external_offer_id" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"currency" text NOT NULL,
	"unit_price_minor" bigint NOT NULL,
	"total_price_minor" bigint NOT NULL,
	"supplier_unit_cost_usd4" bigint NOT NULL,
	"target_account" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"customer_note" text,
	"contact_phone" text,
	"payment_method" text NOT NULL,
	"channel" text DEFAULT 'WEB' NOT NULL,
	"status" text DEFAULT 'PENDING_PAYMENT' NOT NULL,
	"paid_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_order_number_unique" UNIQUE("order_number"),
	CONSTRAINT "orders_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "payment_submissions" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"payment_method" text NOT NULL,
	"status" text DEFAULT 'PENDING_REVIEW' NOT NULL,
	"currency" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"transaction_ref" text NOT NULL,
	"sender_name" text NOT NULL,
	"sender_phone" text,
	"slip_image_url" text NOT NULL,
	"note" text,
	"reviewed_by" text,
	"review_note" text,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_submissions_order_id_unique" UNIQUE("order_id")
);
--> statement-breakpoint
CREATE TABLE "wallet_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"currency" text DEFAULT 'MMK' NOT NULL,
	"balance_minor" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wallet_ledger" (
	"id" text PRIMARY KEY NOT NULL,
	"wallet_account_id" text NOT NULL,
	"order_id" text,
	"type" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"balance_after_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"reference_id" text NOT NULL,
	"note" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallet_ledger_reference_id_unique" UNIQUE("reference_id")
);
--> statement-breakpoint
ALTER TABLE "order_fulfillments" ADD CONSTRAINT "order_fulfillments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_fulfillments" ADD CONSTRAINT "order_fulfillments_supplier_code_supplier_code_fk" FOREIGN KEY ("supplier_code") REFERENCES "public"."supplier"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_product_id_catalog_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."catalog_product"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_offer_id_catalog_offer_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."catalog_offer"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_supplier_code_supplier_code_fk" FOREIGN KEY ("supplier_code") REFERENCES "public"."supplier"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_submissions" ADD CONSTRAINT "payment_submissions_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_submissions" ADD CONSTRAINT "payment_submissions_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_accounts" ADD CONSTRAINT "wallet_accounts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_ledger" ADD CONSTRAINT "wallet_ledger_wallet_account_id_wallet_accounts_id_fk" FOREIGN KEY ("wallet_account_id") REFERENCES "public"."wallet_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_ledger" ADD CONSTRAINT "wallet_ledger_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_ledger" ADD CONSTRAINT "wallet_ledger_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "order_fulfillments_order_uidx" ON "order_fulfillments" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "order_fulfillments_status_updated_idx" ON "order_fulfillments" USING btree ("status","updated_at");--> statement-breakpoint
CREATE INDEX "order_fulfillments_supplier_order_idx" ON "order_fulfillments" USING btree ("supplier_code","supplier_order_id");--> statement-breakpoint
CREATE INDEX "orders_user_created_idx" ON "orders" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "orders_status_created_idx" ON "orders" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "orders_created_idx" ON "orders" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "payment_submissions_status_created_idx" ON "payment_submissions" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "payment_submissions_tx_ref_idx" ON "payment_submissions" USING btree ("transaction_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_accounts_user_currency_uidx" ON "wallet_accounts" USING btree ("user_id","currency");--> statement-breakpoint
CREATE INDEX "wallet_ledger_account_created_idx" ON "wallet_ledger" USING btree ("wallet_account_id","created_at");--> statement-breakpoint
CREATE INDEX "wallet_ledger_order_idx" ON "wallet_ledger" USING btree ("order_id");