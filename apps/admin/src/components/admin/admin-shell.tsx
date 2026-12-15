"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
} from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  OrinthLogo,
  cn,
} from "@orinth/ui";
import { useAdminWorkspace } from "@/providers/admin-workspace-provider";
import { AdminRouteSkeleton } from "./admin-skeletons";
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

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    mode,
    isPreview,
    isRefreshing,
    sessionUser,
    pendingSlipCount,
    refreshWorkspace,
    signOut,
  } = useAdminWorkspace();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loginHref =
    pathname && pathname !== "/" ? `/login?next=${encodeURIComponent(pathname)}` : "/login";

  useEffect(() => {
    if (mode === "auth_required") {
      router.replace(loginHref);
    }
  }, [loginHref, mode, router]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const renderNavLinks = (options?: { mobile?: boolean; onNavigate?: () => void }) => {
    const mobile = options?.mobile ?? false;
    const groupId = mobile ? "admin-mobile-nav" : "admin-desktop-nav";
    const pillLayoutId = mobile ? "admin-mobile-sidebar-pill" : "admin-desktop-sidebar-pill";

    return (
      <LayoutGroup id={groupId}>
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
                id={mobile ? `${item.id}-mobile` : item.id}
                href={item.href}
                onClick={options?.onNavigate}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "focus-visible:ring-ring/50 relative flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors outline-none focus-visible:ring-[3px] motion-safe:active:scale-[0.98]",
                  isActive
                    ? "text-primary-foreground"
                    : "text-muted-foreground hover:bg-secondary/80 hover:text-foreground",
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId={pillLayoutId}
                    transition={{ type: "spring", stiffness: 360, damping: 32, mass: 0.8 }}
                    className="bg-primary absolute inset-0 rounded-xl shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 flex w-full items-center justify-between gap-2">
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
                </span>
              </Link>
            );
          })}
        </nav>
      </LayoutGroup>
    );
  };

  if (mode === "forbidden") {
    return (
      <div className="bg-background text-foreground flex min-h-screen flex-col">
        <header className="border-border border-b">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <OrinthLogo size="md" />
              <span className="text-base font-extrabold tracking-tight">Orinth Operations</span>
            </div>
            <ThemeToggle />
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Lock className="text-primary size-4" />
                <CardTitle>Admin Permission Required</CardTitle>
              </div>
              <CardDescription>
                Your current account ({sessionUser?.email ?? "signed-in user"}) does not carry ADMIN
                or STAFF permissions.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Button
                id="admin-auth-gate-signout"
                type="button"
                onClick={() => {
                  void signOut().then(() => {
                    router.replace("/login");
                  });
                }}
              >
                <LogIn className="size-4" />
                Switch Account
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="bg-background text-foreground flex min-h-screen">
      {/* Sticky Desktop Sidebar */}
      <aside
        aria-label="Desktop Navigation"
        className="border-border bg-card sticky top-0 hidden h-dvh w-64 shrink-0 flex-col justify-between overflow-y-auto overscroll-contain border-r p-4 lg:flex"
      >
        <div className="space-y-6">
          <Link
            href="/"
            className="focus-visible:ring-ring/50 flex items-center gap-2.5 rounded-xl px-1 py-1 outline-none focus-visible:ring-[3px]"
          >
            <OrinthLogo size="md" />
            <span className="flex flex-col">
              <span className="text-base leading-tight font-extrabold tracking-tight">Orinth</span>
              <span className="text-muted-foreground font-mono text-[10px] font-semibold tracking-wider uppercase">
                Operations
              </span>
            </span>
          </Link>

          {renderNavLinks({ mobile: false })}
        </div>

        <div className="border-border bg-secondary/70 space-y-2 rounded-xl border p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground font-semibold">Operator</span>
            <Badge variant="outline" className="font-mono text-[10px] uppercase">
              {sessionUser?.role ?? (mode === "loading" ? "..." : "GUEST")}
            </Badge>
          </div>
          <p className="text-foreground truncate font-medium">
            {sessionUser
              ? sessionUser.email
              : mode === "loading"
                ? "Verifying session..."
                : "Not signed in"}
          </p>
        </div>
      </aside>

      {/* Animated Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: -288 }}
              animate={{ x: 0 }}
              exit={{ x: -288 }}
              transition={{ type: "spring", stiffness: 400, damping: 36 }}
              className="border-border bg-card relative z-10 flex h-dvh w-72 max-w-[85vw] flex-col justify-between overflow-y-auto overscroll-contain border-r p-4 shadow-xl"
            >
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <Link
                    href="/"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5"
                  >
                    <OrinthLogo size="md" />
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
                {renderNavLinks({ mobile: true, onNavigate: () => setMobileMenuOpen(false) })}
              </div>
              <div className="border-border bg-secondary/70 space-y-2 rounded-xl border p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground font-semibold">Operator</span>
                  <Badge variant="outline" className="font-mono text-[10px] uppercase">
                    {sessionUser?.role ?? (mode === "loading" ? "..." : "GUEST")}
                  </Badge>
                </div>
                <p className="text-foreground truncate font-medium">
                  {sessionUser
                    ? sessionUser.email
                    : mode === "loading"
                      ? "Verifying session..."
                      : "Not signed in"}
                </p>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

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

              {mode === "loading" && (
                <span className="bg-secondary text-muted-foreground inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap">
                  <span
                    className="bg-primary size-1.5 animate-pulse rounded-full"
                    aria-hidden="true"
                  />
                  Connecting...
                </span>
              )}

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

          {isRefreshing && (
            <div
              role="status"
              aria-label="Refreshing workspace data"
              className="bg-primary/15 pointer-events-none absolute right-0 bottom-0 left-0 h-0.5 overflow-hidden"
            >
              <div className="orinth-progress-bar bg-primary h-full w-1/3 rounded-full" />
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {mode === "loading" || mode === "auth_required" ? (
            <AdminRouteSkeleton pathname={pathname} />
          ) : (
            <motion.div
              key={pathname}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.14, ease: "easeOut" }}
              className="space-y-6"
            >
              {children}
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
}
