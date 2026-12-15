"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRightLeft,
  Boxes,
  Lock,
  LogIn,
  LogOut,
  Menu,
  RefreshCw,
  Server,
  ShoppingBag,
  X,
  Zap,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  cn,
} from "@orinth/ui";
import { useAdminWorkspace } from "@/providers/admin-workspace-provider";
import { ThemeToggle } from "./theme-toggle";

interface NavItem {
  id: string;
  href: string;
  label: string;
  icon: typeof Server;
  disabled?: boolean;
  badgeText?: string;
}

const NAV_ITEMS: readonly NavItem[] = [
  {
    id: "nav-suppliers",
    href: "/",
    label: "Overview & Suppliers",
    icon: Server,
  },
  {
    id: "nav-catalog",
    href: "/catalog",
    label: "Catalog & Pricing",
    icon: Boxes,
  },
  {
    id: "nav-rates",
    href: "/rates",
    label: "Exchange Rates",
    icon: ArrowRightLeft,
  },
  {
    id: "nav-orders",
    href: "/orders",
    label: "Orders & Slips",
    icon: ShoppingBag,
  },
];

export interface AdminShellProps {
  title: string;
  description: string;
  actions?: ReactNode;
  children: ReactNode;
}

export function AdminShell({ title, description, actions, children }: AdminShellProps) {
  const pathname = usePathname();
  const { mode, isPreview, sessionUser, pendingSlipCount, refreshWorkspace, signOut } =
    useAdminWorkspace();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Admin Navigation" className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = !item.disabled && pathname === item.href;
        const dynamicBadge =
          item.href === "/orders" && pendingSlipCount > 0
            ? String(pendingSlipCount)
            : item.badgeText;

        if (item.disabled) {
          return (
            <div
              key={item.id}
              aria-disabled="true"
              className="text-muted-foreground/65 flex cursor-not-allowed items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium"
            >
              <span className="flex items-center gap-2.5">
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </span>
              {dynamicBadge && (
                <Badge variant="outline" className="font-mono text-[10px] uppercase">
                  {dynamicBadge}
                </Badge>
              )}
            </div>
          );
        }

        return (
          <Link
            key={item.id}
            id={item.id}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "focus-visible:ring-ring/50 flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors outline-none focus-visible:ring-[3px]",
              isActive
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            <span className="flex items-center gap-2.5">
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </span>
            {dynamicBadge && (
              <Badge
                variant={isActive ? "secondary" : "outline"}
                className={cn(
                  "font-mono text-[10px]",
                  !isActive && "bg-coral-soft text-coral-foreground border-transparent",
                )}
              >
                {dynamicBadge}
              </Badge>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="bg-background text-foreground flex min-h-screen">
      {/* Desktop Sidebar */}
      <aside className="border-border bg-card hidden w-64 shrink-0 flex-col justify-between border-r p-4 lg:flex">
        <div className="space-y-6">
          <Link
            href="/"
            className="focus-visible:ring-ring/50 flex items-center gap-2.5 rounded-xl px-1 py-1 outline-none focus-visible:ring-[3px]"
          >
            <span className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-xl shadow-xs">
              <Zap className="size-4.5 fill-current" aria-hidden="true" />
            </span>
            <span className="flex flex-col">
              <span className="text-base leading-tight font-extrabold tracking-tight">Orinth</span>
              <span className="text-muted-foreground font-mono text-[10px] font-semibold tracking-wider uppercase">
                Operations
              </span>
            </span>
          </Link>

          {renderNavLinks()}
        </div>

        <div className="border-border bg-secondary/70 space-y-2 rounded-xl border p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground font-semibold">Operator</span>
            <Badge variant="outline" className="font-mono text-[10px] uppercase">
              {sessionUser?.role ?? "GUEST"}
            </Badge>
          </div>
          <p className="text-foreground truncate font-medium">
            {sessionUser ? sessionUser.email : "Not signed in"}
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="border-border bg-card relative z-10 flex w-72 max-w-[85vw] flex-col justify-between border-r p-4 shadow-xl">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <Link
                  href="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <span className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-xl shadow-xs">
                    <Zap className="size-4.5 fill-current" aria-hidden="true" />
                  </span>
                  <span className="flex flex-col">
                    <span className="text-base leading-tight font-extrabold tracking-tight">
                      Orinth
                    </span>
                    <span className="text-muted-foreground font-mono text-[10px] font-semibold tracking-wider uppercase">
                      Operations
                    </span>
                  </span>
                </Link>
                <Button
                  id="admin-mobile-menu-close"
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <X className="size-4" />
                </Button>
              </div>
              {renderNavLinks(() => setMobileMenuOpen(false))}
            </div>
            <div className="border-border bg-secondary/70 space-y-2 rounded-xl border p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground font-semibold">Operator</span>
                <Badge variant="outline" className="font-mono text-[10px] uppercase">
                  {sessionUser?.role ?? "GUEST"}
                </Badge>
              </div>
              <p className="text-foreground truncate font-medium">
                {sessionUser ? sessionUser.email : "Not signed in"}
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-border bg-background/92 sticky top-0 z-30 border-b backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <Button
                id="admin-mobile-menu-open"
                type="button"
                variant="outline"
                size="icon"
                className="lg:hidden"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu className="size-4" />
              </Button>

              {mode === "live" && (
                <span className="bg-instant-soft text-instant-foreground inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap">
                  <span className="bg-instant size-1.5 rounded-full" aria-hidden="true" />
                  Live API
                </span>
              )}
              {isPreview && (
                <div className="flex items-center gap-2">
                  <span className="bg-coral-soft text-coral-foreground inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap">
                    <span className="sm:hidden">Preview Mode</span>
                    <span className="hidden sm:inline">Preview Mode · API Offline</span>
                  </span>
                  <Button
                    id="admin-retry-live-api"
                    type="button"
                    variant="outline"
                    size="sm"
                    className="hidden h-7 px-2.5 text-xs sm:inline-flex"
                    onClick={() => void refreshWorkspace(false)}
                  >
                    <RefreshCw className="size-3" />
                    Reconnect
                  </Button>
                </div>
              )}
              {mode === "loading" && (
                <span className="bg-secondary text-muted-foreground inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold">
                  Connecting...
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggle />

              {sessionUser && !isPreview ? (
                <Button
                  id="admin-signout-btn"
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void signOut()}
                >
                  <LogOut className="size-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </Button>
              ) : (
                <Button id="admin-signin-link" variant="outline" size="sm" asChild>
                  <Link href="/login">
                    <LogIn className="size-3.5" />
                    <span>Sign In</span>
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-1">
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
              <p className="text-muted-foreground max-w-2xl text-sm">{description}</p>
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>

          {mode === "auth_required" || mode === "forbidden" ? (
            <Card className="max-w-lg">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Lock className="text-primary size-4" />
                  <CardTitle>
                    {mode === "forbidden"
                      ? "Admin Permission Required"
                      : "Sign in to Orinth Operations"}
                  </CardTitle>
                </div>
                <CardDescription>
                  {mode === "forbidden"
                    ? "Your current account does not carry ADMIN or STAFF permissions."
                    : "The live Orinth API requires an authenticated ADMIN or STAFF session."}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3">
                <Button id="admin-auth-gate-signin" asChild>
                  <Link href="/login">
                    <LogIn className="size-4" />
                    Go to Admin Sign In
                  </Link>
                </Button>
                {mode === "forbidden" && (
                  <Button
                    id="admin-auth-gate-signout"
                    type="button"
                    variant="outline"
                    onClick={() => void signOut()}
                  >
                    Switch Account
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
