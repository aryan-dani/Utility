"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { auth } from "@/lib/firebase/auth";
import { isFirebaseClientConfigured } from "@/lib/firebase/app";
import { sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { FirebaseError } from "firebase/app";
import AppLink from "@/components/ui/AppLink";
import { ArrowLeft, Loader2, Eye, EyeOff, Layers } from "lucide-react";
import { m as motion } from "framer-motion";
import { MOTION } from "@/lib/motion";
import { sanitizeRedirectTo } from "@/lib/workspace";
import {
  signInWithPopupOrRedirect,
  rememberRedirectTo,
  leaveAuthPage,
  linkGithubOverGoogleAccount,
} from "@/lib/firebaseAuth";
import { usePreferRedirectAuth } from "@/lib/usePreferRedirectAuth";
import { useLeaveAuthPage } from "@/lib/useLeaveAuthPage";
import {
  OAuthFinishingScreen,
  usePendingOAuthReturn,
} from "@/lib/usePendingOAuthReturn";
import { describeError } from "@/lib/errors";
import { Button, ButtonLink, Card, Field, Input, PageHeader } from "@/components/ui";

const RESET_SUCCESS =
  "If an account exists for that email, we sent a reset link.";

function LoginContent() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [githubLoading, setGithubLoading] = useState(false);
  const preferRedirect = usePreferRedirectAuth();
  const pendingOAuth = usePendingOAuthReturn();
  const searchParams = useSearchParams();
  const router = useRouter();

  const redirectTo = sanitizeRedirectTo(searchParams.get("redirectTo"));
  const [sessionReady, setSessionReady] = useState(false);
  const [alreadySignedIn, setAlreadySignedIn] = useState(false);

  useLeaveAuthPage(redirectTo);

  useEffect(() => {
    return auth.onAuthStateChanged((user) => {
      setAlreadySignedIn(!!user);
      setSessionReady(true);
    });
  }, []);

  const goAfterAuth = (target?: string | null) => {
    leaveAuthPage(
      target != null ? sanitizeRedirectTo(target) : redirectTo,
      (url) => router.replace(url),
    );
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResetNotice(null);

    try {
      await signInWithEmailAndPassword(auth, email, password);
      goAfterAuth(redirectTo);
    } catch (err: unknown) {
      setError(describeError(err));
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const trimmed = email.trim();
    setError(null);
    setResetNotice(null);

    if (!trimmed) {
      setError("Enter the email on the account.");
      document.getElementById("login-email")?.focus();
      return;
    }

    setResetLoading(true);
    try {
      await sendPasswordResetEmail(auth, trimmed, {
        url: `${window.location.origin}/login`,
        handleCodeInApp: false,
      });
      setResetNotice(RESET_SUCCESS);
    } catch (err: unknown) {
      const code = err instanceof FirebaseError ? err.code : undefined;
      // Do not reveal whether the address is registered.
      if (code === "auth/user-not-found") {
        setResetNotice(RESET_SUCCESS);
      } else {
        setError(describeError(err));
      }
    } finally {
      setResetLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    setError(null);
    setResetNotice(null);

    try {
      const cred = await signInWithPopupOrRedirect(auth, "google");
      if (!cred) {
        rememberRedirectTo(redirectTo);
        return;
      }
      goAfterAuth(redirectTo);
    } catch (err: unknown) {
      setError(describeError(err));
      setGoogleLoading(false);
    }
  };

  const handleGithubSignIn = async () => {
    setGithubLoading(true);
    setError(null);
    setResetNotice(null);

    try {
      const cred = await signInWithPopupOrRedirect(auth, "github");
      if (!cred) {
        rememberRedirectTo(redirectTo);
        return;
      }
      goAfterAuth(redirectTo);
    } catch (err: unknown) {
      try {
        const linked = await linkGithubOverGoogleAccount(auth, err);
        if (linked) {
          goAfterAuth(redirectTo);
          return;
        }
      } catch (linkErr: unknown) {
        setError(describeError(linkErr));
        setGithubLoading(false);
        return;
      }
      setError(describeError(err));
      setGithubLoading(false);
    }
  };

  if (pendingOAuth) {
    return <OAuthFinishingScreen provider={pendingOAuth} />;
  }

  if (sessionReady && alreadySignedIn) {
    return (
      <div className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center gap-3" role="status">
        <span className="loading-orb" aria-hidden />
        <p className="text-xs font-medium text-muted tracking-wide">Signed in, continuingâ€¦</p>
      </div>
    );
  }

  return (
    <div data-auth-page="" className="relative flex min-h-dvh py-6 items-center justify-center px-4 overflow-hidden">
      {/* Pre-softened radial ambient backdrop â€” zero runtime 80px filter blur */}
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none -z-20"
        aria-hidden
      >
        <div className="absolute top-[12%] left-[5%] w-[42vw] h-[42vw] rounded-full bg-[radial-gradient(circle,rgb(var(--foreground)/0.045)_0%,transparent_70%)]" />
        <div className="absolute bottom-[12%] right-[5%] w-[36vw] h-[36vw] rounded-full bg-[radial-gradient(circle,rgb(var(--foreground)/0.04)_0%,transparent_70%)]" />
      </div>
      <div className="noise-overlay opacity-30" />

      <div className="w-full max-w-sm relative z-10">
        {/* Back link */}
        <AppLink
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground mb-8 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to home
        </AppLink>

        {/* Card */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: MOTION.duration.enter, ease: MOTION.ease }}
        >
          <Card padding="lg" className="p-7 sm:p-8 shadow-popover">
          {/* Logo */}
          <div className="flex items-center gap-2.5 mb-7">
            <div className="flex items-center justify-center">
              <Layers className="w-7 h-7 text-foreground" />
            </div>
            <div>
              <p className="text-sm font-semibold text-foreground">Utility</p>
              <p className="text-xs text-muted">Student workspace</p>
            </div>
          </div>

          <PageHeader
            className="mb-6"
            title="Sign in"
            description="Access your notes, study plans and reviews."
          />

          {!isFirebaseClientConfigured() && (
            <div className="mb-5 text-sm text-foreground bg-foreground/5 border border-border p-3 rounded-lg">
              Sign-in is not configured. Add the NEXT_PUBLIC_FIREBASE values from .env.example to .env.local, then restart the dev server.
            </div>
          )}

          {error && (
            <div className="mb-5 text-sm text-destructive bg-destructive/10 border border-destructive/20 p-3 rounded-lg">
              {error}
            </div>
          )}
          {resetNotice && (
            <div
              className="mb-5 text-sm text-foreground bg-surface border border-border p-3 rounded-lg"
              role="status"
            >
              {resetNotice}
            </div>
          )}



          {preferRedirect && (
            <p className="mb-4 text-xs text-muted text-center leading-relaxed">
              Email and password is the most reliable option in the Windows app.
              Google or GitHub continue in this window (not a popup); if either
              fails, use email instead.
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 mb-5">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || githubLoading || loading || resetLoading}
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
              ) : (
                <span className="flex h-4.5 w-4.5 items-center justify-center text-sm font-black leading-none text-foreground">
                  G
                </span>
              )}
              Google
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleGithubSignIn}
              disabled={googleLoading || githubLoading || loading || resetLoading}
            >
              {githubLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
              ) : (
                <svg
                  className="w-4 h-4 text-foreground"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.167 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.464-1.11-1.464-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.577.688.479C19.138 20.164 22 16.418 22 12c0-5.523-4.477-10-10-10z"
                  />
                </svg>
              )}
              GitHub
            </Button>
          </div>

          <div className="relative mb-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-card px-2 text-xs text-muted">
                or sign in with email
              </span>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <Field label="Email address" htmlFor="login-email">
              <Input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </Field>

            <div>
              <Field label="Password" htmlFor="login-password">
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 inset-y-0 flex items-center text-muted hover:text-foreground"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </Field>
              <div className="mt-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleForgotPassword()}
                  disabled={resetLoading || loading || googleLoading || githubLoading}
                  className="text-xs font-medium text-muted hover:text-foreground disabled:opacity-50 transition-colors"
                >
                  {resetLoading ? "Sending reset linkâ€¦" : "Forgot password?"}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={loading || resetLoading}
              className="w-full mt-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Signing inâ€¦
                </>
              ) : (
                "Sign in"
              )}
            </Button>
          </form>
          <ButtonLink
            href={`/signup?redirectTo=${encodeURIComponent(redirectTo)}`}
            id="login-create-account-cta"
            variant="ghost"
            size="md"
            className="mt-3 w-full"
          >
            Create account
          </ButtonLink>
          </Card>
        </motion.div>


        <p className="text-center text-xs text-muted/80 mt-3 leading-relaxed">
          By continuing you agree to Utility&apos;s{" "}
          <AppLink href="/privacy" className="font-medium text-foreground hover:underline">
            privacy policy
          </AppLink>
          .
        </p>
        <p className="text-center text-xs text-muted/80 mt-2">
          <a
            href="https://github.com/aryan-dani/Utility"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground hover:underline"
          >
            Source code
          </a>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center gap-3" role="status">
        <span className="loading-orb" aria-hidden />
        <p className="text-xs font-medium text-muted tracking-wide">Loadingâ€¦</p>
      </div>
    }>
      <LoginContent />
    </Suspense>
  );
}
