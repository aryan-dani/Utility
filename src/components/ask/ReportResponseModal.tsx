"use client";

import AppLink from "@/components/ui/AppLink";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";

interface ReportResponseModalProps {
  open: boolean;
  sending: boolean;
  reason: string;
  onReasonChange: (reason: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export function ReportResponseModal({
  open,
  sending,
  reason,
  onReasonChange,
  onClose,
  onSubmit,
}: ReportResponseModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Report this response" size="sm">
      <p className="text-sm text-muted leading-relaxed">
        Tell us what is wrong. We store a truncated copy of the answer with your report. See
        the{" "}
        <AppLink href="/privacy" className="text-foreground underline underline-offset-4">
          privacy policy
        </AppLink>
        .
      </p>
      <label className="block mt-4 text-xs font-semibold text-foreground">
        Reason
        <Select
          className="mt-1.5"
          value={reason}
          onChange={onReasonChange}
          options={[
            { value: "inaccurate", label: "Inaccurate or misleading" },
            { value: "harmful", label: "Harmful or inappropriate" },
            { value: "off-topic", label: "Off-topic" },
            { value: "other", label: "Other" },
          ]}
        />
      </label>
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-5">
        <Button type="button" variant="secondary" disabled={sending} onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" disabled={sending} onClick={onSubmit}>
          {sending ? "Sending…" : "Submit report"}
        </Button>
      </div>
    </Modal>
  );
}
