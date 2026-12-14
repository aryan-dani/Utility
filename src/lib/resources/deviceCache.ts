import { openDB } from "idb";

const MiB = 1024 * 1024;
const limits = { ranges: 100, previews: 50, text: 50, catalog: 12 };
type Bucket = keyof typeof limits;
type Entry = { key: string; bucket: Bucket; size: number; accessed: number };

function openDeviceCache() {
  return openDB("utility-public-material", 1, {
    upgrade(db) {
      db.createObjectStore("payload");
      db.createObjectStore("metadata", { keyPath: "key" }).createIndex("bucket", "bucket");
    },
  });
}

let connection: ReturnType<typeof openDeviceCache> | undefined;
function database() {
  return connection ??= openDeviceCache();
}

const quota = typeof navigator !== "undefined" && navigator.storage?.estimate
  ? navigator.storage.estimate().then(({ quota }) => quota).catch(() => undefined)
  : undefined;

export async function readMaterial<T>(key: string): Promise<T | undefined> {
  try {
    const db = await database();
    const tx = db.transaction(["payload", "metadata"], "readwrite");
    const entry: Entry | undefined = await tx.objectStore("metadata").get(key);
    if (!entry) return;
    const value = await tx.objectStore("payload").get(key);
    await tx.objectStore("metadata").put({ ...entry, accessed: Date.now() });
    await tx.done;
    return value;
  } catch {
    return undefined;
  }
}

export async function storeMaterial(bucket: Bucket, key: string, data: Uint8Array | string | Blob) {
  try {
    // pdf.js transfers its arrays to a worker. Keep an independent copy.
    const value = data instanceof Uint8Array ? data.slice() : data;
    const size = typeof value === "string" ? value.length * 2 : value instanceof Blob ? value.size : value.byteLength;
    const capacity = await quota;
    const limit = limits[bucket] * MiB * Math.min(1, (capacity ?? Infinity) / (2048 * MiB));
    if (!size || size > limit) return;
    const db = await database();
    const tx = db.transaction(["metadata", "payload"], "readwrite");
    const metadata = tx.objectStore("metadata");
    const payload = tx.objectStore("payload");
    const entries: Entry[] = await metadata.index("bucket").getAll(bucket);
    const others = entries.filter((entry) => entry.key !== key);
    let total = others.reduce((sum, entry) => sum + entry.size, size);
    for (const entry of others.sort((a,b) => a.accessed - b.accessed)) {
      if (total <= limit) break;
      await metadata.delete(entry.key);
      await payload.delete(entry.key);
      total -= entry.size;
    }
    await Promise.all([
      payload.put(value, key),
      metadata.put({ bucket, key, size, accessed: Date.now() }),
      tx.done,
    ]);
  } catch {
    // A blocked or full store must never interrupt an open document.
  }
}

export async function temporaryBytes(clear = false) {
  const db = await database();
  const tx = db.transaction(["metadata", "payload"], "readwrite");
  const entries: Entry[] = await tx.objectStore("metadata").getAll();
  let total = 0;
  for (const entry of entries) {
    if (entry.bucket === "catalog") continue;
    if (clear) {
      await tx.objectStore("metadata").delete(entry.key);
      await tx.objectStore("payload").delete(entry.key);
    } else total += entry.size;
  }
  await tx.done;
  return total;
}

export async function removeMaterial(key: string) {
  try {
    const db = await database();
    const tx = db.transaction(["metadata", "payload"], "readwrite");
    await Promise.all([tx.objectStore("metadata").delete(key), tx.objectStore("payload").delete(key), tx.done]);
  } catch { /* Storage unavailable. */ }
}
