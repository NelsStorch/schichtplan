import type { MetadataRoute } from 'next';
import { getRequestOrigin } from '@schichtplan/ui/og';
import { DEFAULT_LOCALE, LOCALES } from '@schichtplan/i18n';
import { getAllBlogPosts } from '@/content/blog';

/**
 * Multilinguale Sitemap der Startseite und des Blogs:
 * Gibt / und /blog sowie alle Blogartikel für Deutsch (x-default) sowie /fr, /it, /en
 * mit gegenseitigen hreflang-Alternates zurück.
 * /datenschutz ist bewusst noindex, /login und /profil sind in robots.txt gesperrt.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { origin } = await getRequestOrigin();

  const homeLanguages: Record<string, string> = {
    'x-default': `${origin}/`,
    de: `${origin}/`,
    fr: `${origin}/fr`,
    it: `${origin}/it`,
    en: `${origin}/en`,
  };

  const blogLanguages: Record<string, string> = {
    'x-default': `${origin}/blog`,
    de: `${origin}/blog`,
    fr: `${origin}/fr/blog`,
    it: `${origin}/it/blog`,
    en: `${origin}/en/blog`,
  };

  const blogPosts = getAllBlogPosts(DEFAULT_LOCALE);

  const postEntries: MetadataRoute.Sitemap = blogPosts.flatMap((post) => {
    const postLanguages: Record<string, string> = {
      'x-default': `${origin}/blog/${post.slug}`,
      de: `${origin}/blog/${post.slug}`,
      fr: `${origin}/fr/blog/${post.slug}`,
      it: `${origin}/it/blog/${post.slug}`,
      en: `${origin}/en/blog/${post.slug}`,
    };
    const lastModified = new Date(`${post.publishedAt}T12:00:00+01:00`);

    return LOCALES.map((loc) => ({
      url: loc === DEFAULT_LOCALE ? `${origin}/blog/${post.slug}` : `${origin}/${loc}/blog/${post.slug}`,
      lastModified,
      alternates: {
        languages: postLanguages,
      },
    }));
  });

  return [
    {
      url: `${origin}/`,
      alternates: {
        languages: homeLanguages,
      },
    },
    ...LOCALES.filter((loc) => loc !== DEFAULT_LOCALE).map((loc) => ({
      url: `${origin}/${loc}`,
      alternates: {
        languages: homeLanguages,
      },
    })),
    {
      url: `${origin}/blog`,
      alternates: {
        languages: blogLanguages,
      },
    },
    ...LOCALES.filter((loc) => loc !== DEFAULT_LOCALE).map((loc) => ({
      url: `${origin}/${loc}/blog`,
      alternates: {
        languages: blogLanguages,
      },
    })),
    ...postEntries,
  ];
}
