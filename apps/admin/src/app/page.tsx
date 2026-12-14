import { LayoutDashboard, Layers } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FadeIn,
} from "@orinth/ui";
import { ModulesOverview } from "@/components/modules-overview";

export default function AdminHomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center gap-6 px-6 py-16">
      <FadeIn>
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">
              <LayoutDashboard className="size-3.5" />
              Admin Console
            </Badge>
            <Badge variant="outline">Port 3001</Badge>
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Orinth Admin Foundation</h1>
          <p className="text-muted-foreground max-w-2xl text-sm sm:text-base">
            Operations workspace for catalog management, supplier routing, orders, and user roles.
          </p>
        </div>
      </FadeIn>

      <FadeIn delay={0.05}>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Layers className="text-primary size-4" />
              <CardTitle>Monorepo Applications</CardTitle>
            </div>
            <CardDescription>
              TanStack Table + @orinth/ui data grid verified inside apps/admin.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ModulesOverview />
          </CardContent>
        </Card>
      </FadeIn>
    </main>
  );
}
