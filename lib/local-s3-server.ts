// ─── Local S3-compatible storage server for development ────────────────────
//
// Listens on port 9090. Supports PUT (upload), DELETE, GET, HEAD, OPTIONS.
// Used for local development when R2/MinIO is not available.

import { createServer, IncomingMessage, ServerResponse } from "node:http";
import { writeFile, mkdir, unlink } from "node:fs/promises";
import { join, dirname } from "node:path";
import { randomUUID } from "node:crypto";

const PORT = parseInt(process.env.S3_PORT ?? "9090", 10);
const DATA_DIR = join(process.cwd(), ".local-s3");

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, PUT, DELETE, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Amz-*",
    "Access-Control-Expose-Headers": "ETag",
  };
}

const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
  try {
    await handleRequest(req, res);
  } catch (err) {
    console.error("S3 server error:", err);
    res.writeHead(500, corsHeaders());
    res.end("Internal server error");
  }
});

async function handleRequest(req: IncomingMessage, res: ServerResponse) {
  // CORS preflight
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }

  // Parse path: /{bucket}/{key}
  const url = new URL(req.url!, `http://localhost:${PORT}`);
  const pathParts = url.pathname.slice(1).split("/");
  const bucket = pathParts[0];
  const key = pathParts.slice(1).join("/");

  if (!bucket || !key) {
    res.writeHead(400, corsHeaders());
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
      res.writeHead(200, { ...corsHeaders(), ETag: `"${randomUUID()}"` });
      res.end();
      break;
    }

    case "DELETE": {
      try {
        await unlink(filePath);
      } catch {
        // already gone
      }
      res.writeHead(204, corsHeaders());
      res.end();
      break;
    }

    case "HEAD": {
      try {
        const { stat } = await import("node:fs/promises");
        const s = await stat(filePath);
        res.writeHead(200, {
          ...corsHeaders(),
          "Content-Length": String(s.size),
          "Content-Type": "application/octet-stream",
        });
      } catch {
        res.writeHead(404, corsHeaders());
      }
      res.end();
      break;
    }

    case "GET": {
      try {
        const { readFile } = await import("node:fs/promises");
        const data = await readFile(filePath);
        res.writeHead(200, { ...corsHeaders(), "Content-Type": "application/octet-stream" });
        res.end(data);
      } catch {
        res.writeHead(404, corsHeaders());
        res.end("Not found");
      }
      break;
    }

    default: {
      res.writeHead(405, corsHeaders());
      res.end("Method not allowed");
    }
  }
}

server.listen(PORT, () => {
  console.log(`Local S3 server listening on http://localhost:${PORT}`);
  console.log(`Data directory: ${DATA_DIR}`);
});
