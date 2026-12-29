'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  FEEDBACK_LOCATION_MAX,
  FEEDBACK_MESSAGE_MAX,
  isPlaceholderEmail,
  type FeedbackType,
  type UserDto,
} from '@schichtplan/shared';
import { Button, Callout, Card, Field, Input, Textarea, cn } from '@schichtplan/ui';
import { Link } from '@/i18n/navigation';
import { encodeFeedback } from '@/lib/feedback';

const TYPES: FeedbackType[] = ['BUG', 'IDEA', 'PRAISE', 'QUESTION'];

export function FeedbackForm() {
  const t = useTranslations('landing.feedback');
  const [type, setType] = useState<FeedbackType>('IDEA');
  const [message, setMessage] = useState('');
  const [location, setLocation] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  const emailTouched = useRef(false);
  const doneRef = useRef<HTMLHeadingElement>(null);

  // Angemeldet: Adresse vorschlagen. Wer sie entfernt, schickt das Feedback ohne Kontobezug.
  useEffect(() => {
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<UserDto>) : null))
      .then((me) => {
        if (!me) return;
        setSignedIn(true);
        if (me.email && !isPlaceholderEmail(me.email) && !emailTouched.current) setEmail(me.email);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (state === 'sent') doneRef.current?.focus();
  }, [state]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (state === 'sending') return;
    if (message.trim().length < 3) {
      setError(t('tooShort'));
      return;
    }
    setState('sending');
    setError(null);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: encodeFeedback({ type, message, location, email, website }) }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error || t('error'));
        setState('idle');
        return;
      }
      setState('sent');
    } catch {
      setError(t('error'));
      setState('idle');
    }
  };

  if (state === 'sent') {
    return (
      <Card className="mt-8 p-6 text-center sm:p-8">
        <CircleCheck className="mx-auto size-10 text-accent" aria-hidden />
        <h2 ref={doneRef} tabIndex={-1} className="mt-4 font-display text-xl font-bold text-fg outline-none">
          {t('sentTitle')}
        </h2>
        <p className="mt-2 text-[15px] text-fg-muted">{email.trim() ? t('sentReply') : t('sentAnonymous')}</p>
        <Button
          variant="secondary"
          className="mt-6"
          onClick={() => {
            setMessage('');
            setLocation('');
            setState('idle');
          }}
        >
          {t('another')}
        </Button>
      </Card>
    );
  }

  return (
    <Card className="mt-8 p-5 sm:p-7">
      <form onSubmit={submit} className="space-y-6">
        <fieldset className="border-0 p-0">
          <legend className="mb-2 text-[13px] font-semibold text-fg">{t('typeLabel')}</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TYPES.map((value) => (
              <label
                key={value}
                className={cn(
                  'flex h-11 cursor-pointer items-center justify-center rounded-full border px-3 text-sm font-semibold transition-colors',
                  'has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-accent/30',
                  type === value
                    ? 'border-fg bg-fg text-canvas'
                    : 'border-line bg-surface text-fg-muted hover:border-line-strong hover:text-fg'
                )}
              >
                <input
                  type="radio"
                  name="type"
                  value={value}
                  checked={type === value}
                  onChange={() => setType(value)}
                  className="sr-only"
                />
                {t(`type.${value}`)}
              </label>
            ))}
          </div>
        </fieldset>

        <Field label={t('messageLabel')} required>
          <Textarea
            value={message}
            rows={6}
            maxLength={FEEDBACK_MESSAGE_MAX}
            onChange={(e) => setMessage(e.target.value)}
          />
        </Field>

        {type === 'BUG' && (
          <Field label={t('locationLabel')} hint={t('locationHint')}>
            <Input value={location} maxLength={FEEDBACK_LOCATION_MAX} onChange={(e) => setLocation(e.target.value)} />
          </Field>
        )}

        <Field label={t('emailLabel')} hint={signedIn ? t('emailHintSignedIn') : t('emailHint')}>
          <Input
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(e) => {
              emailTouched.current = true;
              setEmail(e.target.value);
            }}
          />
        </Field>

        {/* Unsichtbares Feld gegen Bots, Menschen lassen es leer */}
        <div aria-hidden className="absolute -left-[9999px] size-px overflow-hidden">
          <label>
            Website
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </label>
        </div>

        {error && (
          <div role="alert">
            <Callout tone="danger">{error}</Callout>
          </div>
        )}

        <div className="space-y-4">
          <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={state === 'sending'}>
            {state === 'sending' ? t('sending') : t('submit')}
          </Button>
          <p className="text-xs leading-relaxed text-fg-subtle">
            {t.rich('privacy', {
              link: (chunks) => (
                <Link href="/datenschutz" className="underline underline-offset-2 hover:text-fg">
                  {chunks}
                </Link>
              ),
            })}
          </p>
        </div>
      </form>
    </Card>
  );
}
