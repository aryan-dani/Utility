export type NoteText = { title: string; body: string };
export type NoteOperation = NoteText & { operationId: string; baseRevision: number | null };
export type NoteProblem = "conflict" | "deleted" | "rejected";
export type LocalNote = NoteText & {
  owner: string;
  id: string;
  revision: number | null;
  pending: NoteOperation | null;
  problem?: NoteProblem;
};

export function queueNote(current: LocalNote, text: NoteText, operationId: string): LocalNote {
  const title = text.title.trim() || "Note";
  const body = text.body.trim();
  return {
    ...current,
    title,
    body,
    problem: current.problem === "rejected" ? undefined : current.problem,
    pending: current.pending && current.problem !== "rejected"
      ? current.pending
      : { title, body, operationId, baseRevision: current.revision },
  };
}

export function settleNote(
  current: LocalNote,
  operationId: string,
  revision: number,
  nextOperationId: string,
): LocalNote {
  if (current.pending?.operationId !== operationId) return current;
  const unchanged = current.title === current.pending.title && current.body === current.pending.body;
  return {
    ...current,
    revision,
    problem: undefined,
    pending: unchanged ? null : {
      title: current.title,
      body: current.body,
      operationId: nextOperationId,
      baseRevision: revision,
    },
  };
}

const STORE = "notes";
let openDatabase: Promise<IDBDatabase> | undefined;

function database() {
  if (openDatabase) return openDatabase;
  openDatabase = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("utility-private-drafts", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: ["owner", "id"] });
      store.createIndex("owner", "owner");
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        openDatabase = undefined;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("Device storage is unavailable"));
  }).catch((error) => {
    openDatabase = undefined;
    throw error;
  });
  return openDatabase;
}

export async function readNotes(owner: string): Promise<LocalNote[]> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).index("owner").getAll(owner);
    request.onsuccess = () => resolve(request.result as LocalNote[]);
    request.onerror = () => reject(request.error);
  });
}

// Read, compare and write within one transaction so tabs cannot clear each
// other's pending operation. Resolve only after IndexedDB commits.
export async function changeNote(
  owner: string,
  id: string,
  change: (current?: LocalNote) => LocalNote | undefined,
): Promise<void> {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite", { durability: "strict" });
    const store = tx.objectStore(STORE);
    const request = store.get([owner, id]);
    let changeError: unknown;
    request.onsuccess = () => {
      try {
        const current = request.result as LocalNote | undefined;
        const next = change(current);
        if (next === current) return;
        if (next) store.put({ ...next, owner, id });
        else store.delete([owner, id]);
      } catch (error) {
        changeError = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(changeError ?? tx.error ?? new Error("Could not save on this device"));
    tx.onerror = () => reject(tx.error ?? new Error("Could not save on this device"));
  });
}
