// Audio never leaves this browser. IndexedDB persists files without putting them in Git.
export function openMusicDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let blocked = false;
    const request = indexedDB.open("song-oclock-audio", 2);
    request.onupgradeneeded = () => {
      for (const name of ["files", "settings", "catalog"]) {
        if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
      }
    };
    request.onsuccess = () => { if (blocked) request.result.close(); else resolve(request.result); };
    request.onerror = () => reject(request.error);
    request.onblocked = () => { blocked = true; reject(new Error("Close other music clock tabs to upgrade local storage.")); };
  });
}
export async function storeAudio(id: string, file: File | null) {
  const db = await openMusicDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("files", "readwrite");
      const store = tx.objectStore("files");
      if (file) store.put(file, id); else store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
export async function readAudio(id: string): Promise<File | undefined> {
  const db = await openMusicDatabase();
  try {
    return await new Promise<File | undefined>((resolve, reject) => {
      const request = db.transaction("files").objectStore("files").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
