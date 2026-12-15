import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { ExchangeRatesPanel } from "@/components/admin/exchange-rates-panel";

export default function AdminRatesPage() {
  return (
    <>
      <AdminPageHeader
        title="Exchange Rates"
        description="Configure USD to MMK, THB, and SGD conversion rates, ceiling rounding steps, and simulate selling prices."
      />
      <ExchangeRatesPanel />
    </>
  );
}
