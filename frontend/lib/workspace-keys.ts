// Keep pre-rename libraries in place. Copying whole PDFs can exhaust browser storage.
import { createStore, keys } from "idb-keyval";

export const historyKey = "anvyrith-history";
export const previousHistoryKey = "shodh-history";

export function readPreference(storage: Storage, key: string) {
  const current = storage.getItem(key);
  if (current !== null) return current;
  const previousKey = key.replace(/^anvyrith/, "shodh");
  const previous = storage.getItem(previousKey);
  if (previous !== null) {
    storage.setItem(key, previous);
    storage.removeItem(previousKey);
  }
  return previous;
}

async function openPapers() {
  const databases = await indexedDB.databases?.().catch(() => undefined);
  // Browsers without enumeration may already have a library under the old name.
  const legacy =
    !databases ||
    (!databases.some((db) => db.name === "anvyrith-papers") &&
      databases.some((db) => db.name === "shodh-papers"));
  return createStore(legacy ? "shodh-papers" : "anvyrith-papers", "pdf");
}

let library: ReturnType<typeof openPapers> | undefined;
export function papers() {
  return (library ??= openPapers());
}

let guestKey: string | undefined;
export async function guestHistoryKey() {
  if (guestKey) return guestKey;
  const names = await keys();
  guestKey =
    !names.includes(historyKey) && names.includes(previousHistoryKey)
      ? previousHistoryKey
      : historyKey;
  return guestKey;
}
