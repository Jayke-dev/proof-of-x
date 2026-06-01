/**
 * Canonical hash for proof-of-x v1.0 per spec §3.1–§3.2.
 *
 * Hash input:
 *   utf8(NFC(content)) || 0x7C || utf8(NFC(canonical_url)) || 0x7C || utf8(NFC(resource_id))
 *   (|| 0x7C || utf8(NFC(media_commitment)))?
 *
 * Output: SHA-256 digest as a 64-char lowercase hex string.
 */

export interface HashInput {
  /** The content being attested (post body, article HTML, transaction memo, etc). */
  content: string
  /** The canonical URL the content resolves at — may be empty string. */
  canonicalUrl: string
  /** A stable identifier (platform post ID, slug, transaction ID) — may be empty string. */
  resourceId: string
  /**
   * Optional commitment to attached media (CIDs, content-addressed hashes).
   * When omitted, NO trailing separator is included.
   */
  mediaCommitment?: string
}

const SEPARATOR = new Uint8Array([0x7c])

function concat(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0
  for (const p of parts) total += p.length
  const out = new Uint8Array(new ArrayBuffer(total))
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.length
  }
  return out
}

function toHex(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i++) {
    s += (bytes[i] as number).toString(16).padStart(2, '0')
  }
  return s
}

export async function hashContent(input: HashInput): Promise<string> {
  const encoder = new TextEncoder()
  const parts: Uint8Array[] = [
    encoder.encode(input.content.normalize('NFC')),
    SEPARATOR,
    encoder.encode(input.canonicalUrl.normalize('NFC')),
    SEPARATOR,
    encoder.encode(input.resourceId.normalize('NFC')),
  ]
  if (input.mediaCommitment !== undefined) {
    parts.push(SEPARATOR)
    parts.push(encoder.encode(input.mediaCommitment.normalize('NFC')))
  }

  const combined = concat(parts)
  const digest = await crypto.subtle.digest('SHA-256', combined)
  return toHex(new Uint8Array(digest))
}
