"use client";

import { Loader2, Trash2 } from "lucide-react";
import AppLink from "@/components/ui/AppLink";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";

interface DeleteAccountSectionProps {
  deleteOpen: boolean;
  deleteConfirm: string;
  deletePassword: string;
  deleting: boolean;
  requiresPassword: boolean;
  onOpen: () => void;
  onClose: () => void;
  onConfirmChange: (val: string) => void;
  onPasswordChange: (val: string) => void;
  onSubmit: () => void;
}

export function DeleteAccountSection({
  deleteOpen,
  deleteConfirm,
  deletePassword,
  deleting,
  requiresPassword,
  onOpen,
  onClose,
  onConfirmChange,
  onPasswordChange,
  onSubmit,
}: DeleteAccountSectionProps) {
  return (
    <>
      <section className="mt-6 rounded-2xl border border-destructive/20 bg-card/80 p-4 sm:p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted mb-1">
          Danger zone
        </p>
        <h2 className="text-sm font-semibold text-foreground">Delete account</h2>
        <p className="text-xs text-muted mt-1.5 leading-relaxed max-w-xl">
          Permanently remove your Utility login, planner plans you own, SRS decks, visualize
          progress, and related cloud data. This cannot be undone. Anyone can also follow
          the steps on{" "}
          <AppLink
            href="/account/delete"
            className="underline underline-offset-4 text-foreground"
          >
            the deletion page
          </AppLink>
          .
        </p>
        <Button type="button" variant="destructive" className="mt-4" onClick={onOpen}>
          <Trash2 className="w-4 h-4" />
          Delete account
        </Button>
      </section>

      {deleteOpen && (
        <Modal
          open={deleteOpen}
          onClose={onClose}
          title="Delete your Utility account"
          size="sm"
        >
          <p className="text-sm text-muted leading-relaxed">
            Type DELETE to confirm. You will be asked to sign in again so this cannot
            happen by accident.
          </p>
          {requiresPassword ? (
            <label className="block mt-4 text-xs font-semibold text-foreground">
              Password
              <Input
                type="password"
                autoComplete="current-password"
                className="mt-1.5"
                value={deletePassword}
                onChange={(e) => onPasswordChange(e.target.value)}
              />
            </label>
          ) : null}
          <label className="block mt-4 text-xs font-semibold text-foreground">
            Confirmation
            <Input
              className="mt-1.5"
              value={deleteConfirm}
              onChange={(e) => onConfirmChange(e.target.value)}
              placeholder="DELETE"
              autoComplete="off"
            />
          </label>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-5">
            <Button
              type="button"
              variant="secondary"
              disabled={deleting}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting || deleteConfirm !== "DELETE"}
              onClick={onSubmit}
            >
              {deleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Deleting…
                </>
              ) : (
                "Delete account"
              )}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
