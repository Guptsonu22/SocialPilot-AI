import crypto from 'crypto';
import { CanonicalPostHashInput, buildCanonicalPostContentString } from '@socialpilot/shared';

export function computePostContentHash(input: CanonicalPostHashInput): string {
  return crypto
    .createHash('sha256')
    .update(buildCanonicalPostContentString(input))
    .digest('hex');
}
