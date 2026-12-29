import { describe, expect, it } from 'vitest';
import { encodeFeedback } from './feedback';

describe('encodeFeedback', () => {
  it('kodiert Umlaute, Emojis und HTML verlustfrei und ohne auffällige Zeichen', () => {
    const draft = {
      type: 'BUG' as const,
      message: 'Grösse «<script>alert(1)</script>» 🔥',
      location: '',
      email: '',
      website: '',
    };
    const encoded = encodeFeedback(draft);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))).toEqual(draft);
  });
});
