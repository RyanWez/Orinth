import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { CatalogManager } from "@/components/admin/catalog-manager";

export default function AdminCatalogPage() {
  return (
    <>
      <AdminPageHeader
        title="Catalog & Pricing"
        description="Curate storefront titles, import white-label covers, toggle publication, and configure offer margins."
      />
      <CatalogManager />
    </>
  );
}
