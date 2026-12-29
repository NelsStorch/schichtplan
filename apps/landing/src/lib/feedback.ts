import type { FeedbackType } from '@schichtplan/shared';

export interface FeedbackDraft {
  type: FeedbackType;
  message: string;
  location: string;
  email: string;
  website: string;
}

/**
 * Feedback als base64url-kodiertes JSON (UTF-8). Die WAF vor der Domain blockiert rohes HTML und Code in
 * Anfragen, und genau das kann in einer Fehlermeldung stehen (Gegenstück: routes/feedback.ts im Backend).
 */
export function encodeFeedback(draft: FeedbackDraft): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(JSON.stringify(draft))) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
