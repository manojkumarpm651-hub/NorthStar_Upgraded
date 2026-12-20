const MAX_RATE_BUCKETS = 2000;

type RateBucket = {
  timestamps: number[];
};

const rateBuckets = new Map<string, RateBucket>();

export function getClientKey(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

export function checkRateLimit(
  request: Request,
  scope: "chat" | "tts",
  maxRequests: number,
  windowMs: number,
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const now = Date.now();
  const key = `${scope}:${getClientKey(request)}`;

  if (rateBuckets.size >= MAX_RATE_BUCKETS && !rateBuckets.has(key)) {
    // Prune expired buckets to bound memory usage
    for (const [k, b] of rateBuckets.entries()) {
      const recent = b.timestamps.filter((t) => now - t < windowMs);
      if (recent.length === 0) {
        rateBuckets.delete(k);
      } else {
        b.timestamps = recent;
      }
      if (rateBuckets.size < MAX_RATE_BUCKETS * 0.75) break;
    }
    if (rateBuckets.size >= MAX_RATE_BUCKETS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey) rateBuckets.delete(oldestKey);
    }
  }

  const bucket = rateBuckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    rateBuckets.set(key, bucket);
    return { allowed: false, retryAfterSec };
  }

  bucket.timestamps.push(now);
  rateBuckets.set(key, bucket);
  return { allowed: true };
}

export async function readJsonWithLimit(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, error: "Request payload too large." };
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return { ok: false, status: 400, error: "Could not read request body." };
  }

  const actualBytes = new TextEncoder().encode(rawText).byteLength;
  if (actualBytes > maxBytes) {
    return { ok: false, status: 413, error: "Request payload too large." };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON request body." };
  }
}

export function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  if (!headers.has("X-Content-Type-Options")) {
    headers.set("X-Content-Type-Options", "nosniff");
  }
  if (!headers.has("Referrer-Policy")) {
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/**
 * Strips delimiter tags and non-printable control characters from untrusted
 * context strings before wrapping them in explicit data tags for Gemini.
 */
export function sanitizePromptData(text: string): string {
  let cleaned = "";
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0 && code <= 8) ||
      code === 11 ||
      code === 12 ||
      (code >= 14 && code <= 31) ||
      code === 127
    ) {
      cleaned += " ";
    } else {
      cleaned += text[i];
    }
  }
  return cleaned.replace(/<\/?[a-zA-Z0-9_:-]+>/g, " ").trim();
}

export function wrapUntrustedBlock(tag: string, body: string): string {
  const clean = sanitizePromptData(body);
  if (!clean) return "";
  return `<${tag}>\n${clean}\n</${tag}>\n\n`;
}

export function resetRateLimiterForTests() {
  rateBuckets.clear();
}
