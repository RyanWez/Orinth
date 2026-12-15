import { AdminShell } from "@/components/admin/admin-shell";
import { SuppliersPanel } from "@/components/admin/suppliers-panel";

export default function AdminOverviewPage() {
  return (
    <AdminShell
      title="Overview & Suppliers"
      description="Monitor supplier health, account balances, rate-limit quotas, and trigger catalog sync runs."
    >
      <SuppliersPanel />
    </AdminShell>
  );
}
