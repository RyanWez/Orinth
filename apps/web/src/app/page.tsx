import { Gamepad2, ShieldCheck, Sparkles, Zap } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FadeIn,
} from "@orinth/ui";

const categories = [
  {
    title: "Gaming Top-Ups",
    description: "Direct UID and server-based instant currency delivery.",
    icon: Gamepad2,
    tag: "GAME_TOPUP",
  },
  {
    title: "Premium Subscriptions",
    description: "Verified digital memberships and recurring plan renewals.",
    icon: Sparkles,
    tag: "SUBSCRIPTION",
  },
  {
    title: "Digital Vouchers",
    description: "Region-ready gift cards and pin codes delivered securely.",
    icon: Zap,
    tag: "DIGITAL_CODE",
  },
] as const;

export default function WebHomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center gap-8 px-6 py-16">
      <FadeIn>
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">
              <ShieldCheck className="size-3.5" />
              Foundation Ready
            </Badge>
            <Badge variant="outline">Web Storefront & Telegram Mini App</Badge>
          </div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Orinth Storefront</h1>
          <p className="text-muted-foreground max-w-2xl text-base sm:text-lg">
            Base Next.js 16 + React 19 storefront and Telegram Mini App workspace initialized with
            Tailwind CSS 4, shared @orinth/ui components, Better Auth client, and TanStack Query.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button>Catalog Coming Next</Button>
            <Button variant="outline">Telegram Mini App Shell</Button>
          </div>
        </div>
      </FadeIn>

      <div className="grid gap-4 sm:grid-cols-3">
        {categories.map((category, index) => {
          const Icon = category.icon;
          return (
            <FadeIn key={category.tag} delay={0.05 * (index + 1)}>
              <Card className="h-full">
                <CardHeader>
                  <div className="mb-2 flex items-center justify-between">
                    <Icon className="text-primary size-5" />
                    <Badge variant="outline">{category.tag}</Badge>
                  </div>
                  <CardTitle>{category.title}</CardTitle>
                  <CardDescription>{category.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground text-xs">
                    Workspace module wired to @orinth/ui & @orinth/types.
                  </p>
                </CardContent>
              </Card>
            </FadeIn>
          );
        })}
      </div>
    </main>
  );
}
