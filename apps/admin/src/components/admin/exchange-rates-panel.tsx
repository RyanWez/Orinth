"use client";

import { useMemo, useState } from "react";
import { Calculator, CheckCircle2, Save, ShieldAlert } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  cn,
} from "@orinth/ui";
import {
  DEFAULT_CURRENCY_ROUNDING_STEPS,
  type CurrencyCode,
  type ExchangeRateDto,
} from "@orinth/types";
import {
  computePricingBreakdownFromUsd4,
  formatMoney,
  formatRateScaled4,
  formatUsd4,
  parseDecimalToScaled4,
  parseMarginPercentToBps,
} from "@/lib/pricing-preview";
import { useAdminWorkspace } from "@/providers/admin-workspace-provider";

const QUOTE_CURRENCIES: ReadonlyArray<{
  currency: Exclude<CurrencyCode, "USD">;
  label: string;
  placeholderRate: string;
  defaultRateScaled4: number;
}> = [
  {
    currency: "MMK",
    label: "Myanmar Kyat",
    placeholderRate: "4500",
    defaultRateScaled4: 45_000_000,
  },
  {
    currency: "THB",
    label: "Thai Baht",
    placeholderRate: "34.5",
    defaultRateScaled4: 345_000,
  },
  {
    currency: "SGD",
    label: "Singapore Dollar",
    placeholderRate: "1.34",
    defaultRateScaled4: 13_400,
  },
];

