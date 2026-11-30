import type { Locale } from '@schichtplan/i18n';

export type BlogCategory = 'release' | 'guide' | 'community';

export type BlogBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'heading'; text: string }
  | { type: 'list'; items: { title?: string; text: string }[] }
  | { type: 'callout'; tone?: 'info' | 'tip'; title: string; text: string }
  | {
      type: 'image';
      src: string;
      alt: string;
      caption?: string;
      width?: number;
      height?: number;
    };

export interface BlogPostTranslation {
  title: string;
  excerpt: string;
  body: BlogBlock[];
}

export interface BlogPostDefinition {
  slug: string;
  /** Erscheinungsdatum im Format YYYY-MM-DD (Europe/Zurich) */
  publishedAt: string;
  category: BlogCategory;
  /** Optionale Versionsnummer bei Release-Beiträgen, z. B. "3.1" */
  version?: string;
  readingTimeMinutes: number;
  author: string;
  /** Optionaler relativer Pfad zur passenden Anleitung im Hilfe-Center, z. B. "/ok/schichten-planen/" */
  helpPath?: string;
  translations: Record<Locale, BlogPostTranslation>;
}

export interface LocalizedBlogPost {
  slug: string;
  publishedAt: string;
  category: BlogCategory;
  version?: string;
  readingTimeMinutes: number;
  author: string;
  helpPath?: string;
  locale: Locale;
  title: string;
  excerpt: string;
  body: BlogBlock[];
}
