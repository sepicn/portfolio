import { createHmac } from "node:crypto";
import { createChallenge, randomInt, verifySolution } from "altcha-lib";
import { deriveKey } from "altcha-lib/algorithms/pbkdf2";
import { z } from "zod";

const algorithm = "PBKDF2/SHA-256";
const cost = 2000;
const lifetime = 5 * 60;

// Keep the signing keys on the server and separate them by purpose. A dedicated
// secret can be rotated independently of the mail provider's server credential.
function keys() {
  const root = process.env.ALTCHA_SECRET || process.env.RESEND_API_KEY;
  if (!root) throw new Error("Contact form unavailable");
  const derive = (purpose: string) =>
    createHmac("sha256", root)
      .update("sepic.me/contact/v1/" + purpose)
      .digest("hex");
  return {
    hmacSignatureSecret: derive("challenge"),
    hmacKeySignatureSecret: derive("solution"),
  };
}

export async function contactChallenge() {
  return createChallenge({
    ...keys(),
    algorithm,
    deriveKey,
    cost,
    counter: randomInt(800, 1600),
    expiresAt: new Date(Date.now() + lifetime * 1000),
  });
}

const hex = z
  .string()
  .regex(/^[a-f0-9]+$/i)
  .max(128);
const payload = z.object({
  challenge: z.object({
    signature: hex,
    parameters: z
      .object({
        algorithm: z.literal(algorithm),
        cost: z.literal(cost),
        expiresAt: z.number().int(),
        nonce: hex,
        salt: hex,
        keyLength: z.literal(32),
        keyPrefix: hex,
        keySignature: hex,
      })
      .passthrough(),
  }),
  solution: z.object({ counter: z.number().int().min(0).max(1600), derivedKey: hex }),
});

export async function verifiedChallenge(token: string) {
  if (!token || token.length > 4096) return null;
  try {
    const decoded = JSON.parse(Buffer.from(token, "base64").toString("utf8"));
    const parsed = payload.safeParse(decoded);
    if (!parsed.success) return null;
    const expires = parsed.data.challenge.parameters.expiresAt;
    const now = Math.floor(Date.now() / 1000);
    if (expires <= now || expires > now + lifetime + 15) return null;
    const result = await verifySolution({
      ...keys(),
      deriveKey,
      challenge: decoded.challenge,
      solution: parsed.data.solution,
    });
    return result.verified ? parsed.data.challenge.signature : null;
  } catch {
    return null;
  }
}
