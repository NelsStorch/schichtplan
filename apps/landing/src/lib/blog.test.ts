import { describe, expect, it } from 'vitest';
import { LOCALES } from '@schichtplan/i18n';
import {
  formatBlogDate,
  getAdjacentBlogPosts,
  getAllBlogPosts,
  getAllBlogSlugs,
  getBlogPostBySlug,
} from '@/content/blog';
import { buildBlogRssXml, escapeXml } from '@/app/blog/feed.xml/route';

describe('Blog content & RSS', () => {
  it('liefert Beiträge absteigend nach Datum sortiert', () => {
    const posts = getAllBlogPosts('de');
    expect(posts.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < posts.length; i++) {
      expect(posts[i - 1].publishedAt >= posts[i].publishedAt).toBe(true);
    }
  });

  it('enthält vollständige Übersetzungen in allen 4 Sprachen', () => {
    const slugs = getAllBlogSlugs();
    for (const slug of slugs) {
      for (const locale of LOCALES) {
        const post = getBlogPostBySlug(slug, locale);
        expect(post).not.toBeNull();
        expect(post?.title.trim().length).toBeGreaterThan(5);
        expect(post?.excerpt.trim().length).toBeGreaterThan(10);
        expect(post?.body.length).toBeGreaterThan(0);
      }
    }
  });

  it('findet benachbarte Beiträge korrekt', () => {
    const posts = getAllBlogPosts('de');
    const first = getAdjacentBlogPosts(posts[0].slug, 'de');
    expect(first.newer).toBeNull();
    expect(first.older?.slug).toBe(posts[1].slug);

    const last = getAdjacentBlogPosts(posts[posts.length - 1].slug, 'de');
    expect(last.older).toBeNull();
    expect(last.newer?.slug).toBe(posts[posts.length - 2].slug);
  });

  it('formatiert Daten in Europe/Zurich pro Sprache', () => {
    expect(formatBlogDate('2026-11-27', 'de')).toContain('2026');
    expect(formatBlogDate('2026-11-27', 'fr')).toContain('2026');
    expect(formatBlogDate('2026-11-27', 'it')).toContain('2026');
    expect(formatBlogDate('2026-11-27', 'en')).toContain('2026');
  });

  it('erzeugt gültiges RSS 2.0 XML mit escaped Zeichen', () => {
    expect(escapeXml('A & B <tag> "x" \'y\'')).toBe('A &amp; B &lt;tag&gt; &quot;x&quot; &apos;y&apos;');
    const xml = buildBlogRssXml('https://cevi-schichtplan.ch', 'Cevi Schichtplan', 'de');
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<rss version="2.0"');
    expect(xml).toContain('https://cevi-schichtplan.ch/blog/release-3-1-live-updates');
  });
});
