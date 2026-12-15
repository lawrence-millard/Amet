// ─── Cloudflare R2 storage via S3-compatible API ────────────────────────────

import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { writeFile, access, constants } from "node:fs/promises";
import { extname, join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import type { StorageService } from "./types";

const UPLOAD_EXPIRY_SECONDS = 300; // 5 minutes
const DOWNLOAD_EXPIRY_SECONDS = 3600; // 1 hour

function createS3Client(): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("Missing R2 credentials: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY");
  }

  return new S3Client({
    region: "auto",
    endpoint:
      process.env.R2_ENDPOINT ??
      `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: !!process.env.R2_ENDPOINT,
  });
}

let _client: S3Client | null = null;
function client(): S3Client {
  if (!_client) _client = createS3Client();
  return _client;
}

/**
 * Local dev keeps an object mirror under .local-s3 (docker compose + MinIO, or
 * the filesystem fallback). Serverless deployments have a read-only working
 * directory and must never assume such a mirror exists, so the checks are
 * skipped there: R2 is the only source of truth.
 */
function hasLocalMirror(): boolean {
  return !process.env.VERCEL && process.env.NODE_ENV !== "production";
}

function localMirrorPath(key: string): string {
  return join(process.cwd(), ".local-s3", bucket(), key);
}

function bucket(): string {
  const bucket = process.env.R2_BUCKET;
  if (!bucket) throw new Error("R2_BUCKET is not set");
  return bucket;
}

export class R2StorageService implements StorageService {
  async presignedUploadUrl(key: string, contentType: string): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      ContentType: contentType,
    });
    return getSignedUrl(client(), command, {
      expiresIn: UPLOAD_EXPIRY_SECONDS,
    });
  }

  async delete(key: string): Promise<void> {
    await client().send(
      new DeleteObjectCommand({ Bucket: bucket(), Key: key }),
    );
  }

  async presignedDownloadUrl(key: string): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: bucket(),
      Key: key,
    });
    return getSignedUrl(client(), command, {
      expiresIn: DOWNLOAD_EXPIRY_SECONDS,
    });
  }

  async head(key: string): Promise<{ contentLength: number; contentType: string } | null> {
    try {
      const response = await client().send(
        new HeadObjectCommand({ Bucket: bucket(), Key: key }),
      );
      const length = response.ContentLength;
      // If the S3-compatible server (e.g. local dev) returns no Content-Length,
      // try the filesystem fallback rather than reporting zero.
      if ((length == null || length === 0) && hasLocalMirror()) {
        const localPath = localMirrorPath(key);
        try {
          const { stat } = await import("node:fs/promises");
          const s = await stat(localPath);
          return { contentLength: s.size, contentType: response.ContentType ?? "application/octet-stream" };
        } catch {
          // Filesystem fallback also failed — return what we have
          return { contentLength: 0, contentType: response.ContentType ?? "application/octet-stream" };
        }
      }
      return {
        contentLength: length ?? 0,
        contentType: response.ContentType ?? "application/octet-stream",
      };
    } catch (err: unknown) {
      const code = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
      if (code === 404 || code === 403) return null;
      if (!hasLocalMirror()) throw err;
      // For local S3, fall back to filesystem check
      const localPath = localMirrorPath(key);
      try {
        const { stat } = await import("node:fs/promises");
        const s = await stat(localPath);
        return { contentLength: s.size, contentType: "application/octet-stream" };
      } catch {
        throw err;
      }
    }
  }

  async downloadToTempFile(key: string): Promise<string> {
    // Try local-S3 path first (local dev avoids network round-trip)
    const bucketName = bucket();

    if (hasLocalMirror()) {
      const localPath = localMirrorPath(key);
      try {
        await access(localPath, constants.R_OK);
        return localPath;
      } catch {
        // Not local — download from S3
      }
    }

    // Download via the S3 client
    const response = await client().send(
      new GetObjectCommand({ Bucket: bucketName, Key: key }),
    );

    if (!response.Body) {
      throw new Error(`Empty body for key: ${key}`);
    }

    const chunks: Uint8Array[] = [];
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
    }
    const buf = Buffer.concat(chunks);

    // /tmp is the one writable path in a serverless function, and it lasts only
    // for this invocation. Keep the original extension: the transcriber picks
    // the format from it.
    const extension = extname(key).toLowerCase() || ".wav";
    const tmpPath = join(tmpdir(), `amet-audio-${randomUUID()}${extension}`);
    await writeFile(tmpPath, buf);
    return tmpPath;
  }
}
