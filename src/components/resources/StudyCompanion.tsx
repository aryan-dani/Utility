"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { m as motion } from "framer-motion";
import { useMotionSafe } from "@/lib/motion";
import AppLink from "@/components/ui/AppLink";
import { useNavUserSession } from "@/lib/firebase/useNavUserSession";
import { groundedChatFetch } from "@/lib/utilityServer";
import { notify } from "@/lib/toast";
import { useSRSStore } from "@/store/srsStore";
import { readLocalClipboardPad, writeLocalClipboardPad } from "@/lib/clipboardLocal";
import { useAcademicStore } from "@/store/academicStore";
import { renderWithCitations } from "@/components/ask/SourceCard";
import type { ResourceItem } from "@/lib/dataFetcher";
import {
  pageOf,
  readGroundedReply,
  type CompanionTurn,
} from "@/lib/resources/studyCompanionStream";

type Tab = "ask" | "cards" | "pad";

type CompanionProps = {
  resource: ResourceItem;
  onJump?: (page: number) => void;
  onCollapse?: () => void;
};

const panelClass = "flex w-full lg:w-80 shrink-0 flex-col border-l border-border bg-background h-full min-h-0 self-stretch";

export function StudyCompanion(props: CompanionProps) {
  const { authResolved, user } = useNavUserSession();
  const motionSafe = useMotionSafe();
  if (user) return <StudentPanel key={user.uid} {...props} />;
  const returnPath = window.location.pathname + window.location.search;
  return (
    <motion.aside {...motionSafe.fade} className={panelClass}>
      <div className="p-5 space-y-4">
        <h2 className="font-display text-2xl">Study this file</h2>
        {authResolved ? (
          <AppLink href={`/login?redirectTo=${encodeURIComponent(returnPath)}`} className="text-primary underline">
            Sign in to ask a question or save flashcards
          </AppLink>
        ) : <p role="status">Checking your sessionâ€¦</p>}
        <button className="block min-h-11 text-sm" onClick={props.onCollapse}>Back to file</button>
      </div>
    </motion.aside>
  );
}

