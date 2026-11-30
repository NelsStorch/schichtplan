'use client';

import { useId, useState } from 'react';
import { ArrowRight, Calendar, Clock, Search, Sparkles, Tag, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@schichtplan/ui';
import type { BlogCategory } from '@/content/blog/types';
import { Link } from '@/i18n/navigation';

export interface BlogListItem {
  slug: string;
  title: string;
  excerpt: string;
  category: BlogCategory;
  version?: string;
  formattedDate: string;
  publishedAt: string;
  readingTimeMinutes: number;
}

const CATEGORIES: readonly ('all' | BlogCategory)[] = ['all', 'release', 'guide', 'community'];

const CATEGORY_STYLES: Record<BlogCategory, string> = {
  release: 'border-accent/30 bg-accent/10 text-accent',
  guide: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  community: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
};

export function BlogListClient({ posts }: { posts: BlogListItem[] }) {
  const t = useTranslations('landing.blog');
  const searchInputId = useId();
  const [activeCategory, setActiveCategory] = useState<'all' | BlogCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const filtered = posts.filter((post) => {
    const matchesCategory = activeCategory === 'all' || post.category === activeCategory;
    if (!matchesCategory) return false;
    if (!trimmedQuery) return true;
    return (
      post.title.toLowerCase().includes(trimmedQuery) ||
      post.excerpt.toLowerCase().includes(trimmedQuery)
    );
  });

  return (
    <div className="space-y-8">
      {/* Filter and search bar (mobile-first: >= 44px touch targets, >= 16px font on inputs) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {/* Category filter bar */}
        <div
          role="tablist"
          aria-label={t('filterLabel')}
          className="flex flex-wrap items-center gap-2"
        >
          {CATEGORIES.map((category) => {
            const isActive = activeCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(category)}
                className={cn(
                  'min-h-[44px] rounded-full border px-4 py-2 text-sm font-semibold transition cursor-pointer',
                  isActive
                    ? 'border-accent bg-accent text-white shadow-soft'
                    : 'border-line bg-surface/80 text-fg-muted hover:border-line-strong hover:text-fg',
                )}
              >
                {t(`categories.${category}`)}
              </button>
            );
          })}
        </div>

        {/* Live Search input */}
        <div className="relative w-full sm:w-72">
          <label htmlFor={searchInputId} className="sr-only">
            {t('searchPlaceholder')}
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <input
            id={searchInputId}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full min-h-[44px] rounded-full border border-line bg-surface/90 pl-10 pr-10 text-base sm:text-sm text-fg placeholder:text-fg-subtle transition focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t('clearSearch')}
              className="absolute right-2.5 top-1/2 flex min-h-[44px] min-w-[32px] -translate-y-1/2 items-center justify-center text-fg-subtle hover:text-fg cursor-pointer"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* Article cards */}
      {filtered.length === 0 ? (
        <div className="rounded-card border border-line bg-surface/70 p-8 text-center text-sm text-fg-muted space-y-3">
          <p>{trimmedQuery ? t('noSearchResults') : t('emptyCategory')}</p>
          {trimmedQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-line bg-surface px-4 py-2 text-xs font-semibold text-fg hover:border-line-strong cursor-pointer"
            >
              {t('clearSearch')}
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-5 sm:gap-6">
          {filtered.map((post, index) => {
            const isFeatured = activeCategory === 'all' && !trimmedQuery && index === 0;
            return (
              <article
                key={post.slug}
                className={cn(
                  'group relative rounded-card border transition duration-200 hover:-translate-y-0.5 hover:shadow-soft',
                  isFeatured
                    ? 'border-accent/35 bg-gradient-to-br from-surface via-surface to-accent/[0.04] p-6 sm:p-8'
                    : 'border-line bg-surface/85 p-5 sm:p-7 hover:border-line-strong',
                )}
              >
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
                    {t(`categories.${post.category}`)}
                  </span>

                  {post.version && (
                    <span className="inline-flex items-center rounded-full border border-line bg-surface-2 px-2.5 py-1 font-mono text-[11px] font-semibold text-fg">
                      v{post.version}
                    </span>
                  )}

                  <span className="inline-flex items-center gap-1 text-fg-subtle">
                    <Calendar className="size-3.5" />
                    <time dateTime={post.publishedAt}>{post.formattedDate}</time>
                  </span>

                  <span className="inline-flex items-center gap-1 text-fg-subtle">
                    <Clock className="size-3.5" />
                    <span>{t('readingTime', { minutes: post.readingTimeMinutes })}</span>
                  </span>
                </div>

                <h2
                  className={cn(
                    'mt-3.5 font-display font-extrabold tracking-tight text-fg transition group-hover:text-accent',
                    isFeatured ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl',
                  )}
                >
                  <Link
                    href={{ pathname: '/blog/[slug]', params: { slug: post.slug } }}
                    className="after:absolute after:inset-0 focus:outline-none"
                  >
                    {post.title}
                  </Link>
                </h2>

                <p className="mt-2.5 max-w-3xl text-sm sm:text-[15px] leading-relaxed text-fg-muted">
                  {post.excerpt}
                </p>

                <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
                  <span>{t('readMore')}</span>
                  <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
