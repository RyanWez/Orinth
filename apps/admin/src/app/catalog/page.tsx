import { AdminShell } from "@/components/admin/admin-shell";
import { CatalogManager } from "@/components/admin/catalog-manager";

export default function AdminCatalogPage() {
  return (
    <AdminShell
      title="Catalog & Pricing"
      description="Curate storefront titles, upload white-label covers, toggle publication, and configure offer margins."
    >
      <CatalogManager />
    </AdminShell>
  );
}
