import { OrderTrackingView } from "@/components/storefront/order-tracking-view";

export default async function OrderTrackingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  return <OrderTrackingView orderIdOrNumber={decodeURIComponent(id)} trackingToken={query.token} />;
}
