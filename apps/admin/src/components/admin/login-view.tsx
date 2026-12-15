"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LogIn, ShieldAlert } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  OrinthLogo,
} from "@orinth/ui";
import { authClient } from "@/lib/auth-client";
import { ThemeToggle } from "./theme-toggle";

export function LoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const sessionState = authClient.useSession();

  const rawNext = searchParams.get("next");
  const nextPath = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const user = sessionState.data?.user as { role?: string } | undefined;
    if (user && (user.role === "ADMIN" || user.role === "STAFF")) {
      router.replace(nextPath);
    }
  }, [nextPath, router, sessionState.data]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage("Please enter your admin email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
      });

      if (result.error) {
        setErrorMessage(result.error.message ?? "Invalid email or password.");
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      router.push(nextPath);
      router.refresh();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Could not reach the authentication server. Ensure the API server is running.",
      );
    } finally {
      setSubmitting(false);
    }
  };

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
            <CardTitle className="text-2xl font-extrabold tracking-tight">
              <h1>Admin Sign In</h1>
            </CardTitle>
            <CardDescription>
              Sign in with your Better Auth ADMIN or STAFF credentials to manage suppliers, covers,
              and pricing.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {errorMessage && (
                <div
                  role="alert"
                  className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold"
                >
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-login-email"
                  className="text-foreground block text-xs font-semibold"
                >
                  Email Address
                </label>
                <Input
                  id="admin-login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="admin@orinth.local"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-login-password"
                  className="text-foreground block text-xs font-semibold"
                >
                  Password
                </label>
                <Input
                  id="admin-login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <Button
                id="admin-login-submit"
                type="submit"
                disabled={submitting}
                className="w-full"
              >
                <LogIn className="size-4" />
                {submitting ? "Signing in..." : "Sign In to Console"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
