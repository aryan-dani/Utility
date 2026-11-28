"use client";

import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

interface FocusGuardModalProps {
  open: boolean;
  distractions: number;
  onResume: () => void;
  onExit: () => void;
}

export function FocusGuardModal({
  open,
  distractions,
  onResume,
  onExit,
}: FocusGuardModalProps) {
  return (
    <Modal open={open} onClose={onExit} title="Focus interrupted" size="sm">
      <div className="space-y-5">
        <p className="text-sm text-muted leading-relaxed">
          You navigated away or exited fullscreen. Stay on this session to finish the block.
        </p>
        <div className="rounded-lg border border-border bg-surface/50 px-4 py-3 text-center">
          <p className="text-2xs font-semibold uppercase tracking-widest text-muted">
            Distractions
          </p>
          <p className="text-3xl font-semibold text-foreground mt-1 tabular-nums">
            {distractions}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Button onClick={onResume} className="w-full">
            Resume focus mode
          </Button>
          <Button variant="secondary" onClick={onExit} className="w-full">
            Exit focus mode
          </Button>
        </div>
      </div>
    </Modal>
  );
}
