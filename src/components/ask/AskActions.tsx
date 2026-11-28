"use client";

import { memo, useState } from "react";
import { Check, Copy, Flag } from "lucide-react";
import { Button } from "@/components/ui/Button";

export const ReportButton = memo(function ReportButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onClick}
      disabled={disabled}
      className="opacity-100 md:opacity-0 md:group-hover/bubble:opacity-100 min-h-11 min-w-11 md:min-h-0 md:min-w-0 md:p-1"
      title="Report this response"
      aria-label="Report this response"
    >
      <Flag className="w-3 h-3" />
    </Button>
  );
});

export const CopyButton = memo(function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={handleCopy}
      className="opacity-100 md:opacity-0 md:group-hover/bubble:opacity-100 md:group-hover:opacity-100 min-h-11 min-w-11 md:min-h-0 md:min-w-0 md:p-1"
      title="Copy"
      aria-label={copied ? "Copied" : "Copy"}
    >
      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
    </Button>
  );
});