function StudentPanel({ resource, onJump, onCollapse }: CompanionProps) {
  const academicYear = useAcademicStore((s) => s.academicYear);
  const branch = useAcademicStore((s) => s.branch);
  const semester = useAcademicStore((s) => s.semester);
  const [tab, setTab] = useState<Tab>("ask");
  const [prompt, setPrompt] = useState("");
  const [turns, setTurns] = useState<CompanionTurn[]>([]);
  const [asking, setAsking] = useState(false);
  const [term, setTerm] = useState("");
  const [definition, setDefinition] = useState("");
  const [pad, setPad] = useState("");
  const [padReady, setPadReady] = useState(false);
  const padSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestPadRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (padSaveTimerRef.current) {
        clearTimeout(padSaveTimerRef.current);
        if (latestPadRef.current !== null) {
          writeLocalClipboardPad({
            text: latestPadRef.current,
            drive_file_id: null,
            drive_file_name: null,
          });
        }
      }
    };
  }, []);

  const openAsk = async (event: FormEvent) => {
    event.preventDefault();
    const text = prompt.trim() || `Explain ${resource.title}`;
    if (asking) return;
    setAsking(true);
    setTurns((prev) => [...prev, { role: "user", text }]);
    setPrompt("");
    try {
      const res = await groundedChatFetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "user", content: text }],
          context: {
            academicYear,
            branch,
            semester,
            subjects: resource.subject_name ? [resource.subject_name] : [],
            resourceId: resource.id,
            answerMode: "quick",
          },
        }),
      });
      if (res.status === 401) {
        setTurns((prev) => [
          ...prev,
          { role: "assistant", text: "Sign in to ask about this file." },
        ]);
        return;
      }
      if (!res.ok) {
        setTurns((prev) => [
          ...prev,
          { role: "assistant", text: "Ask could not answer just now." },
        ]);
        return;
      }
      const reply = await readGroundedReply(res);
      setTurns((prev) => [...prev, reply]);
    } catch {
      setTurns((prev) => [
        ...prev,
        { role: "assistant", text: "Ask could not answer just now." },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const saveCard = (event: FormEvent) => {
    event.preventDefault();
    if (!term.trim() || !definition.trim()) return;
    const store = useSRSStore.getState();
    store.initStore();
    const subject = resource.subject_name || "Vault";
    const existing = store.decks.find((deck) => deck.name === subject);
    const deck = existing || store.createDeck(subject);
    store.addCard(deck.id, term.trim(), definition.trim());
    setTerm("");
    setDefinition("");
    notify.success("Saved to SRS");
  };

  const showPad = () => {
    if (!padReady) {
      setPad(readLocalClipboardPad()?.text || "");
      setPadReady(true);
    }
    setTab("pad");
  };

  const handlePadChange = (nextText: string) => {
    setPad(nextText);
    latestPadRef.current = nextText;
    if (padSaveTimerRef.current) clearTimeout(padSaveTimerRef.current);
    padSaveTimerRef.current = setTimeout(() => {
      padSaveTimerRef.current = null;
      latestPadRef.current = null;
      writeLocalClipboardPad({
        text: nextText,
        drive_file_id: null,
        drive_file_name: null,
      });
    }, 300);
  };

  const motionSafe = useMotionSafe();
  return (
    <motion.aside {...motionSafe.fade} className={panelClass}>
      <div className="flex border-b border-border shrink-0">
        {(
          [
            ["ask", "Ask"],
            ["cards", "Card"],
            ["pad", "Pad"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`flex-1 h-10 text-xs font-medium ${tab === id ? "text-foreground" : "text-muted"}`}
            onClick={() => (id === "pad" ? showPad() : setTab(id))}
          >
            {label}
          </button>
        ))}
        {onCollapse ? (
          <button
            type="button"
            className="h-10 px-3 text-xs font-medium text-muted hover:text-foreground"
            onClick={onCollapse}
            aria-label="Collapse study panel"
            title="Collapse"
          >
            Hide
          </button>
        ) : null}
      </div>
      <div className="p-3 flex-1 min-h-0 overflow-y-auto space-y-3">
        {tab === "ask" && (
          <>
            <div className="space-y-2">
              {turns.map((turn, index) => (
                <div key={`${turn.role}-${index}`} className="text-sm leading-relaxed">
                  {turn.role === "user" ? (
                    <p className="font-medium">{turn.text}</p>
                  ) : (
                    <div>
                      {renderWithCitations(
                        turn.text,
                        (marker) => {
                          const source = turn.sources?.find(
                            (item) => item.marker === marker,
                          );
                          const page = source ? pageOf(source) : null;
                          if (page) onJump?.(page);
                        },
                        turn.sources,
                      )}
                    </div>
                  )}
                </div>
              ))}
              {asking && (
                <p className="text-xs text-muted">Looking through this fileâ€¦</p>
              )}
            </div>
            <form onSubmit={openAsk} className="space-y-2">
              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder={resource.title}
                className="w-full min-h-20 rounded-lg border border-border bg-card p-2 text-sm"
              />
              <button
                type="submit"
                disabled={asking}
                className="h-9 px-3 rounded-lg bg-foreground text-background text-xs font-medium disabled:opacity-40"
              >
                Ask this file
              </button>
            </form>
          </>
        )}
        {tab === "cards" && (
          <form onSubmit={saveCard} className="space-y-2">
            <input
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Term"
              className="w-full h-9 px-2 rounded-lg border border-border bg-card text-sm"
            />
            <textarea
              value={definition}
              onChange={(event) => setDefinition(event.target.value)}
              placeholder="Definition"
              className="w-full min-h-24 rounded-lg border border-border bg-card p-2 text-sm"
            />
            <button
              type="submit"
              className="h-9 px-3 rounded-lg border border-border text-xs font-medium"
            >
              Save card
            </button>
          </form>
        )}
        {tab === "pad" && (
          <textarea
            value={pad}
            onChange={(event) => handlePadChange(event.target.value)}
            className="w-full min-h-48 rounded-lg border border-border bg-card p-2 text-sm font-mono"
            aria-label="Scratchpad"
          />
        )}
      </div>
    </motion.aside>
  );
}
