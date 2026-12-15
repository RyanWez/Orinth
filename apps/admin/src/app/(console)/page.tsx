import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { SuppliersPanel } from "@/components/admin/suppliers-panel";

export default function AdminOverviewPage() {
  return (
    <>
      <AdminPageHeader
        title="Overview & Suppliers"
        description="Monitor supplier health, account balances, rate-limit quotas, and trigger catalog sync runs."
      />
      <SuppliersPanel />
    </>
  );
}
