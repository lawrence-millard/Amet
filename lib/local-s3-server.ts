// ─── Local S3-compatible storage server for development ────────────────────
//
// Listens on port 9090. Supports PUT (upload) and DELETE. Used for local
// development when R2/MinIO is not available. Same S3 pre-signed URL flow.
//
// Start:  node --experimental-strip-types lib/local-s3-server.ts
// Then set: R2_ACCOUNT_ID=local R2_ACCESS_KEY_ID=local
//           R2_SECRET_ACCESS_KEY=local R2_BUCKET=amet-local
//           R2_ENDPOINT=http://localhost:9090

import { createServer, IncomingMessage, ServerResponse } from "node:http";
import { writeFile, mkdir, unlink, access, constants } from "node:fs/promises";
import { join, dirname } from "node:path";
import { randomUUID } from "node:crypto";

const PORT = parseInt(process.env.S3_PORT ?? "9090", 10);
const DATA_DIR = join(process.cwd(), ".local-s3");

const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  try {
    await handleRequest(req, res);
  } catch (err) {
    console.error("S3 server error:", err);
    res.writeHead(500);
    res.end("Internal server error");
  }
});

async function handleRequest(req: IncomingMessage, res: ServerResponse) {
  // Parse path: /{bucket}/{key}
  const url = new URL(req.url!, `http://localhost:${PORT}`);
  const pathParts = url.pathname.slice(1).split("/");
  const bucket = pathParts[0];
  const key = pathParts.slice(1).join("/");

  if (!bucket || !key) {
    res.writeHead(400);
    res.end("Bad request: bucket and key required");
    return;
  }

  const filePath = join(DATA_DIR, bucket, key);

  switch (req.method) {
    case "PUT": {
      await mkdir(dirname(filePath), { recursive: true });
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(Buffer.from(chunk));
      }
      await writeFile(filePath, Buffer.concat(chunks));
      res.writeHead(200, { "ETag": `"${randomUUID()}"` });
      res.end();
      break;
    }

    case "DELETE": {
      try {
        await unlink(filePath);
        res.writeHead(204);
        res.end();
      } catch {
        res.writeHead(204); // Already deleted or never existed
        res.end();
      }
      break;
    }

    case "HEAD": {
      try {
        await access(filePath, constants.R_OK);
        res.writeHead(200);
      } catch {
        res.writeHead(404);
      }
      res.end();
      break;
    }

    case "GET": {
      // For pre-signed download URLs (not used in MVP but helps debugging)
      try {
        const { readFile } = await import("node:fs/promises");
        const data = await readFile(filePath);
        res.writeHead(200, { "Content-Type": "application/octet-stream" });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end("Not found");
      }
      break;
    }

    default: {
      res.writeHead(405);
      res.end("Method not allowed");
    }
  }
}

server.listen(PORT, () => {
  console.log(`Local S3 server listening on http://localhost:${PORT}`);
  console.log(`Data directory: ${DATA_DIR}`);
});
