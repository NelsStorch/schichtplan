import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  Clock,
  ExternalLink,
  Info,
  LifeBuoy,
  Lightbulb,
  Sparkles,
  Tag,
  User,
} from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { DEFAULT_LOCALE, type Locale } from '@schichtplan/i18n';
import {
  getDepartmentCreationUrl,
  getLandingUrl,
  getOrganization,
  helpUrl,
} from '@schichtplan/shared';
import { buttonClasses, cn } from '@schichtplan/ui';
import { getRequestOrigin, ogImage } from '@schichtplan/ui/og';
import { BlogLayoutShell } from '@/components/blog/BlogLayoutShell';
import { BlogShareButtons } from '@/components/blog/BlogShareButtons';
import {
  formatBlogDate,
  getAdjacentBlogPosts,
  getAllBlogSlugs,
  getBlogPostBySlug,
  type BlogBlock,
  type BlogCategory,
} from '@/content/blog';
import { Link } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { landingVocab } from '@/lib/landingVocab';

const CATEGORY_STYLES: Record<BlogCategory, string> = {
  release: 'border-accent/30 bg-accent/10 text-accent',
  guide: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  community: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
};

export function generateStaticParams() {
  const slugs = getAllBlogSlugs();
  return routing.locales.flatMap((locale) => slugs.map((slug) => ({ locale, slug })));
}

