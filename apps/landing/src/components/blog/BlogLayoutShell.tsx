import type { ReactNode } from 'react';
import { ArrowLeft, ExternalLink, LifeBuoy, Rss } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { Locale } from '@schichtplan/i18n';
import {
  getDepartmentCreationUrl,
  getLandingUrl,
  helpUrl,
  statusUrl,
  type OrganizationConfig,
} from '@schichtplan/shared';
import { AppVersion, ThemeToggle, buttonClasses } from '@schichtplan/ui';
import { BrandLogo } from '@/components/BrandLogo';
import { LandingLocaleSwitcher } from '@/components/LandingLocaleSwitcher';
import { Link } from '@/i18n/navigation';
import { landingVocab } from '@/lib/landingVocab';

export async function BlogLayoutShell({
  org,
  host,
  locale,
  children,
}: {
  org: OrganizationConfig;
  host: string;
  locale: Locale;
  children: ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: 'landing' });
  const tFooter = await getTranslations({ locale, namespace: 'common.footer' });
  const vocab = landingVocab(org, locale);
  const landingUrl = getLandingUrl('/', host);
  const createDepartmentUrl = getDepartmentCreationUrl(landingUrl, host);

  return (
    <div className="relative min-h-[100dvh] flex flex-col bg-canvas text-fg selection:bg-accent selection:text-white overflow-x-hidden">
      {/* Subtle Campfire Atmosphere Glow */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[440px] bg-campfire opacity-75"
      />

      {/* Floating Glass Header */}
      <header className="sticky top-3 sm:top-4 z-header mx-auto w-full max-w-5xl px-3 sm:px-4">
        <div className="flex h-14 sm:h-16 items-center justify-between rounded-full border border-line/80 bg-surface/85 px-3.5 sm:px-6 backdrop-blur-xl shadow-soft">
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 group min-w-0">
            <BrandLogo
              logoUrl={org.logoUrl}
              alt={org.name}
              className="size-8 sm:size-9 shrink-0 transition-transform duration-200 group-hover:scale-105"
            />
            <div className="flex flex-col min-w-0">
              <span className="font-display text-sm sm:text-base font-extrabold tracking-tight text-fg truncate">
                {org.name}
              </span>
              <span className="hidden text-[11px] font-medium text-fg-subtle sm:block">
                {t('blog.navBadge')}
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <Link
              href="/"
              className={buttonClasses({
                variant: 'ghost',
                size: 'sm',
                className: 'hidden sm:inline-flex gap-1.5 text-xs font-semibold text-fg-muted hover:text-fg',
              })}
            >
              <ArrowLeft className="size-3.5" />
              <span>{t('blog.backHome')}</span>
            </Link>

            <a
              href={helpUrl('/', host, locale)}
              className={buttonClasses({
                variant: 'ghost',
                size: 'sm',
                className: 'hidden md:inline-flex gap-1.5 text-xs font-semibold text-fg-muted hover:text-fg',
              })}
            >
              <LifeBuoy className="size-3.5" />
              <span>{t('header.help')}</span>
            </a>

            <ThemeToggle className="size-8 sm:size-9" />
            <LandingLocaleSwitcher />
          </div>
        </div>
      </header>

      <main id="inhalt" className="flex-1 mx-auto w-full max-w-5xl px-4 pb-20 pt-10 sm:px-6 sm:pt-14">
        {children}
      </main>

      {/* Footer */}
      <footer className="border-t border-line/60 bg-surface/50 py-10 text-xs text-fg-subtle relative z-10">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex items-center gap-3">
            <BrandLogo logoUrl={org.logoUrl} alt={org.name} className="size-7 shrink-0" />
            <span>
              {t('footer.copyright', { ...vocab, year: String(new Date().getFullYear()) })}
              {org.independentNotice && <> · {org.independentNotice}</>}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-4 sm:gap-5">
            <a href={createDepartmentUrl} className="hover:text-fg transition font-medium text-fg">
              {t('header.createUnit', vocab)}
            </a>
            <Link href="/blog" className="hover:text-fg transition font-medium text-fg">
              {t('footer.blog')}
            </Link>
            <a
              href={`/blog/feed.xml${locale !== 'de' ? `?lang=${locale}` : ''}`}
              className="hover:text-fg transition inline-flex items-center gap-1"
            >
              <Rss className="size-3" />
              <span>RSS</span>
            </a>
            <a href={helpUrl('/', host, locale)} className="hover:text-fg transition">
              {tFooter('help')}
            </a>
            <Link href="/feedback" className="hover:text-fg transition">
              {tFooter('feedback')}
            </Link>
            <a href={statusUrl('/', host)} className="hover:text-fg transition">
              {tFooter('status')}
            </a>
            <Link href="/datenschutz" className="hover:text-fg transition">
              {tFooter('privacy')}
            </Link>
            <Link href="/nutzungsbedingungen" className="hover:text-fg transition">
              {tFooter('terms')}
            </Link>
            <Link href="/impressum" className="hover:text-fg transition">
              {tFooter('imprint')}
            </Link>
            <a
              href="https://github.com/NelsStorch/schichtplan"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-fg transition inline-flex items-center gap-1"
            >
              <span>GitHub</span>
              <ExternalLink className="size-3" />
            </a>
            <AppVersion />
          </div>
        </div>
      </footer>
    </div>
  );
}
