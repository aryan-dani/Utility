"use client";

import { useState } from "react";
import { CheckCircle2, Circle, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { auth } from "@/lib/firebase/auth";
import { homeOrVercelJson } from "@/lib/homeApi";
import type { parsePrompt } from "@/lib/promptParser";
import { notify } from "@/lib/toast";

interface PromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (entries: ReturnType<typeof parsePrompt>) => void;
  month: number;
  year: number;
}

export function PromptModal({
  isOpen,
  onClose,
  onApply,
  month,
  year,
}: PromptModalProps) {
  const [text, setText] = useState("");
  const [parsed, setParsed] = useState<ReturnType<typeof parsePrompt>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleParse = async () => {
    if (!text.trim()) return;
    setLoading(true);
    setError(null);
    try {
      if (!auth.currentUser) {
        throw new Error("Please sign in to use AI plan parsing.");
      }
      const res = await homeOrVercelJson("/api/planner/parse", {
        body: { prompt: text, month, year },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to parse prompt");

      const parsedEntries = json.data || [];
      setParsed(parsedEntries);

      if (parsedEntries.length === 0) {
        setError("No study plan entries detected. Try adding specific dates and tasks.");
      }
    } catch (err: unknown) {
      console.error(err);
      const message =
        err instanceof Error ? err.message : "An error occurred while parsing the study plan.";
      setError(message);
      notify.error(err, "Could not parse study plan");
    } finally {
      setLoading(false);
    }
  };

  const totalParsedTasks = parsed.reduce((s, e) => s + e.tasks.length, 0);

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      size="lg"
      title={
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-surface border border-border flex items-center justify-center">
            <Plus className="w-4 h-4 text-foreground" />
          </div>
          <div>
            <div className="text-sm font-bold text-foreground">Add from Prompt</div>
            <p className="text-[11px] text-muted font-normal">
              Generate a structured study plan from natural language goals using AI
            </p>
          </div>
        </div>
      }
      className="max-h-[90vh]"
    >
      <div className="flex-1 overflow-y-auto -mt-2">
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (parsed.length > 0) setParsed([]);
            if (error) setError(null);
          }}
          placeholder={`Type your study goals here, e.g.:\n"I want to finish DET unit 3 notes on the 27th, memorize them on the 28th, and study DAA branch and bound on the 31st. Then do complexity theory on June 1st."`}
          rows={8}
          className="w-full bg-surface border border-border rounded-xl p-4 text-sm text-foreground placeholder:text-muted/50 outline-none focus:border-foreground/30 resize-none leading-relaxed transition-colors"
        />

        <div className="flex justify-between items-center mt-3">
          <Button
            variant="primary"
            size="sm"
            onClick={handleParse}
            disabled={loading || !text.trim()}
          >
            {loading ? (
              <>
                <div className="w-3 h-3 border-2 border-background border-t-transparent rounded-full animate-spin" />
                Generating Plan...
              </>
            ) : (
              "Parse with AI"
            )}
          </Button>
          {error && <span className="text-xs text-destructive font-medium">{error}</span>}
        </div>

        {parsed.length > 0 && (
          <div className="mt-6 border-t border-border pt-4">
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle2 className="w-3.5 h-3.5 text-foreground" />
              <span className="text-xs font-bold text-foreground">
                Preview: {totalParsedTasks} tasks across {parsed.length} days
              </span>
            </div>
            <div className="grid gap-2 max-h-[240px] overflow-y-auto pr-1">
              {parsed.map((entry) => {
                const dateObj = new Date(`${entry.date}T00:00:00`);
                const dayName = dateObj.toLocaleDateString("en-US", { weekday: "short" });
                const dayNum = dateObj.getDate();
                const monthName = dateObj.toLocaleDateString("en-US", { month: "short" });
                return (
                  <div
                    key={entry.date}
                    className="flex gap-3 items-start bg-surface/50 border border-border rounded-lg p-3"
                  >
                    <div className="flex flex-col items-center min-w-[44px] bg-background border border-border rounded-lg px-2 py-1.5">
                      <span className="text-[10px] font-bold text-muted uppercase">
                        {dayName}
                      </span>
                      <span className="text-base font-black text-foreground leading-none">
                        {dayNum}
                      </span>
                      <span className="text-[9px] text-muted uppercase">{monthName}</span>
                    </div>
                    <div className="flex flex-col gap-1.5 flex-1">
                      {entry.tasks.map((task) => (
                        <div key={task.id} className="flex flex-col gap-1">
                          <div className="flex items-start gap-2">
                            <Circle className="w-3 h-3 text-border-strong flex-shrink-0 mt-0.5" />
                            <span className="text-xs text-foreground font-medium">
                              {task.text}
                            </span>
                          </div>
                          {task.subtasks && task.subtasks.length > 0 && (
                            <div className="flex flex-col gap-1 pl-5 border-l border-border ml-1.5 mt-0.5">
                              {task.subtasks.map((sub) => (
                                <div key={sub.id} className="flex items-center gap-2">
                                  <Circle className="w-2.5 h-2.5 text-muted/60 flex-shrink-0" />
                                  <span className="text-[11px] text-muted">{sub.text}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between pt-4 mt-4 border-t border-border">
        <span className="text-[11px] text-muted">
          Format: Any natural language study goals
        </span>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              if (parsed.length > 0) {
                onApply(parsed);
                onClose();
              }
            }}
            disabled={parsed.length === 0 || loading}
          >
            Apply {parsed.length > 0 ? `(${totalParsedTasks} tasks)` : ""}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
