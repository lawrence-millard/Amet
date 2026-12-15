// ─── Cloudflare R2 storage via S3-compatible API ────────────────────────────

import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { StorageService } from "./types";

const UPLOAD_EXPIRY_SECONDS = 300; // 5 minutes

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
    // Return the key for now — in production this would generate a pre-signed
    // download URL, but for the MVP we serve audio through the API.
    return key;
  }
}
