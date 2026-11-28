"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";
import { ASK_CHROME_ROW, type ChatSession } from "@/lib/ask/types";

interface AskHistorySidebarProps {
  open: boolean;
  sessions: ChatSession[];
  activeSessionId: string | null;
  onClose: () => void;
  onNewChat: () => void;
  onSwitchSession: (sessionId: string) => void;
  onRenameSession: (sessionId: string, newTitle: string) => void;
  onDeleteSession: (sessionId: string) => void;
}

export const AskHistorySidebar = memo(function AskHistorySidebar({
  open,
  sessions,
  activeSessionId,
  onClose,
  onNewChat,
  onSwitchSession,
  onRenameSession,
  onDeleteSession,
}: AskHistorySidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editingId) return;
    const raf = requestAnimationFrame(() => {
      renameInputRef.current?.focus({ preventScroll: true });
      renameInputRef.current?.select();
    });
    return () => cancelAnimationFrame(raf);
  }, [editingId]);

  if (!open) return null;

  const commitRename = () => {
    if (editingId && editingTitle.trim()) {
      onRenameSession(editingId, editingTitle.trim());
    }
    setEditingId(null);
    setEditingTitle("");
  };

  return (
    <>
      <button
        type="button"
        aria-label="Close chat history"
        onClick={onClose}
        className="absolute inset-0 bg-black/50 z-30 lg:hidden"
      />
      <div className="absolute lg:relative inset-y-0 left-0 z-40 lg:z-auto w-[min(16rem,85vw)] lg:w-64 min-h-0 lg:m-2 lg:mr-0 lg:rounded-xl lg:border lg:border-border lg:bg-surface/40 border-r border-border bg-background-subtle flex flex-col shrink-0 shadow-popover lg:shadow-none rounded-r-2xl lg:rounded-xl overflow-hidden">
        <div className={`${ASK_CHROME_ROW} justify-between`}>
          <span className="text-[10px] uppercase font-bold text-muted tracking-wider">
            Chat History
          </span>
          <div className="flex items-center gap-1">
            <IconButton
              variant="secondary"
              size="sm"
              label="New chat"
              onClick={onNewChat}
            >
              <Plus className="w-3.5 h-3.5" />
            </IconButton>
            <IconButton
              variant="secondary"
              size="sm"
              label="Close chat history"
              onClick={onClose}
              className="lg:hidden"
            >
              <X className="w-3.5 h-3.5" />
            </IconButton>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5 custom-scrollbar">
          {sessions.map((s) => {
            const isActive = s.id === activeSessionId;
            const isEditing = editingId === s.id;

            return (
              <div
                key={s.id}
                onClick={() => {
                  if (!isEditing) onSwitchSession(s.id);
                }}
                className={`group/session w-full flex items-center justify-between px-2.5 h-9 rounded-lg text-xs font-semibold cursor-pointer transition-colors border content-visibility-auto ${
                  isActive
                    ? "bg-card border-border-strong text-foreground shadow-xs"
                    : "border-transparent text-muted hover:text-foreground hover:bg-card/80 hover:border-border"
                }`}
              >
                {isEditing ? (
                  <input
                    ref={renameInputRef}
                    type="text"
                    value={editingTitle}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setEditingTitle(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        commitRename();
                      } else if (e.key === "Escape") {
                        setEditingId(null);
                        setEditingTitle("");
                      }
                    }}
                    aria-label="Rename chat title"
                    className="flex-1 min-w-0 bg-surface border border-border rounded px-1.5 py-0.5 text-xs text-foreground outline-none focus:border-foreground/50"
                  />
                ) : (
                  <>
                    <span className="truncate min-w-0 flex-1 mr-1.5">{s.title}</span>
                    <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover/session:opacity-100 transition-opacity shrink-0">
                      <IconButton
                        variant="ghost"
                        size="sm"
                        label="Rename chat"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingId(s.id);
                          setEditingTitle(s.title);
                        }}
                        className={isActive ? "text-foreground/75" : undefined}
                      >
                        <Pencil className="w-3 h-3" />
                      </IconButton>
                      <IconButton
                        variant="ghost"
                        size="sm"
                        label="Delete chat"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSession(s.id);
                        }}
                        className={`hover:text-destructive ${
                          isActive ? "text-foreground/75" : ""
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </IconButton>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
});
