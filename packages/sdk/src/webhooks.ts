function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

/**
 * Verifies AngkorGate's `X-AngkorGate-Signature` header (`sha256=<hex>`)
 * against the raw webhook request body using constant-time Web Crypto HMAC-SHA256.
 */
export async function verifyWebhookSignature(
  rawBody: string | Uint8Array,
  signatureHeader: string | undefined | null,
  secret: string
): Promise<boolean> {
  if (!signatureHeader || !secret) return false;
  const normalized = signatureHeader.trim();
  if (!normalized.startsWith("sha256=")) return false;
  const hex = normalized.slice(7);
  const sigBytes = hexToBytes(hex);
  if (!sigBytes) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const payloadBytes =
    typeof rawBody === "string" ? encoder.encode(rawBody) : rawBody;
  return crypto.subtle.verify(
    "HMAC",
    key,
    sigBytes as BufferSource,
    payloadBytes as BufferSource
  );
}
