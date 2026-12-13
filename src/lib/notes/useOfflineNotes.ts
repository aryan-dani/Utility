"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { utilityFetch } from "@/lib/utilityServer";
import { changeNote, queueNote, readNotes, settleNote, type LocalNote, type NoteText } from "./offline";

type NoteSummary = { id: string; title: string; revision: number };
type ServerNote = NoteSummary & NoteText;
const RECOVERY_INTERVAL_MS = 30_000;

function sameLocalDraft(current: LocalNote | undefined, previous: LocalNote | undefined) {
  return current?.pending?.operationId === previous?.pending?.operationId &&
    current?.revision === previous?.revision && current?.title === previous?.title && current?.body === previous?.body;
}

export function useOfflineNotes(owner: string) {
  const [local, setLocal] = useState<LocalNote[]>([]);
  const [remote, setRemote] = useState<NoteSummary[]>([]);
  const [status, setStatus] = useState("");
  const [syncing, setSyncing] = useState(false);
  const active = useRef<AbortController | null>(null);
  const replaying = useRef(false);

  const refreshLocal = useCallback(async () => {
    const records = await readNotes(owner);
    if (active.current && !active.current.signal.aborted) setLocal(records);
    return records;
  }, [owner]);

  const refreshRemote = useCallback(async (signal: AbortSignal) => {
    const response = await utilityFetch("/v1/notes", { expectedUid: owner, signal });
    if (!response?.ok) return;
    const data = await response.json() as { notes: NoteSummary[] };
    if (!signal.aborted) setRemote(data.notes);
  }, [owner]);

  const flush = useCallback(async () => {
    const controller = active.current;
    if (!controller || controller.signal.aborted || replaying.current || navigator.onLine === false) return;
    replaying.current = true;
    const { signal } = controller;
    try {
      let wrote = false;
      // Bound each pass. Acknowledging one operation may enqueue another edit.
      for (let attempt = 0; attempt < 40 && !signal.aborted; attempt++) {
        const note = (await readNotes(owner)).find((row) => row.pending && !row.problem);
        const operation = note?.pending;
        if (!note || !operation) break;
        setSyncing(true);
        const response = await utilityFetch(`/v1/notes/${encodeURIComponent(note.id)}/sync`, {
          method: "PUT", body: operation, expectedUid: owner, signal,
        });
        if (signal.aborted || !response) break;
        if (response.ok) {
          const receipt = await response.json() as { id: string; operationId: string; revision: number };
          if (receipt.id !== note.id || receipt.operationId !== operation.operationId ||
              !Number.isInteger(receipt.revision) || receipt.revision < 1) {
            setStatus("The server did not confirm this save. The draft is still on this device.");
            break;
          }
          await changeNote(owner, note.id, (current) => current && settleNote(
            current, operation.operationId, receipt.revision, crypto.randomUUID(),
          ));
          wrote = true;
          continue;
        }
        if (response.status === 429 || response.status === 401 || response.status === 404 || response.status >= 500) break;
        const problem = await response.json().catch(() => ({})) as { code?: string };
        await changeNote(owner, note.id, (current) => current?.pending?.operationId === operation.operationId
          ? {
              ...current,
              problem: problem.code === "note-deleted" ? "deleted" :
                response.status === 409 ? "conflict" : "rejected",
            }
          : current);
      }
      if (!signal.aborted && wrote) await refreshRemote(signal);
    } catch {
      if (!signal.aborted) setStatus("Couldn’t finish syncing. Your saved drafts are still on this device.");
    } finally {
      replaying.current = false;
      if (!signal.aborted) {
        setSyncing(false);
        await refreshLocal().catch(() => {});
      }
    }
  }, [owner, refreshLocal, refreshRemote]);

  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    const refresh = () => {
      void refreshRemote(controller.signal).catch(() => {});
      void flush();
    };
    void refreshLocal().then(refresh).catch(() => {
      if (!controller.signal.aborted) setStatus("Device storage is unavailable. Keep your edits open.");
    });
    window.addEventListener("online", refresh);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void flush();
    }, RECOVERY_INTERVAL_MS);
    return () => {
      controller.abort();
      if (active.current === controller) active.current = null;
      window.removeEventListener("online", refresh);
      window.clearInterval(timer);
    };
  }, [owner, flush, refreshLocal, refreshRemote]);

  async function open(id: string, useServer = false): Promise<LocalNote | null> {
    const controller = active.current;
    if (!controller) return null;
    const existing = (await readNotes(owner)).find((note) => note.id === id);
    if (existing?.pending && !useServer) return existing;
    if (navigator.onLine === false && !useServer) return existing ?? null;
    const response = await utilityFetch(`/v1/notes/${encodeURIComponent(id)}`, {
      expectedUid: owner, signal: controller.signal,
    });
    if (response?.status === 404 && useServer) {
      await changeNote(owner, id, (current) => sameLocalDraft(current, existing) ? undefined : current);
      await refreshLocal();
      await refreshRemote(controller.signal);
      return (await readNotes(owner)).find((note) => note.id === id) ?? null;
    }
    if (!response?.ok) {
      if (useServer) throw new Error("The server note could not be loaded");
      return existing ?? null;
    }
    const remoteNote = await response.json() as ServerNote;
    if (!Number.isInteger(remoteNote.revision) || remoteNote.revision < 1) throw new Error("Invalid note revision");
    const saved: LocalNote = { ...remoteNote, owner, pending: null };
    await changeNote(owner, id, (current) => {
      if (current?.pending && (!useServer || !sameLocalDraft(current, existing))) return current;
      if (current?.revision && current.revision > remoteNote.revision) return current;
      return saved;
    });
    return (await refreshLocal()).find((note) => note.id === id) ?? null;
  }

  async function save(id: string | null, text: NoteText): Promise<string> {
    const target = id ?? crypto.randomUUID();
    const operationId = crypto.randomUUID();
    await changeNote(owner, target, (current) => {
      if (id && !current) throw new Error("Open the note before editing it");
      return queueNote(current ?? {
        owner, id: target, title: "", body: "", revision: null, pending: null,
      }, text, operationId);
    });
    await refreshLocal();
    void flush();
    return target;
  }

  async function copyAndDiscard(note: LocalNote, text: NoteText): Promise<string> {
    const id = await save(null, text);
    await changeNote(owner, note.id, (current) => sameLocalDraft(current, note)
      ? undefined : current);
    await refreshLocal();
    return id;
  }

  async function remove(id: string) {
    const controller = active.current;
    if (!controller) return false;
    const existing = (await readNotes(owner)).find((note) => note.id === id);
    if (existing?.pending) return false;
    const response = await utilityFetch(`/v1/notes/${encodeURIComponent(id)}`, {
      method: "DELETE", expectedUid: owner, signal: controller.signal,
    });
    if (!response?.ok && response?.status !== 404) return false;
    await changeNote(owner, id, (current) => current?.pending ? current : undefined);
    await refreshLocal();
    setRemote((items) => items.filter((item) => item.id !== id));
    return true;
  }

  return { local, remote, status, syncing, open, save, copyAndDiscard, remove, flush };
}
