import { AdminShell } from "@/components/admin/admin-shell";
import { ExchangeRatesPanel } from "@/components/admin/exchange-rates-panel";

export default function AdminRatesPage() {
  return (
    <AdminShell
      title="Exchange Rates"
      description="Configure USD to MMK, THB, and SGD conversion rates, ceiling rounding steps, and simulate selling prices."
    >
      <ExchangeRatesPanel />
    </AdminShell>
  );
}
