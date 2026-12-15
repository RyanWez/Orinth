import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { OrdersPanel } from "@/components/admin/orders-panel";

export default function AdminOrdersPage() {
  return (
    <>
      <AdminPageHeader
        title="Orders & Payment Slips"
        description="Verify KPay / WavePay transfer receipts, approve orders for fulfillment, and retry failed supplier deliveries."
      />
      <OrdersPanel />
    </>
  );
}
