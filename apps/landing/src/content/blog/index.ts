import { DEFAULT_LOCALE, type Locale } from '@schichtplan/i18n';
import { datenschutzHelferlistenPost } from './posts/datenschutz-helferlisten';
import { qrCheckinCateringPost } from './posts/qr-checkin-verpflegungsbons';
import { release31LiveUpdatesPost } from './posts/release-3-1-live-updates';
import { release312MobileHaBlogPost } from './posts/release-3-1-2-mobile-ha-blog';
import type { BlogPostDefinition, LocalizedBlogPost } from './types';

export type { BlogBlock, BlogCategory, BlogPostDefinition, BlogPostTranslation, LocalizedBlogPost } from './types';

/** Alle Blog-Beiträge (neueste zuerst sortiert) */
const ALL_POSTS: readonly BlogPostDefinition[] = [
  release312MobileHaBlogPost,
  release31LiveUpdatesPost,
  qrCheckinCateringPost,
  datenschutzHelferlistenPost,
].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

function localizePost(post: BlogPostDefinition, locale: Locale): LocalizedBlogPost {
  const translation = post.translations[locale] ?? post.translations[DEFAULT_LOCALE];
  return {
    slug: post.slug,
    publishedAt: post.publishedAt,
    category: post.category,
    version: post.version,
    readingTimeMinutes: post.readingTimeMinutes,
    author: post.author,
    helpPath: post.helpPath,
    locale,
    title: translation.title,
    excerpt: translation.excerpt,
    body: translation.body,
  };
}

export function getAllBlogPosts(locale: Locale = DEFAULT_LOCALE): LocalizedBlogPost[] {
  return ALL_POSTS.map((post) => localizePost(post, locale));
}

export function getBlogPostBySlug(slug: string, locale: Locale = DEFAULT_LOCALE): LocalizedBlogPost | null {
  const post = ALL_POSTS.find((p) => p.slug === slug);
  return post ? localizePost(post, locale) : null;
}

export function getAllBlogSlugs(): string[] {
  return ALL_POSTS.map((p) => p.slug);
}

export function getAdjacentBlogPosts(
  slug: string,
  locale: Locale = DEFAULT_LOCALE,
): { newer: LocalizedBlogPost | null; older: LocalizedBlogPost | null } {
  const index = ALL_POSTS.findIndex((p) => p.slug === slug);
  if (index === -1) return { newer: null, older: null };
  return {
    newer: index > 0 ? localizePost(ALL_POSTS[index - 1], locale) : null,
    older: index < ALL_POSTS.length - 1 ? localizePost(ALL_POSTS[index + 1], locale) : null,
  };
}

const INTL_LOCALES: Record<Locale, string> = {
  de: 'de-CH',
  fr: 'fr-CH',
  it: 'it-CH',
  en: 'en-GB',
};

/** Formatiert ein YYYY-MM-DD-Datum zuverlässig in der Zeitzone Europe/Zurich */
export function formatBlogDate(isoDate: string, locale: Locale = DEFAULT_LOCALE): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Zurich',
  }).format(date);
}
