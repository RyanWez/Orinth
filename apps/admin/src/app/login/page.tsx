import { Suspense } from "react";
import { LoginView } from "@/components/admin/login-view";

export default function AdminLoginPage() {
  return (
    <Suspense>
      <LoginView />
    </Suspense>
  );
}
