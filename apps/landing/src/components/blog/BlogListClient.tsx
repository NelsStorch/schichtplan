'use client';

import { useState } from 'react';
import { ArrowRight, Calendar, Clock, Sparkles, Tag } from 'lucide-react';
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
  const [activeCategory, setActiveCategory] = useState<'all' | BlogCategory>('all');

  const filtered =
    activeCategory === 'all' ? posts : posts.filter((post) => post.category === activeCategory);

  return (
    <div className="space-y-8">
      {/* Category filter bar (mobile-first: >= 44px touch targets) */}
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

      {/* Article cards */}
      {filtered.length === 0 ? (
        <div className="rounded-card border border-line bg-surface/70 p-8 text-center text-sm text-fg-muted">
          {t('emptyCategory')}
        </div>
      ) : (
        <div className="grid gap-5 sm:gap-6">
          {filtered.map((post, index) => {
            const isFeatured = activeCategory === 'all' && index === 0;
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