function blogPostPath(locale: Locale, slug: string): string {
  return locale === DEFAULT_LOCALE ? `/blog/${slug}` : `/${locale}/blog/${slug}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const locale = (routing.locales.includes(rawLocale as Locale) ? rawLocale : DEFAULT_LOCALE) as Locale;
  const post = getBlogPostBySlug(slug, locale);
  if (!post) return {};

  const { origin, host } = await getRequestOrigin();
  const org = getOrganization(host, locale);
  const canonical = `${origin}${blogPostPath(locale, slug)}`;

  const languages: Record<string, string> = {
    'x-default': `${origin}${blogPostPath(DEFAULT_LOCALE, slug)}`,
  };
  for (const loc of routing.locales) {
    languages[loc] = `${origin}${blogPostPath(loc, slug)}`;
  }

  const image = ogImage(
    `${origin}/og?blog=${encodeURIComponent(slug)}${locale !== DEFAULT_LOCALE ? `&lang=${locale}` : ''}`,
    `${post.title} – ${org.name}`,
  );

  return {
    title: post.title,
    description: post.excerpt,
    alternates: {
      canonical,
      languages,
    },
    openGraph: {
      type: 'article',
      siteName: org.name,
      title: post.title,
      description: post.excerpt,
      url: canonical,
      publishedTime: `${post.publishedAt}T12:00:00+01:00`,
      authors: [post.author],
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.excerpt,
      images: [image],
    },
  };
}

function renderBlock(block: BlogBlock, index: number) {
  switch (block.type) {
    case 'heading':
      return (
        <h2
          key={index}
          className="pt-4 font-display text-xl sm:text-2xl font-bold tracking-tight text-fg"
        >
          {block.text}
        </h2>
      );
    case 'paragraph':
      return (
        <p key={index} className="text-[15px] sm:text-base leading-relaxed text-fg-muted">
          {block.text}
        </p>
      );
    case 'list':
      return (
        <ul key={index} className="space-y-3 pl-5 list-disc marker:text-accent">
          {block.items.map((item) => (
            <li key={`${item.title ?? ''}-${item.text}`} className="text-[15px] sm:text-base leading-relaxed text-fg-muted">
              {item.title && <strong className="font-semibold text-fg">{item.title} </strong>}
              {item.text}
            </li>
          ))}
        </ul>
      );
    case 'callout': {
      const isTip = block.tone === 'tip';
      return (
        <aside
          key={index}
          className={cn(
            'rounded-card border p-5 flex items-start gap-3.5',
            isTip
              ? 'border-accent/30 bg-accent/[0.06]'
              : 'border-line-strong bg-surface-2/80',
          )}
        >
          {isTip ? (
            <Lightbulb className="size-5 text-accent shrink-0 mt-0.5" />
          ) : (
            <Info className="size-5 text-accent shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <p className="font-display text-sm sm:text-base font-bold text-fg">{block.title}</p>
            <p className="text-sm leading-relaxed text-fg-muted">{block.text}</p>
          </div>
        </aside>
      );
    }
    case 'image':
      return (
        <figure key={index} className="my-6 space-y-2">
          <div className="overflow-hidden rounded-card border border-line bg-surface-2/60">
            <img
              src={block.src}
              alt={block.alt}
              loading="lazy"
              className="w-full h-auto object-cover max-h-[520px]"
            />
          </div>
          {block.caption && (
            <figcaption className="text-center text-xs text-fg-subtle">
              {block.caption}
            </figcaption>
          )}
        </figure>
      );
  }
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = (routing.locales.includes(rawLocale as Locale) ? rawLocale : DEFAULT_LOCALE) as Locale;
  setRequestLocale(locale);

  const post = getBlogPostBySlug(slug, locale);
  if (!post) {
    notFound();
  }

  const { origin, host } = await getRequestOrigin();
  const org = getOrganization(host, locale);
  const t = await getTranslations({ locale, namespace: 'landing' });
  const vocab = landingVocab(org, locale);
  const landingUrl = getLandingUrl('/', host);
  const createDepartmentUrl = getDepartmentCreationUrl(landingUrl, host);
  const { newer, older } = getAdjacentBlogPosts(slug, locale);
  const formattedDate = formatBlogDate(post.publishedAt, locale);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    datePublished: `${post.publishedAt}T12:00:00+01:00`,
    inLanguage: locale,
    author: {
      '@type': 'Organization',
      name: org.name,
    },
    publisher: {
      '@type': 'Organization',
      name: org.name,
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${origin}${blogPostPath(locale, slug)}`,
    },
  };

  return (
    <BlogLayoutShell org={org} host={host} locale={locale}>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: Strukturierte SEO-Metadaten (JSON-LD) aus kontrolliertem Objekt
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <article className="mx-auto max-w-3xl space-y-8">
        {/* Back link */}
        <div>
          <Link
            href="/blog"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-fg-muted transition hover:text-fg"
          >
            <ArrowLeft className="size-4" />
            <span>{t('blog.backToBlog')}</span>
          </Link>
        </div>

        {/* Article Header */}
        <header className="space-y-4 border-b border-line pb-8">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold',
                CATEGORY_STYLES[post.category],
              )}
            >
              {post.category === 'release' ? (
                <Sparkles className="size-3" />
              ) : (
                <Tag className="size-3" />
              )}
              {t(`blog.categories.${post.category}`)}
            </span>

            {post.version && (
              <span className="inline-flex items-center rounded-full border border-line bg-surface-2 px-2.5 py-1 font-mono text-[11px] font-semibold text-fg">
                v{post.version}
              </span>
            )}

            <span className="inline-flex items-center gap-1 text-fg-subtle">
              <Calendar className="size-3.5" />
              <time dateTime={post.publishedAt}>{formattedDate}</time>
            </span>

            <span className="inline-flex items-center gap-1 text-fg-subtle">
              <Clock className="size-3.5" />
              <span>{t('blog.readingTime', { minutes: post.readingTimeMinutes })}</span>
            </span>

            <span className="inline-flex items-center gap-1 text-fg-subtle">
              <User className="size-3.5" />
              <span>{post.author}</span>
            </span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-fg leading-tight">
            {post.title}
          </h1>

          <p className="text-base sm:text-lg leading-relaxed text-fg-muted">
            {post.excerpt}
          </p>
        </header>

        {/* Article Body */}
        <div className="space-y-5">
          {post.body.map((block, index) => renderBlock(block, index))}
        </div>

        {/* Related Help Guide from hilfe.<domain> */}
        {post.helpPath && (
          <section className="rounded-card border border-accent/25 bg-surface/90 p-5 sm:p-6 transition hover:border-accent/40">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="rounded-full bg-accent/10 p-2 text-accent shrink-0 mt-0.5">
                  <BookOpen className="size-5" />
                </div>
                <div className="space-y-1">
                  <p className="font-display text-base font-bold text-fg">
                    {t('blog.relatedHelpTitle')}
                  </p>
                  <p className="text-sm leading-relaxed text-fg-muted">
                    {t('blog.relatedHelpDescription', { orgName: org.name })}
                  </p>
                </div>
              </div>
              <a
                href={helpUrl(post.helpPath, host || org.domain, locale)}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClasses({
                  variant: 'secondary',
                  size: 'md',
                  className: 'shrink-0 justify-center gap-2 font-semibold min-h-[44px]',
                })}
              >
                <span>{t('blog.openHelpGuide')}</span>
                <ExternalLink className="size-4" />
              </a>
            </div>
          </section>
        )}

        {/* Social Share Buttons */}
        <BlogShareButtons
          url={`${origin}${blogPostPath(locale, slug)}`}
          title={post.title}
        />

        {/* Adjacent Posts Navigation */}
        {(newer || older) && (
          <nav
            aria-label={t('blog.morePosts')}
            className="grid gap-4 border-t border-line pt-8 sm:grid-cols-2"
          >
            {newer ? (
              <Link
                href={{ pathname: '/blog/[slug]', params: { slug: newer.slug } }}
                className="group rounded-card border border-line bg-surface/80 p-4 transition hover:border-line-strong hover:bg-surface"
              >
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-fg-subtle">
                  <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" />
                  {t('blog.newerPost')}
                </span>
                <p className="mt-1.5 font-display text-sm font-bold text-fg group-hover:text-accent">
                  {newer.title}
                </p>
              </Link>
            ) : (
              <div className="hidden sm:block" />
            )}

            {older && (
              <Link
                href={{ pathname: '/blog/[slug]', params: { slug: older.slug } }}
                className="group rounded-card border border-line bg-surface/80 p-4 sm:text-right transition hover:border-line-strong hover:bg-surface"
              >
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-fg-subtle sm:justify-end">
                  {t('blog.olderPost')}
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
                <p className="mt-1.5 font-display text-sm font-bold text-fg group-hover:text-accent">
                  {older.title}
                </p>
              </Link>
            )}
          </nav>
        )}

        {/* CTA Banner */}
        <section className="rounded-card border border-accent/25 bg-gradient-to-br from-surface via-surface to-accent/[0.06] p-6 sm:p-8">
          <h2 className="font-display text-xl font-extrabold tracking-tight text-fg">
            {t('blog.ctaTitle', vocab)}
          </h2>
          <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-fg-muted">
            {t('blog.ctaText', vocab)}
          </p>
          <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <a
              href={createDepartmentUrl}
              className={buttonClasses({
                variant: 'primary',
                size: 'md',
                className: 'justify-center gap-2 font-semibold',
              })}
            >
              <Building2 className="size-4" />
              <span>{t('header.createUnit', vocab)}</span>
            </a>
            <a
              href={helpUrl(post.helpPath || '/', host || org.domain, locale)}
              className={buttonClasses({
                variant: 'secondary',
                size: 'md',
                className: 'justify-center gap-2 font-semibold',
              })}
            >
              <LifeBuoy className="size-4" />
              <span>{t('header.help')}</span>
            </a>
          </div>
        </section>
      </article>
    </BlogLayoutShell>
  );
}
