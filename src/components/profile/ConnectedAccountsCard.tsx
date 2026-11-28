"use client";

import { memo } from "react";
import { CheckCircle2 } from "lucide-react";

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
    <div className="bg-card border border-border/80 rounded-2xl p-6 shadow-xs flex flex-col gap-4">
      <h3 className="text-sm font-bold text-foreground pb-3 border-b border-border/50">
        Connected accounts
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/50 px-3.5 py-3">
          <div>
            <p className="text-xs font-bold text-foreground">Google</p>
            <p className="text-[10px] text-muted mt-0.5">
              {isGoogle ? "Linked to this profile" : "Not linked"}
            </p>
          </div>
          {isGoogle ? (
            <CheckCircle2 className="w-4 h-4 text-foreground shrink-0" />
          ) : (
            <span className="text-[9px] font-bold uppercase tracking-wide text-muted">
              Off
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background/50 px-3.5 py-3">
          <div>
            <p className="text-xs font-bold text-foreground">GitHub</p>
            <p className="text-[10px] text-muted mt-0.5">
              {isGithub ? "Linked to this profile" : "Not linked"}
            </p>
          </div>
          {isGithub ? (
            <CheckCircle2 className="w-4 h-4 text-foreground shrink-0" />
          ) : (
            <span className="text-[9px] font-bold uppercase tracking-wide text-muted">
              Off
            </span>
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
              <button
                type="button"
                onClick={onConfirmGithubMerge}
                disabled={linking}
                className="bg-foreground text-background text-xs font-semibold px-4 py-2.5 rounded-xl hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {linking ? "Linking…" : "Confirm GitHub"}
              </button>
            ) : mergeStep === "google" ? (
              <button
                type="button"
                onClick={onConfirmGoogleMerge}
                disabled={linking}
                className="bg-foreground text-background text-xs font-semibold px-4 py-2.5 rounded-xl hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {linking ? "Linking…" : "Confirm Google"}
              </button>
            ) : (
              <>
                {!isGithub && (
                  <button
                    type="button"
                    onClick={onLinkGithub}
                    disabled={linking}
                    className="bg-foreground text-background text-xs font-semibold px-4 py-2.5 rounded-xl hover:opacity-90 disabled:opacity-50 transition-opacity"
                  >
                    {linking ? "Linking…" : "Link GitHub"}
                  </button>
                )}
                {!isGoogle && (
                  <button
                    type="button"
                    onClick={onLinkGoogle}
                    disabled={linking}
                    className="bg-foreground text-background text-xs font-semibold px-4 py-2.5 rounded-xl hover:opacity-90 disabled:opacity-50 transition-opacity"
                  >
                    {linking ? "Linking…" : "Link Google"}
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
});
