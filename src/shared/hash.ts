// Hashing and byte helpers: SHA-256 (quote and planned-body hashes), random preview tokens, UTF-8 length.
import { createHash, randomBytes } from 'node:crypto';

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** 43-char base64url token (32 random bytes) for preview tokens. */
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

export function utf8Length(text: string): number {
  return Buffer.byteLength(text, 'utf8');
}
