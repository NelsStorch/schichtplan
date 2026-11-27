import type { Metadata } from 'next';
import { Newspaper, Rss } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { DEFAULT_LOCALE, type Locale } from '@schichtplan/i18n';
import { getOrganization } from '@schichtplan/shared';
import { buttonClasses } from '@schichtplan/ui';
import { getRequestOrigin } from '@schichtplan/ui/og';
import { BlogLayoutShell } from '@/components/blog/BlogLayoutShell';
import { BlogListClient, type BlogListItem } from '@/components/blog/BlogListClient';
import { formatBlogDate, getAllBlogPosts } from '@/content/blog';
import { routing } from '@/i18n/routing';
import { landingPageMetadata } from '@/lib/ogPages';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = (routing.locales.includes(rawLocale as Locale) ? rawLocale : DEFAULT_LOCALE) as Locale;
  const { origin } = await getRequestOrigin();
  const base = await landingPageMetadata('blog', locale);
  const feedUrl = `${origin}/blog/feed.xml${locale !== DEFAULT_LOCALE ? `?lang=${locale}` : ''}`;

  const existingAlternates = 'alternates' in base ? base.alternates : undefined;

  return {
    ...base,
    alternates: {
      ...existingAlternates,
      types: {
        'application/rss+xml': feedUrl,
      },
    },
  };
}

export default async function BlogIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = (routing.locales.includes(rawLocale as Locale) ? rawLocale : DEFAULT_LOCALE) as Locale;
  setRequestLocale(locale);

  const { host } = await getRequestOrigin();
  const org = getOrganization(host, locale);
  const t = await getTranslations({ locale, namespace: 'landing.blog' });

  const posts: BlogListItem[] = getAllBlogPosts(locale).map((post) => ({
    slug: post.slug,
    title: post.title,
    excerpt: post.excerpt,
    category: post.category,
    version: post.version,
    publishedAt: post.publishedAt,
    formattedDate: formatBlogDate(post.publishedAt, locale),
    readingTimeMinutes: post.readingTimeMinutes,
  }));

  return (
    <BlogLayoutShell org={org} host={host} locale={locale}>
      <div className="space-y-10">
        {/* Editorial Hero */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
              <Newspaper className="size-3.5" />
              <span>{t('eyebrow')}</span>
            </span>

            <a
              href={`/blog/feed.xml${locale !== DEFAULT_LOCALE ? `?lang=${locale}` : ''}`}
              className={buttonClasses({
                variant: 'secondary',
                size: 'sm',
                className: 'min-h-[44px] sm:min-h-[36px] gap-1.5 text-xs font-semibold',
              })}
            >
              <Rss className="size-3.5 text-accent" />
              <span>{t('rssFeed')}</span>
            </a>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-fg">
            {t('title')}
          </h1>
          <p className="max-w-2xl text-base sm:text-lg leading-relaxed text-fg-muted">
            {t('subtitle', { orgName: org.name })}
          </p>
        </section>

        <BlogListClient posts={posts} />
      </div>
    </BlogLayoutShell>
  );
}
