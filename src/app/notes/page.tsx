"use client";

import { useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import { Plus, StickyNote } from "lucide-react";
import { auth } from "@/lib/firebase/auth";
import { useOfflineNotes } from "@/lib/notes/useOfflineNotes";
import { Button, EmptyState, Input, PageHeader, PageShell, Textarea } from "@/components/ui";

export default function NotesPage() {
  const owner = auth.currentUser?.uid;
  if (!owner) return null;
  return <NotesWorkspace key={owner} owner={owner} />;
}

function NotesWorkspace({ owner }: { owner: string }) {
  const notes = useOfflineNotes(owner);
  const [selected, setSelected] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [preview, setPreview] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const opening = useRef(0);
  const current = notes.local.find((note) => note.id === selected);
  const list = new Map(notes.remote.map((note) => [note.id, { title: note.title, badge: "" }]));
  for (const note of notes.local) {
    list.set(note.id, {
      title: note.title,
      badge: note.problem ? "Needs attention" : note.pending ? "On this device · pending" : "Available offline",
    });
  }

  function newNote() {
    setEditing(true);
    opening.current++;
    setSelected(null);
    setTitle("");
    setBody("");
    setPreview(false);
    setStatus("");
  }

  async function openNote(id: string, useServer = false) {
    const request = ++opening.current;
    setBusy(true);
    try {
      const note = await notes.open(id, useServer);
      if (request !== opening.current) return;
      if (!note) {
        if (useServer) newNote();
        setStatus(useServer ? "This note was deleted on the server." : "This note hasn’t been saved on this device.");
        return;
      }
      setEditing(true);
      setSelected(id);
      setTitle(note.title);
      setBody(note.body);
      setPreview(false);
      setStatus("");
    } catch {
      if (request === opening.current) setStatus("Couldn’t open this note.");
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    if (new TextEncoder().encode(body.trim()).byteLength > 100_000) {
      setStatus("This note exceeds 100 KB. Split it into smaller notes to sync.");
      return;
    }
    setBusy(true);
    try {
      const id = await notes.save(selected, { title, body });
      setSelected(id);
      setStatus("Saved on this device.");
    } catch {
      setStatus("Couldn’t save on this device. Keep the editor open and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function saveCopy() {
    if (!current) return;
    setBusy(true);
    try {
      const id = await notes.copyAndDiscard(current, { title, body });
      setSelected(id);
      setStatus("Saved as a new note on this device.");
    } catch {
      setStatus("Couldn’t save the copy. Your draft is still open.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!selected || !window.confirm("Delete this note from your account?")) return;
    setBusy(true);
    try {
      if (await notes.remove(selected)) newNote();
      else setStatus("Deletion needs a connection and a fully synced note.");
    } catch {
      setStatus("Couldn’t confirm deletion. Reconnect and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Notes"
        description="Save private Markdown notes on this device. Pending changes sync when the server is reachable."
        actions={<Button onClick={newNote} disabled={busy}><Plus className="h-4 w-4" /> New note</Button>}
      />
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div className={editing ? "hidden lg:block" : ""}>
          {list.size === 0 ? (
            <EmptyState icon={<StickyNote className="h-5 w-5" />} title="No notes on this device" />
          ) : (
            <ul className="space-y-1" aria-label="Your notes">
              {[...list].map(([id, note]) => (
                <li key={id}>
                  <button type="button" disabled={busy} aria-pressed={id === selected}
                    onClick={() => void openNote(id)}
                    className="min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-surface aria-pressed:bg-surface"
                  >
                    <span className="block font-medium">{note.title}</span>
                    {note.badge && <span className="block text-xs text-muted">{note.badge}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <form onSubmit={(event) => void save(event)} className={`min-w-0 space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6 ${editing ? "" : "hidden lg:block"}`}>
          <Button type="button" variant="ghost" className="lg:hidden" onClick={() => setEditing(false)}>Back to notes</Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant={preview ? "secondary" : "primary"} onClick={() => setPreview(false)}>Edit</Button>
            <Button type="button" size="sm" variant={preview ? "primary" : "secondary"} onClick={() => setPreview(true)}>Preview</Button>
            {selected && !current?.pending && (
              <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => void remove()}>Delete</Button>
            )}
          </div>
          {current?.problem && (
            <div className="space-y-2 rounded-lg border border-border bg-card p-3 text-sm" role="alert">
              <p>{current.problem === "deleted" ? "The server note was deleted." : current.problem === "rejected"
                ? "The server refused this change. Your draft is still on this device."
                : "The server has a different version. Your draft is still on this device."}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="secondary" disabled={busy || !body.trim()} onClick={() => void saveCopy()}>Save as new note</Button>
                <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => {
                  if (selected && window.confirm("Replace this device’s draft with the server version?")) void openNote(selected, true);
                }}>Use server version</Button>
              </div>
            </div>
          )}
          <label className="block space-y-1 text-sm"><span>Title</span>
            <Input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} />
          </label>
          {preview ? (
            <div className="prose prose-sm min-h-48 max-w-none rounded-xl border border-border bg-surface p-4">
              <ReactMarkdown>{body || "_Empty note._"}</ReactMarkdown>
            </div>
          ) : (
            <label className="block space-y-1 text-sm"><span>Note</span>
              <Textarea value={body} onChange={(event) => setBody(event.target.value)} className="min-h-72 leading-relaxed" maxLength={100_000} />
            </label>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={busy || !body.trim()}>Save note</Button>
            {current?.pending && !current.problem && (
              <Button type="button" variant="secondary" disabled={notes.syncing} onClick={() => void notes.flush()}>Sync now</Button>
            )}
          </div>
          <p className="text-sm text-muted" role="status">
            {current?.pending && !current.problem ? (notes.syncing ? "Syncing…" : "Saved on this device. Waiting to sync.") :
              current && !current.problem ? "Synced and available offline." : status || notes.status}
          </p>
        </form>
      </div>
    </PageShell>
  );
}
