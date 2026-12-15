// ─── Fake storage service — stores files in memory for tests ─────────────────

import type { StorageService } from "./types";

export class FakeStorageService implements StorageService {
  private store = new Map<string, { contents: Buffer; contentType: string }>();

  async presignedUploadUrl(key: string, contentType: string): Promise<string> {
    // Return a token the fake client can use.
    return `fake-upload://${key}?type=${encodeURIComponent(contentType)}`;
  }

  async put(key: string, contents: Buffer, contentType: string): Promise<void> {
    this.store.set(key, { contents, contentType });
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  async presignedDownloadUrl(key: string): Promise<string> {
    if (!this.store.has(key)) throw new Error(`Key not found: ${key}`);
    return `fake-download://${key}`;
  }

  /** Direct access for tests — bypass pre-signed URLs. */
  get(key: string): Buffer | undefined {
    return this.store.get(key)?.contents;
  }

  has(key: string): boolean {
    return this.store.has(key);
  }
}
