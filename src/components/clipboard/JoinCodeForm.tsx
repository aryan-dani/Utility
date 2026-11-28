"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui";
import { isValidShareCode, normalizeShareCode, sharePath } from "@/lib/clipboard";
import { notify } from "@/lib/toast";

export function JoinCodeForm() {
  const router = useRouter();
  const [code, setCode] = useState("");

  const open = (e: FormEvent) => {
    e.preventDefault();
    const id = normalizeShareCode(code);
    if (!isValidShareCode(id)) {
      notify.error("Enter the 6-character code from the owner.");
      return;
    }
    router.push(sharePath(id));
  };

  return (
    <form
      onSubmit={open}
      className="rounded-xl border border-border bg-card p-3 sm:p-4"
    >
      <p className="text-xs font-semibold text-foreground">Have a code?</p>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">
        Open a 24-hour share on this site or the campus host — no account needed.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Input
          inputSize="sm"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="ab3k-m2"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Share code"
          className="font-mono sm:max-w-xs"
        />
        <Button type="submit" size="sm" variant="secondary" className="shrink-0">
          Open share
        </Button>
      </div>
    </form>
  );
}
