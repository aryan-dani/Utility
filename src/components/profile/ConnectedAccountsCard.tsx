"use client";

import { memo } from "react";
import { CheckCircle2 } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";

interface ConnectedAccountsCardProps {
  isGoogle: boolean;
  isGithub: boolean;
  mergeStep: "github" | "google" | null;
  linking: boolean;
  onConfirmGithubMerge: () => void;
  onConfirmGoogleMerge: () => void;
  onLinkGithub: () => void;
  onLinkGoogle: () => void;
}

export const ConnectedAccountsCard = memo(function ConnectedAccountsCard({
  isGoogle,
  isGithub,
  mergeStep,
  linking,
  onConfirmGithubMerge,
  onConfirmGoogleMerge,
  onLinkGithub,
  onLinkGoogle,
}: ConnectedAccountsCardProps) {
  return (
    <Card padding="lg" className="flex flex-col gap-4">
      <h3 className="text-sm font-semibold text-foreground pb-3 border-b border-border">
        Connected accounts
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface/40 px-3.5 py-3">
          <div>
            <p className="text-xs font-semibold text-foreground">Google</p>
            <p className="text-[11px] text-muted mt-0.5">
              {isGoogle ? "Linked to this profile" : "Not linked"}
            </p>
          </div>
          {isGoogle ? (
            <CheckCircle2 className="w-4 h-4 text-foreground shrink-0" />
          ) : (
            <Badge uppercase>Off</Badge>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface/40 px-3.5 py-3">
          <div>
            <p className="text-xs font-semibold text-foreground">GitHub</p>
            <p className="text-[11px] text-muted mt-0.5">
              {isGithub ? "Linked to this profile" : "Not linked"}
            </p>
          </div>
          {isGithub ? (
            <CheckCircle2 className="w-4 h-4 text-foreground shrink-0" />
          ) : (
            <Badge uppercase>Off</Badge>
          )}
        </div>
      </div>

      {(!isGoogle || !isGithub || mergeStep) && (
        <>
          <p className="text-xs text-muted leading-relaxed">
            {mergeStep === "github"
              ? "Google is on another Utility account. Confirm GitHub in this tab so both logins share one profile and photo."
              : mergeStep === "google"
                ? "GitHub is on another Utility account. Confirm Google in this tab so both logins share one profile and photo."
                : "Link the other provider so Google and GitHub use the same profile and photo. If a popup is blocked, continue in this tab."}
          </p>
          <div className="flex flex-wrap gap-2">
            {mergeStep === "github" ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onConfirmGithubMerge}
                disabled={linking}
              >
                {linking ? "Linking…" : "Confirm GitHub"}
              </Button>
            ) : mergeStep === "google" ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onConfirmGoogleMerge}
                disabled={linking}
              >
                {linking ? "Linking…" : "Confirm Google"}
              </Button>
            ) : (
              <>
                {!isGithub && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={onLinkGithub}
                    disabled={linking}
                  >
                    {linking ? "Linking…" : "Link GitHub"}
                  </Button>
                )}
                {!isGoogle && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={onLinkGoogle}
                    disabled={linking}
                  >
                    {linking ? "Linking…" : "Link Google"}
                  </Button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </Card>
  );
});
