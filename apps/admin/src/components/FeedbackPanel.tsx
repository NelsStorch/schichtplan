'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Mail, MessageSquare, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Callout,
  Card,
  Chip,
  ChipRow,
  EmptyState,
  Select,
  Skeleton,
  buttonClasses,
  useConfirm,
  useToast,
} from '@schichtplan/ui';
import {
  FEEDBACK_TYPES,
  type AdminFeedbackDto,
  type AdminFeedbackListDto,
  type FeedbackStatus,
} from '@schichtplan/shared';
import { api, errorMessage, send } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { organizationLabel } from '../lib/organizations';

const STATUS_LABELS: Record<FeedbackStatus, string> = { NEW: 'Neu', IN_PROGRESS: 'In Arbeit', DONE: 'Erledigt' };
const STATUSES = Object.keys(STATUS_LABELS) as FeedbackStatus[];

function FeedbackCard({
  item,
  onStatus,
  onDelete,
  onOpenUser,
}: {
  item: AdminFeedbackDto;
  onStatus: (status: FeedbackStatus) => void;
  onDelete: () => void;
  onOpenUser: (id: string) => void;
}) {
  const { user } = item;
  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={item.type === 'BUG' ? 'warning' : 'accent'}>{FEEDBACK_TYPES[item.type]}</Badge>
          <Badge>{organizationLabel(item.organization, true)}</Badge>
          <Badge>{item.locale.toUpperCase()}</Badge>
          <span className="ml-1 text-xs text-fg-subtle">{formatDateTime(item.createdAt)}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-40">
            <Select
              value={item.status}
              onChange={(e) => onStatus(e.target.value as FeedbackStatus)}
              aria-label="Status"
              className="h-10"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onDelete} aria-label="Feedback löschen">
            <Trash2 className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-fg">{item.message}</p>
      {item.location && (
        <p className="break-words text-sm text-fg-muted">
          <span className="font-semibold">Wo:</span> {item.location}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm text-fg-muted">
        {user && (
          <button type="button" className="font-semibold text-accent-ink hover:underline" onClick={() => onOpenUser(user.id)}>
            {user.name}
          </button>
        )}
        {item.email ? (
          <a
            href={`mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent('Dein Feedback zum Schichtplan')}`}
            className={buttonClasses({ variant: 'secondary', size: 'sm' })}
          >
            <Mail aria-hidden /> {item.email}
          </a>
        ) : (
          <span className="text-xs text-fg-subtle">Ohne Adresse, keine Antwort möglich</span>
        )}
      </div>
    </Card>
  );
}

/** Feedback von der Seite /feedback: lesen, Status setzen, beantworten (Mailprogramm), löschen */
export function FeedbackPanel({ onOpenUserById }: { onOpenUserById: (id: string) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState<FeedbackStatus | 'ALL'>('NEW');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminFeedbackListDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    void reload;
    const controller = new AbortController();
    const query = new URLSearchParams({ page: String(page) });
    if (status !== 'ALL') query.set('status', status);
    api<AdminFeedbackListDto>(`/api/admin/feedback?${query}`, { signal: controller.signal })
      .then((result) => {
        // Letzter Eintrag einer Seite erledigt oder gelöscht: eine Seite zurück
        if (result.items.length === 0 && page > 1) setPage(page - 1);
        else setData(result);
        setError(null);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [status, page, reload]);

  const filter = (next: FeedbackStatus | 'ALL') => {
    setStatus(next);
    setPage(1);
  };

  const update = async (item: AdminFeedbackDto, next: FeedbackStatus) => {
    try {
      await send(`/api/admin/feedback/${item.id}`, 'PATCH', { status: next });
      toast({ title: `Status: ${STATUS_LABELS[next]}`, tone: 'success' });
      setReload((n) => n + 1);
    } catch (err) {
      toast({ title: 'Nicht gespeichert', description: errorMessage(err), tone: 'error' });
    }
  };

  const remove = async (item: AdminFeedbackDto) => {
    const ok = await confirm({
      title: 'Feedback löschen?',
      description: 'Das Feedback wird endgültig gelöscht. Bearbeitetes besser auf «Erledigt» setzen.',
      confirmLabel: 'Löschen',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await send(`/api/admin/feedback/${item.id}`, 'DELETE');
      toast({ title: 'Feedback gelöscht', tone: 'success' });
      setReload((n) => n + 1);
    } catch (err) {
      toast({ title: 'Nicht gelöscht', description: errorMessage(err), tone: 'error' });
    }
  };

  const counts = data?.counts;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-6">
      <ChipRow>
        {STATUSES.map((s) => (
          <Chip key={s} selected={status === s} count={counts?.[s]} onClick={() => filter(s)}>
            {STATUS_LABELS[s]}
          </Chip>
        ))}
        <Chip
          selected={status === 'ALL'}
          count={counts && counts.NEW + counts.IN_PROGRESS + counts.DONE}
          onClick={() => filter('ALL')}
        >
          Alle
        </Chip>
      </ChipRow>

      {error && <Callout tone="danger">{error}</Callout>}

      {!data && !error ? (
        <div className="space-y-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : data?.items.length === 0 ? (
        <EmptyState
          icon={<MessageSquare aria-hidden />}
          title="Kein Feedback"
          description="Hier erscheint, was über die Seite /feedback geschickt wird."
        />
      ) : (
        <ul className="space-y-3">
          {data?.items.map((item) => (
            <li key={item.id}>
              <FeedbackCard
                item={item}
                onStatus={(next) => void update(item, next)}
                onDelete={() => void remove(item)}
                onOpenUser={onOpenUserById}
              />
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm text-fg-muted">
          <Button variant="secondary" size="icon-sm" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Vorherige Seite">
            <ChevronLeft className="size-4" aria-hidden />
          </Button>
          Seite {page} von {pages}
          <Button variant="secondary" size="icon-sm" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Nächste Seite">
            <ChevronRight className="size-4" aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}
