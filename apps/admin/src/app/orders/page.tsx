import { AdminShell } from "@/components/admin/admin-shell";
import { OrdersPanel } from "@/components/admin/orders-panel";

export default function AdminOrdersPage() {
  return (
    <AdminShell
      title="Orders & Payment Slips"
      description="Verify KPay / WavePay transfer receipts, approve orders for fulfillment, and retry failed supplier deliveries."
    >
      <OrdersPanel />
    </AdminShell>
  );
}
