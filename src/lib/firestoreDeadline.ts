import {
  FIRESTORE_READ_TIMEOUT_MS,
  FIRESTORE_WRITE_TIMEOUT_MS,
  withDeadline,
} from "@/lib/deadline";

const READ = new Set(["get", "getAll"]);
const WRITE = new Set(["set", "update", "delete", "create", "add", "commit"]);
const CHAIN = new Set([
  "collection",
  "doc",
  "where",
  "orderBy",
  "limit",
  "limitToLast",
  "offset",
  "select",
  "startAt",
  "startAfter",
  "endAt",
  "endBefore",
  "batch",
  "collectionGroup",
  "count",
  "findNearest",
]);

/** Times out Firestore reads and writes. A timed-out write is not sent again. */
export function withFirestoreDeadlines<T extends object>(db: T): T {
  return wrap(db);
}

function wrap<T>(target: T): T {
  if (!target || typeof target !== "object") return target;
  return new Proxy(target as object, {
    get(obj, prop, receiver) {
      const value = Reflect.get(obj, prop, receiver);
      if (typeof value !== "function" || typeof prop !== "string") return value;
      return (...args: unknown[]) => {
        if (prop === "runTransaction") {
          const update = args[0];
          if (typeof update !== "function") return value.apply(obj, args);
          const pending = Promise.resolve(
            value.call(
              obj,
              (tx: object) => update(wrap(tx)),
              ...args.slice(1),
            ),
          );
          return withDeadline(pending, FIRESTORE_WRITE_TIMEOUT_MS, "write");
        }
        const result = value.apply(obj, args);
        if (READ.has(prop)) {
          return withDeadline(Promise.resolve(result), FIRESTORE_READ_TIMEOUT_MS, "read");
        }
        if (WRITE.has(prop)) {
          return withDeadline(Promise.resolve(result), FIRESTORE_WRITE_TIMEOUT_MS, "write");
        }
        if (CHAIN.has(prop)) return wrap(result);
        return result;
      };
    },
  }) as T;
}
