"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Field, Input, Modal } from "@/components/ui";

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
        <Field label="Deck Name" htmlFor="new-deck-name">
          <Input
            ref={inputRef}
            id="new-deck-name"
            type="text"
            required
            placeholder="e.g., Database Systems (DBMS)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <div className="pt-2 flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            Create Deck
          </Button>
        </div>
      </form>
    </Modal>
  );
}
