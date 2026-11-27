import { DEFAULT_LOCALE, parseLocale, type Locale } from '@schichtplan/i18n';
import { getOrganization } from '@schichtplan/shared';
import { getRequestOrigin } from '@schichtplan/ui/og';
import { getAllBlogPosts } from '@/content/blog';

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildBlogRssXml(origin: string, orgName: string, locale: Locale): string {
  const posts = getAllBlogPosts(locale);
  const blogUrl = locale === DEFAULT_LOCALE ? `${origin}/blog` : `${origin}/${locale}/blog`;
  const feedUrl = `${origin}/blog/feed.xml${locale !== DEFAULT_LOCALE ? `?lang=${locale}` : ''}`;

  const items = posts
    .map((post) => {
      const link = `${blogUrl}/${post.slug}`;
      const pubDate = new Date(`${post.publishedAt}T12:00:00+01:00`).toUTCString();
      return [
        '    <item>',
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <description>${escapeXml(post.excerpt)}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(`${orgName} – Blog`)}</title>`,
    `    <link>${escapeXml(blogUrl)}</link>`,
    `    <description>${escapeXml(`Updates, Releases & Tipps rund um ${orgName}`)}</description>`,
    `    <language>${locale}</language>`,
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
    items,
    '  </channel>',
    '</rss>',
  ].join('\n');
}

export async function GET(request: Request) {
  const { origin, host } = await getRequestOrigin();
  const url = new URL(request.url);
  const locale = (parseLocale(url.searchParams.get('lang')) ?? DEFAULT_LOCALE) as Locale;
  const org = getOrganization(host, locale);
  const xml = buildBlogRssXml(origin, org.name, locale);

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
