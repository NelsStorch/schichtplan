import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { DEFAULT_LOCALE, type Locale } from '@schichtplan/i18n';
import { getOrganization } from '@schichtplan/shared';
import { ThemeToggle } from '@schichtplan/ui';
import { getRequestOrigin } from '@schichtplan/ui/og';
import { BrandLogo } from '@/components/BrandLogo';
import { LandingLocaleSwitcher } from '@/components/LandingLocaleSwitcher';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { landingPageMetadata } from '@/lib/ogPages';
import { FeedbackForm } from './FeedbackForm';

type Params = { params: Promise<{ locale: string }> };

async function pageLocale(params: Params['params']): Promise<Locale> {
  const { locale } = await params;
  return (routing.locales.includes(locale as Locale) ? locale : DEFAULT_LOCALE) as Locale;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  // Nicht in Suchmaschinen: Wer Feedback geben will, kommt über den Footer oder das Konto-Menü
  return { ...(await landingPageMetadata('feedback', await pageLocale(params))), robots: { index: false } };
}

/** Feedback an die Betreiber, verlinkt im Footer der Startseite und im Konto-Menü der Abteilungs-Apps */
export default async function FeedbackPage({ params }: Params) {
  const locale = await pageLocale(params);
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'landing.feedback' });
  const { host } = await getRequestOrigin();
  const org = getOrganization(host, locale);

  return (
    <div className="min-h-[100dvh] bg-canvas text-fg">
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[420px] bg-campfire opacity-60" />
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-fg-muted transition hover:text-fg">
          <ArrowLeft className="size-4" /> <BrandLogo logoUrl={org.logoUrl} alt="" className="size-7" /> {org.name}
        </Link>
        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <LandingLocaleSwitcher />
        </div>
      </header>

      <main id="inhalt" className="mx-auto w-full max-w-2xl px-4 pb-20 pt-4 sm:px-6">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-fg sm:text-4xl">{t('title')}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-fg-muted">{t('intro')}</p>
        <FeedbackForm />
      </main>
    </div>
  );
}
