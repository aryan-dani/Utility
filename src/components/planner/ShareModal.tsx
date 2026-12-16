"use client";

import { useRef, useState } from "react";
import AppLink from "@/components/ui/AppLink";
import { m as motion } from "framer-motion";
import {
  Check,
  CloudOff,
  Copy,
  Globe,
  Link2,
  Lock,
  LogIn,
  Share2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Switch";
import { useFocusTrapDialog } from "@/lib/hooks/useFocusTrapDialog";
import { useMotionSafe } from "@/lib/motion";
import type { Collaborator } from "@/lib/planner/types";
import { notify } from "@/lib/toast";

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  planId: string | undefined;
  isPublic: boolean;
  onTogglePublic: () => void;
  collaborators: Collaborator[];
  onAddCollaborator: (email: string, role: "editor" | "viewer") => void;
  onRemoveCollaborator: (id: string) => void;
}

export function ShareModal({
  isOpen,
  onClose,
  planId,
  isPublic,
  onTogglePublic,
  collaborators,
  onAddCollaborator,
  onRemoveCollaborator,
}: ShareModalProps) {
  const motionSafe = useMotionSafe();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"editor" | "viewer">("editor");
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useFocusTrapDialog({
    open: isOpen,
    onClose,
    panelRef: dialogRef,
  });

  if (!isOpen) return null;

  const sharePath = planId ? `/planner/shared/${planId}` : "";

  const handleCopy = () => {
    const shareUrl = `${window.location.origin}${sharePath}`;
    void notify.promise(
      navigator.clipboard.writeText(shareUrl).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }),
      {
        loading: "Copyingâ€¦",
        success: "Link copied",
        error: "Could not copy",
        id: "planner-link-copy",
      },
    );
  };

  const handleInvite = () => {
    if (!email.trim() || !email.includes("@")) {
      notify.error("Enter a valid email address");
      return;
    }
    onAddCollaborator(email.trim(), role);
    setEmail("");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-background/95 flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="planner-share-title"
      onClick={onClose}
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        initial={motionSafe.pop.initial}
        animate={motionSafe.pop.animate}
        exit={motionSafe.reduce ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: motionSafe.duration, ease: motionSafe.ease }}
        onClick={(e) => e.stopPropagation()}
        className="bg-card border border-border w-full max-w-lg shadow-popover rounded-2xl overflow-hidden max-h-[85vh] flex flex-col outline-none"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-surface border border-border flex items-center justify-center">
              <Share2 className="w-4 h-4 text-foreground" />
            </div>
            <div>
              <h2 id="planner-share-title" className="text-sm font-bold text-foreground">
                Share Plan
              </h2>
              <p className="text-[11px] text-muted">Collaborate or share a read-only link</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tap-target rounded-lg bg-surface border border-border text-muted hover:text-foreground transition-colors"
            aria-label="Close share dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5 overflow-y-auto">
          {!planId ? (
            <div className="text-center py-8">
              <CloudOff className="w-8 h-8 text-muted mx-auto mb-3" />
              <p className="text-sm font-medium text-foreground mb-1">Sign in to share</p>
              <p className="text-xs text-muted mb-4">
                Your plan needs to be saved to the cloud first.
              </p>
              <AppLink
                href="/login"
                className="inline-flex items-center gap-2 px-4 py-2 bg-foreground text-background rounded-lg text-xs font-bold hover:opacity-90 transition-opacity"
              >
                <LogIn className="w-3.5 h-3.5" /> Sign in
              </AppLink>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between bg-surface rounded-xl border border-border p-4">
                <div className="flex items-center gap-3">
                  {isPublic ? (
                    <Globe className="w-4 h-4 text-foreground" />
                  ) : (
                    <Lock className="w-4 h-4 text-muted" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {isPublic ? "Public link enabled" : "Private plan"}
                    </p>
                    <p className="text-[11px] text-muted">
                      {isPublic
                        ? "Anyone with the link can view"
                        : "Only you and collaborators can see this"}
                    </p>
                  </div>
                </div>
                <Switch
                  checked={isPublic}
                  onCheckedChange={() => onTogglePublic()}
                  label={isPublic ? "Public link enabled" : "Private plan"}
                />
              </div>

              {isPublic && (
                <div className="flex gap-2">
                  <div className="flex-1 bg-surface border border-border rounded-lg px-3 py-2 flex items-center gap-2 overflow-hidden">
                    <Link2 className="w-3.5 h-3.5 text-muted flex-shrink-0" />
                    <span className="text-xs text-muted truncate font-mono">{sharePath}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="px-3 py-2 rounded-lg bg-foreground text-background text-xs font-bold hover:opacity-90 transition-opacity flex items-center gap-1.5"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              )}

              <div>
                <p className="text-xs font-bold text-foreground mb-2 flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5" /> Invite collaborators
                </p>
                <div className="flex gap-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="flex-1 bg-surface border border-border rounded-lg px-3 py-2 text-xs text-foreground placeholder:text-muted outline-none focus:border-foreground/30 transition-colors"
                    onKeyDown={(e) => e.key === "Enter" && handleInvite()}
                  />
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as "editor" | "viewer")}
                    aria-label="Collaborator role"
                    className="ui-select ui-select-sm"
                  >
                    <option value="editor">Editor</option>
                    <option value="viewer">Viewer</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleInvite}
                    className="px-3 py-2 rounded-lg bg-surface border border-border text-foreground text-xs font-semibold hover:bg-surface-hover transition-colors"
                  >
                    Invite
                  </button>
                </div>
              </div>

              {collaborators.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-foreground mb-2 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Collaborators ({collaborators.length})
                  </p>
                  <div className="space-y-1.5">
                    {collaborators.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between bg-surface rounded-lg border border-border px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-background border border-border flex items-center justify-center text-[10px] font-bold text-foreground uppercase">
                            {c.user_email[0]}
                          </div>
                          <span className="text-xs text-foreground">{c.user_email}</span>
                          <span
                            className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                              c.role === "editor"
                                ? "bg-surface border border-border text-foreground"
                                : "bg-surface-hover text-muted"
                            }`}
                          >
                            {c.role}
                          </span>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onRemoveCollaborator(c.id)}
                          className="hover:text-destructive min-h-0 p-1"
                          aria-label={`Remove collaborator ${c.user_email}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