function RateEditorCard({
  currency,
  label,
  placeholderRate,
  existing,
  onSave,
}: {
  currency: Exclude<CurrencyCode, "USD">;
  label: string;
  placeholderRate: string;
  existing?: ExchangeRateDto;
  onSave: (payload: {
    baseCurrency: "USD";
    quoteCurrency: CurrencyCode;
    rateScaled4: number;
    roundingStepMinor: number;
  }) => Promise<void>;
}) {
  const [rateInput, setRateInput] = useState(() =>
    existing ? formatRateScaled4(existing.rateScaled4).replace(/,/g, "") : "",
  );
  const [stepInput, setStepInput] = useState(() =>
    String(existing?.roundingStepMinor ?? DEFAULT_CURRENCY_ROUNDING_STEPS[currency]),
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(
    null,
  );

  const handleSave = async () => {
    setFeedback(null);
    const rateScaled4 = parseDecimalToScaled4(rateInput);
    if (rateScaled4 === null) {
      setFeedback({
        kind: "error",
        text: "Enter a valid positive rate (up to 4 decimal places).",
      });
      return;
    }

    const roundingStepMinor = Number(stepInput.trim());
    if (!Number.isSafeInteger(roundingStepMinor) || roundingStepMinor <= 0) {
      setFeedback({
        kind: "error",
        text: "Rounding step must be a positive whole minor-unit integer.",
      });
      return;
    }

    setSaving(true);
    try {
      await onSave({
        baseCurrency: "USD",
        quoteCurrency: currency,
        rateScaled4,
        roundingStepMinor,
      });
      setFeedback({ kind: "success", text: `Saved USD → ${currency} rate.` });
    } catch (error) {
      setFeedback({
        kind: "error",
        text: error instanceof Error ? error.message : "Failed to save rate.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <span className="font-mono">USD → {currency}</span>
            </CardTitle>
            <CardDescription>{label}</CardDescription>
          </div>
          <Badge
            variant={existing ? "secondary" : "outline"}
            className={cn(
              "font-mono text-[10px]",
              existing && "bg-instant-soft text-instant-foreground",
            )}
          >
            {existing ? "Configured" : "Unset"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor={`rate-input-${currency}`}
              className="text-foreground block text-xs font-semibold whitespace-nowrap"
            >
              1 USD ({currency})
            </label>
            <Input
              id={`rate-input-${currency}`}
              value={rateInput}
              placeholder={placeholderRate}
              onChange={(e) => setRateInput(e.target.value)}
              className="font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`step-input-${currency}`}
              className="text-foreground block text-xs font-semibold whitespace-nowrap"
            >
              Rounding Step
            </label>
            <Input
              id={`step-input-${currency}`}
              value={stepInput}
              onChange={(e) => setStepInput(e.target.value)}
              className="font-mono"
            />
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={cn(
              "flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold",
              feedback.kind === "success"
                ? "border-instant/30 bg-instant-soft text-instant-foreground"
                : "border-destructive/30 bg-destructive/10 text-destructive",
            )}
          >
            {feedback.kind === "success" ? (
              <CheckCircle2 className="size-3.5 shrink-0" />
            ) : (
              <ShieldAlert className="size-3.5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-muted-foreground font-mono text-[11px]">
            {existing ? `Current: ${formatRateScaled4(existing.rateScaled4)}` : "Using fallback"}
          </span>
          <Button
            id={`save-rate-${currency}`}
            type="button"
            size="sm"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            <Save className="size-3.5" />
            {saving ? "Saving..." : "Save Rate"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function ExchangeRatesPanel() {
  const { exchangeRates, saveExchangeRate } = useAdminWorkspace();

  const [simCurrency, setSimCurrency] = useState<CurrencyCode>("MMK");
  const [simUsdInput, setSimUsdInput] = useState("1.00");
  const [simMarginInput, setSimMarginInput] = useState("5");

  const rateByCurrency = useMemo(
    () => new Map(exchangeRates.map((rate) => [rate.quoteCurrency, rate])),
    [exchangeRates],
  );

  const simulatorResult = useMemo(() => {
    const costUsd4 = parseDecimalToScaled4(simUsdInput);
    const marginBps = parseMarginPercentToBps(simMarginInput);
    if (costUsd4 === null || marginBps === null) {
      return null;
    }

    let rateScaled4 = 10_000;
    let roundingStepMinor = DEFAULT_CURRENCY_ROUNDING_STEPS[simCurrency];

    if (simCurrency !== "USD") {
      const configured = rateByCurrency.get(simCurrency);
      const fallback = QUOTE_CURRENCIES.find((item) => item.currency === simCurrency);
      rateScaled4 = configured?.rateScaled4 ?? fallback?.defaultRateScaled4 ?? 10_000;
      roundingStepMinor =
        configured?.roundingStepMinor ?? DEFAULT_CURRENCY_ROUNDING_STEPS[simCurrency];
    }

    const breakdown = computePricingBreakdownFromUsd4({
      costUsd4,
      exchangeRateScaled4: rateScaled4,
      marginBps,
      targetCurrency: simCurrency,
      roundingStepMinor,
    });

    return {
      costUsd4,
      marginBps,
      rateScaled4,
      breakdown,
      isConfigured: simCurrency === "USD" || rateByCurrency.has(simCurrency),
    };
  }, [rateByCurrency, simCurrency, simMarginInput, simUsdInput]);

  return (
    <div className="space-y-6">
      {/* Editable Currency Rate Cards */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {QUOTE_CURRENCIES.map((item) => {
          const existing = rateByCurrency.get(item.currency);
          return (
            <RateEditorCard
              key={`${item.currency}-${existing?.updatedAt ?? "empty"}`}
              currency={item.currency}
              label={item.label}
              placeholderRate={item.placeholderRate}
              existing={existing}
              onSave={async (payload) => {
                await saveExchangeRate(payload);
              }}
            />
          );
        })}
      </section>

      {/* Live Price Calculator Preview */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Calculator className="text-primary size-4" />
            <CardTitle>Live Price Calculator Preview</CardTitle>
          </div>
          <CardDescription>
            Simulate BigInt integer minor-unit pricing and ceiling step rounding before publishing
            offers.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="sim-currency-select"
                className="text-foreground block text-xs font-semibold"
              >
                Target Currency
              </label>
              <select
                id="sim-currency-select"
                value={simCurrency}
                onChange={(e) => setSimCurrency(e.target.value as CurrencyCode)}
                className="border-input bg-background text-foreground h-9 w-full rounded-md border px-3 text-sm font-medium"
              >
                <option value="MMK">MMK (Kyat)</option>
                <option value="THB">THB (Baht)</option>
                <option value="SGD">SGD (Dollar)</option>
                <option value="USD">USD (Dollar)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sim-usd-cost" className="text-foreground block text-xs font-semibold">
                Supplier Wholesale Cost (USD)
              </label>
              <Input
                id="sim-usd-cost"
                value={simUsdInput}
                onChange={(e) => setSimUsdInput(e.target.value)}
                placeholder="1.00"
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="sim-margin-percent"
                className="text-foreground block text-xs font-semibold"
              >
                Markup Margin (%)
              </label>
              <Input
                id="sim-margin-percent"
                value={simMarginInput}
                onChange={(e) => setSimMarginInput(e.target.value)}
                placeholder="5"
                className="font-mono"
              />
            </div>
          </div>

          {simulatorResult ? (
            <div className="border-border bg-secondary/70 grid grid-cols-1 gap-4 rounded-xl border p-4 sm:grid-cols-4">
              <div>
                <span className="text-muted-foreground block text-[11px] font-semibold uppercase">
                  Wholesale Cost
                </span>
                <span
                  id="sim-output-cost"
                  className="text-foreground mt-1 block font-mono text-base font-bold tabular-nums"
                >
                  {formatUsd4(simulatorResult.costUsd4)}
                </span>
              </div>

              <div>
                <span className="text-muted-foreground block text-[11px] font-semibold uppercase">
                  Applied Rate
                </span>
                <span
                  id="sim-output-rate"
                  className="text-foreground mt-1 block font-mono text-base font-bold tabular-nums"
                >
                  {formatRateScaled4(simulatorResult.rateScaled4)} {simCurrency}
                </span>
              </div>

              <div>
                <span className="text-muted-foreground block text-[11px] font-semibold uppercase">
                  Unrounded Ceiling
                </span>
                <span
                  id="sim-output-raw"
                  className="text-muted-foreground mt-1 block font-mono text-base font-semibold tabular-nums"
                >
                  {formatMoney({
                    amountMinor: simulatorResult.breakdown.rawMinor,
                    currency: simCurrency,
                  })}
                </span>
              </div>

              <div>
                <span className="text-muted-foreground block text-[11px] font-semibold uppercase">
                  Customer Price (Step {simulatorResult.breakdown.roundingStepMinor})
                </span>
                <span
                  id="sim-output-final"
                  className="text-primary mt-1 block font-mono text-xl font-extrabold tabular-nums"
                >
                  {formatMoney({
                    amountMinor: simulatorResult.breakdown.roundedMinor,
                    currency: simCurrency,
                  })}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-destructive text-xs font-medium">
              Enter a valid positive USD wholesale cost (up to 4 decimals) and margin % (0–500).
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
