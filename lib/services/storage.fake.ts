// ─── Fake storage service — stores files in memory for tests ─────────────────

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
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

  async downloadToTempFile(key: string): Promise<string> {
    // In remote mode, the fake storage acts like real remote storage —
    // the file isn't on disk locally. Write the stored buffer to a temp file.
    const obj = this.store.get(key);
    if (!obj) throw new Error(`Key not found: ${key}`);

    const tmpPath = join(tmpdir(), `amet-fake-audio-${Date.now()}.wav`);
    await writeFile(tmpPath, obj.contents);
    return tmpPath;
  }

  async head(key: string): Promise<{ contentLength: number; contentType: string } | null> {
    const obj = this.store.get(key);
    if (!obj) return null;
    return { contentLength: obj.contents.length, contentType: obj.contentType };
  }

  /** Direct access for tests — bypass pre-signed URLs. */
  get(key: string): Buffer | undefined {
    return this.store.get(key)?.contents;
  }

  has(key: string): boolean {
    return this.store.has(key);
  }
}
