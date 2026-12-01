import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, KeyRound, Loader2, Lock } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInAdminFn } from "@/lib/admin-session.functions";
import type { AdminSessionStatus } from "@/lib/print-types";

interface AdminSignInCardProps {
  sessionStatus: AdminSessionStatus;
  onSignedIn: () => void;
}

export function AdminSignInCard({ sessionStatus, onSignedIn }: AdminSignInCardProps) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!password) {
      setError("Enter the shared admin password.");
      return;
    }

    try {
      setIsSubmitting(true);
      const result = await signInAdminFn({ data: { password } });
      if (!result.ok) {
        setError(result.message || "Sign-in failed.");
        return;
      }
      setPassword("");
      onSignedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to student queue
        </Link>

        <Card className="border-border shadow-sm">
          <CardHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Lock className="h-5 w-5" />
            </div>
            <CardTitle>Staff Admin Sign-In</CardTitle>
            <CardDescription>
              Sign in with the shared print shop password to manage orders, rates, and files.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!sessionStatus.configured && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Admin secrets not configured</AlertTitle>
                <AlertDescription className="text-xs">
                  Add {sessionStatus.missing.join(" and ")} in your project Secrets (or local{" "}
                  <code>.env</code>) before signing in.
                </AlertDescription>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-password">Admin Password</Label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="admin-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter shop password"
                    value={password}
                    disabled={isSubmitting || !sessionStatus.configured}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button
                type="submit"
                className="w-full"
                disabled={isSubmitting || !sessionStatus.configured}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Signing in…
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
