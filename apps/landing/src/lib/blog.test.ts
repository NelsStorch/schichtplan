import { describe, expect, it } from 'vitest';
import { LOCALES } from '@schichtplan/i18n';
import { helpUrl } from '@schichtplan/shared';
import {
  formatBlogDate,
  getAdjacentBlogPosts,
  getAllBlogPosts,
  getAllBlogSlugs,
  getBlogPostBySlug,
  type BlogBlock,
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

  it('liefert definierte helpPaths und generiert korrekte Hilfe-URLs je Verband', () => {
    const releasePost = getBlogPostBySlug('release-3-1-live-updates', 'de');
    expect(releasePost?.helpPath).toBe('/ok/schichten-planen/');

    const cateringPost = getBlogPostBySlug('qr-checkin-verpflegungsbons', 'de');
    expect(cateringPost?.helpPath).toBe('/helfen/einchecken/');

    const privacyPost = getBlogPostBySlug('datenschutz-helferlisten', 'de');
    expect(privacyPost?.helpPath).toBe('/wissen/wer-sieht-was/');

    // URL-Generierung je Verbands-Domain und Sprache
    expect(helpUrl(releasePost?.helpPath, 'cevi-schichtplan.ch', 'de')).toBe(
      'https://hilfe.cevi-schichtplan.ch/ok/schichten-planen/',
    );
    expect(helpUrl(releasePost?.helpPath, 'pfadi-schichtplan.ch', 'fr')).toBe(
      'https://hilfe.pfadi-schichtplan.ch/fr/ok/schichten-planen/',
    );
    expect(helpUrl(releasePost?.helpPath, 'jubla-schichtplan.ch', 'it')).toBe(
      'https://hilfe.jubla-schichtplan.ch/it/ok/schichten-planen/',
    );
    expect(helpUrl(releasePost?.helpPath, 'vereins-schichtplan.ch', 'en')).toBe(
      'https://hilfe.vereins-schichtplan.ch/en/ok/schichten-planen/',
    );

    // Lokale Entwicklung mit Verbands-Subdomain
    expect(helpUrl(releasePost?.helpPath, 'jubla.localhost:3001', 'de')).toBe(
      'https://hilfe.jubla-schichtplan.ch/ok/schichten-planen/',
    );
  });

  it('unterstützt Bild-Blöcke im BlogBlock Typen-Schema', () => {
    const imageBlock: BlogBlock = {
      type: 'image',
      src: '/images/screenshots/live-updates.png',
      alt: 'Live-Aktualisierung im Schichtplan',
      caption: 'Ansicht der Echtzeit-Synchronisation',
    };
    expect(imageBlock.type).toBe('image');
    expect(imageBlock.src).toBe('/images/screenshots/live-updates.png');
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
