import type { DocumentRecord } from "@/types/document";

export const DEFAULT_WORKSPACE_ID = "ws-acme-corp";

export interface DocumentRepository {
  list(workspaceId: string): Promise<DocumentRecord[]>;
  getById(id: string): Promise<DocumentRecord | null>;
  save(document: DocumentRecord): Promise<void>;
  saveAll(documents: DocumentRecord[]): Promise<void>;
  delete(id: string): Promise<void>;
  clearWorkspace(workspaceId: string): Promise<void>;
}

const DB_NAME = "ledgerlens_storage_v1";
const DB_VERSION = 1;
const STORE_NAME = "documents";
const LOCAL_STORAGE_PREFIX = "ledgerlens_docs_v1:";

/**
 * Browser persistence adapter backed by IndexedDB (for large PDF/image previews)
 * with automatic localStorage fallback. Implements the async DocumentRepository
 * contract so switching to PostgreSQL or Supabase requires zero UI changes.
 */
export class BrowserDocumentRepository implements DocumentRepository {
  private memoryFallback = new Map<string, DocumentRecord>();

  async list(workspaceId: string): Promise<DocumentRecord[]> {
    try {
      const db = await this.openDatabase();
      if (!db) {
        return this.listFromLocalStorage(workspaceId);
      }
      return await new Promise<DocumentRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const index = store.index("workspaceId");
        const request = index.getAll(workspaceId);
        request.onsuccess = () => {
          const rows = (request.result as DocumentRecord[]) ?? [];
          rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          resolve(rows);
        };
        request.onerror = () => reject(request.error);
      });
    } catch {
      return this.listFromLocalStorage(workspaceId);
    }
  }

  async getById(id: string): Promise<DocumentRecord | null> {
    try {
      const db = await this.openDatabase();
      if (!db) {
        return this.memoryFallback.get(id) ?? null;
      }
      return await new Promise<DocumentRecord | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const request = store.get(id);
        request.onsuccess = () => resolve((request.result as DocumentRecord) ?? null);
        request.onerror = () => reject(request.error);
      });
    } catch {
      return this.memoryFallback.get(id) ?? null;
    }
  }

  async save(document: DocumentRecord): Promise<void> {
    this.memoryFallback.set(document.id, document);
    try {
      const db = await this.openDatabase();
      if (!db) {
        this.saveToLocalStorage(document.workspaceId, [document], false);
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        store.put(document);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      this.saveToLocalStorage(document.workspaceId, [document], false);
    }
  }

  async saveAll(documents: DocumentRecord[]): Promise<void> {
    for (const doc of documents) {
      this.memoryFallback.set(doc.id, doc);
    }
    try {
      const db = await this.openDatabase();
      if (!db) {
        if (documents[0]) {
          this.saveToLocalStorage(documents[0].workspaceId, documents, false);
        }
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        for (const doc of documents) {
          store.put(doc);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      if (documents[0]) {
        this.saveToLocalStorage(documents[0].workspaceId, documents, false);
      }
    }
  }

  async delete(id: string): Promise<void> {
    this.memoryFallback.delete(id);
    try {
      const db = await this.openDatabase();
      if (!db) {
        this.deleteFromLocalStorage(id);
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      this.deleteFromLocalStorage(id);
    }
  }

  async clearWorkspace(workspaceId: string): Promise<void> {
    for (const [id, doc] of this.memoryFallback.entries()) {
      if (doc.workspaceId === workspaceId) {
        this.memoryFallback.delete(id);
      }
    }
    try {
      const existing = await this.list(workspaceId);
      const db = await this.openDatabase();
      if (!db) {
        if (typeof window !== "undefined") {
          window.localStorage.removeItem(`${LOCAL_STORAGE_PREFIX}${workspaceId}`);
        }
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        for (const doc of existing) {
          store.delete(doc.id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(`${LOCAL_STORAGE_PREFIX}${workspaceId}`);
      }
    }
  }

  private openDatabase(): Promise<IDBDatabase | null> {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      try {
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
            store.createIndex("workspaceId", "workspaceId", { unique: false });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  private listFromLocalStorage(workspaceId: string): DocumentRecord[] {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${workspaceId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as DocumentRecord[];
      return parsed.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch {
      return [];
    }
  }

  private saveToLocalStorage(
    workspaceId: string,
    incoming: DocumentRecord[],
    replace: boolean
  ): void {
    if (typeof window === "undefined") return;
    try {
      const current = replace ? [] : this.listFromLocalStorage(workspaceId);
      const map = new Map(current.map((d) => [d.id, d]));
      for (const doc of incoming) {
        map.set(doc.id, doc);
      }
      window.localStorage.setItem(
        `${LOCAL_STORAGE_PREFIX}${workspaceId}`,
        JSON.stringify(Array.from(map.values()))
      );
    } catch {
      // Storage quota exceeded; memoryFallback remains active
    }
  }

  private deleteFromLocalStorage(id: string): void {
    if (typeof window === "undefined") return;
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key || !key.startsWith(LOCAL_STORAGE_PREFIX)) continue;
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        const docs = JSON.parse(raw) as DocumentRecord[];
        const filtered = docs.filter((d) => d.id !== id);
        if (filtered.length !== docs.length) {
          window.localStorage.setItem(key, JSON.stringify(filtered));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
}

export const documentRepository: DocumentRepository = new BrowserDocumentRepository();
