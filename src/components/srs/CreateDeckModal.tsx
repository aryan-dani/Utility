"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";

interface CreateDeckModalProps {
  open: boolean;
  onClose: () => void;
  onCreateDeck: (name: string) => void;
}

export function CreateDeckModal({
  open,
  onClose,
  onCreateDeck,
}: CreateDeckModalProps) {
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreateDeck(trimmed);
    setName("");
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Create New Deck" size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label
            htmlFor="new-deck-name"
            className="text-[10px] font-bold uppercase tracking-widest text-muted"
          >
            Deck Name
          </label>
          <input
            ref={inputRef}
            id="new-deck-name"
            type="text"
            required
            placeholder="e.g., Database Systems (DBMS)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full bg-surface border border-border rounded-xl px-4 py-2.5 text-sm text-foreground outline-none focus:ring-1 focus:ring-foreground font-medium"
          />
        </div>
        <div className="pt-2 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-border hover:bg-surface-hover text-xs font-semibold rounded-xl text-muted transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 bg-foreground text-background hover:bg-foreground/90 text-xs font-bold rounded-xl shadow-md transition-opacity"
          >
            Create Deck
          </button>
        </div>
      </form>
    </Modal>
  );
}
