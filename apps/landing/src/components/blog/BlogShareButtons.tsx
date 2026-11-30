'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, Mail, MessageCircle, Share2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { buttonClasses, cn } from '@schichtplan/ui';

interface BlogShareButtonsProps {
  url: string;
  title: string;
  className?: string;
}

export function BlogShareButtons({ url, title, className }: BlogShareButtonsProps) {
  const t = useTranslations('landing.blog');
  const [copied, setCopied] = useState(false);
  const [canShareNative, setCanShareNative] = useState(false);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      setCanShareNative(true);
    }
  }, []);

  const handleCopy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      // Fallback falls Clipboard-Berechtigung verweigert wird
    }
  };

  const handleNativeShare = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title,
          url,
        });
      }
    } catch {
      // Benutzer hat den Dialog abgebrochen
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`;
  const mailtoHref = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${title}\n\n${url}`)}`;

  return (
    <section
      aria-label={t('shareTitle')}
      className={cn(
        'flex flex-wrap items-center gap-2.5 rounded-card border border-line bg-surface/70 p-4 sm:p-5',
        className,
      )}
    >
      <div className="flex items-center gap-2 mr-auto text-xs font-semibold text-fg-subtle">
        <Share2 className="size-4 text-accent" />
        <span>{t('shareTitle')}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* WhatsApp */}
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses({
            variant: 'secondary',
            size: 'sm',
            className:
              'min-h-[44px] sm:min-h-[38px] gap-1.5 px-3.5 text-xs font-semibold transition hover:text-[#25D366]',
          })}
        >
          <MessageCircle className="size-4 text-[#25D366]" />
          <span>{t('shareWhatsApp')}</span>
        </a>

        {/* E-Mail */}
        <a
          href={mailtoHref}
          className={buttonClasses({
            variant: 'secondary',
            size: 'sm',
            className: 'min-h-[44px] sm:min-h-[38px] gap-1.5 px-3.5 text-xs font-semibold',
          })}
        >
          <Mail className="size-4 text-accent" />
          <span>{t('shareEmail')}</span>
        </a>

        {/* Link kopieren */}
        <button
          type="button"
          onClick={handleCopy}
          className={buttonClasses({
            variant: copied ? 'primary' : 'secondary',
            size: 'sm',
            className: cn(
              'min-h-[44px] sm:min-h-[38px] gap-1.5 px-3.5 text-xs font-semibold cursor-pointer transition',
              copied && 'border-emerald-600 bg-emerald-600 text-white',
            ),
          })}
        >
          {copied ? (
            <>
              <Check className="size-4" />
              <span>{t('linkCopied')}</span>
            </>
          ) : (
            <>
              <Copy className="size-4" />
              <span>{t('copyLink')}</span>
            </>
          )}
        </button>

        {/* Native Web Share API (Smartphone) */}
        {canShareNative && (
          <button
            type="button"
            onClick={handleNativeShare}
            className={buttonClasses({
              variant: 'secondary',
              size: 'sm',
              className: 'min-h-[44px] sm:min-h-[38px] gap-1.5 px-3.5 text-xs font-semibold cursor-pointer',
            })}
          >
            <Share2 className="size-4" />
            <span>{t('shareNative')}</span>
          </button>
        )}
      </div>
    </section>
  );
}
