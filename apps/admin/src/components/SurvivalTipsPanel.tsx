'use client';

import { useEffect, useState } from 'react';
import { Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import {
  Badge,
  Button,
  Callout,
  Card,
  Chip,
  ChipRow,
  EmptyState,
  Field,
  Select,
  Skeleton,
  Switch,
  Textarea,
  useConfirm,
  useToast,
} from '@schichtplan/ui';
import { SUPPORTED_LOCALES, type AppLocale, type OrganizationType, type SurvivalTipDto } from '@schichtplan/shared';
import { api, errorMessage, send } from '../lib/api';
import { ORGANIZATION_TYPES, organizationLabel, type OrgFilter } from '../lib/organizations';

const LOCALE_LABELS: Record<AppLocale, string> = { de: 'Deutsch', fr: 'Französisch', it: 'Italienisch', en: 'Englisch' };
const MAX_LENGTH = 300;

type Scope = 'all' | 'selected';

interface Draft {
  id: string | null;
  text: string;
  scope: Scope;
  organizations: OrganizationType[];
  locale: AppLocale | '';
  isActive: boolean;
}

const emptyDraft = (): Draft => ({
  id: null,
  text: '',
  scope: 'all',
  organizations: [],
  locale: '',
  isActive: true,
});

/** Für welche Verbände gilt die Weisheit? (leer = alle) */
const appliesTo = (tip: SurvivalTipDto, filter: OrgFilter) =>
  filter === 'ALL' || tip.organizations.length === 0 || tip.organizations.includes(filter);

function ScopeBadges({ tip }: { tip: SurvivalTipDto }) {
  return (
    <>
      {tip.organizations.length === 0 ? (
        <Badge tone="accent">Alle Verbände</Badge>
      ) : (
        tip.organizations.map((org) => <Badge key={org}>{organizationLabel(org, true)}</Badge>)
      )}
      <Badge>{tip.locale ? LOCALE_LABELS[tip.locale] : 'Alle Sprachen'}</Badge>
      {!tip.isActive && <Badge tone="warning">Pausiert</Badge>}
    </>
  );
}

/**
 * Überlebensweisheiten der 404-Seite: Texte anlegen und festlegen, ob sie für einen, mehrere oder alle
 * Verbände (und welche Sprache) gelten. Sie erscheinen zusätzlich zu den eingebauten Weisheiten.
 */
export function SurvivalTipsPanel() {
  const toast = useToast();
  const confirm = useConfirm();
  const [tips, setTips] = useState<SurvivalTipDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<OrgFilter>('ALL');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    void reload;
    const controller = new AbortController();
    api<SurvivalTipDto[]>('/api/admin/survival-tips', { signal: controller.signal })
      .then((result) => {
        setTips(result);
        setError(null);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [reload]);

  const draftError =
    draft && draft.scope === 'selected' && draft.organizations.length === 0
      ? 'Mindestens einen Verband auswählen oder «Alle Verbände» wählen.'
      : null;

  const save = async () => {
    if (!draft || draftError) return;
    setSaving(true);
    const body = {
      text: draft.text.trim(),
      organizations: draft.scope === 'all' ? [] : draft.organizations,
      locale: draft.locale || null,
      isActive: draft.isActive,
    };
    try {
      if (draft.id) await send(`/api/admin/survival-tips/${draft.id}`, 'PUT', body);
      else await send('/api/admin/survival-tips', 'POST', body);
      toast({ title: draft.id ? 'Weisheit gespeichert' : 'Weisheit angelegt', tone: 'success' });
      setDraft(null);
      setReload((n) => n + 1);
    } catch (err) {
      toast({ title: 'Nicht gespeichert', description: errorMessage(err), tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (tip: SurvivalTipDto) => {
    try {
      await send(`/api/admin/survival-tips/${tip.id}`, 'PUT', {
        text: tip.text,
        organizations: tip.organizations,
        locale: tip.locale,
        isActive: !tip.isActive,
      });
      setReload((n) => n + 1);
    } catch (err) {
      toast({ title: 'Nicht gespeichert', description: errorMessage(err), tone: 'error' });
    }
  };

  const remove = async (tip: SurvivalTipDto) => {
    const ok = await confirm({
      title: 'Weisheit löschen?',
      description: `«${tip.text}» erscheint danach nicht mehr auf der 404-Seite.`,
      confirmLabel: 'Löschen',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await send(`/api/admin/survival-tips/${tip.id}`, 'DELETE');
      toast({ title: 'Weisheit gelöscht', tone: 'success' });
      if (draft?.id === tip.id) setDraft(null);
      setReload((n) => n + 1);
    } catch (err) {
      toast({ title: 'Nicht gelöscht', description: errorMessage(err), tone: 'error' });
    }
  };

  const edit = (tip: SurvivalTipDto) => {
    setDraft({
      id: tip.id,
      text: tip.text,
      scope: tip.organizations.length === 0 ? 'all' : 'selected',
      organizations: tip.organizations,
      locale: tip.locale ?? '',
      isActive: tip.isActive,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleOrg = (org: OrganizationType) =>
    setDraft((d) =>
      d
        ? {
            ...d,
            organizations: d.organizations.includes(org)
              ? d.organizations.filter((o) => o !== org)
              : [...d.organizations, org],
          }
        : d
    );

  const visible = (tips ?? []).filter((tip) => appliesTo(tip, filter));
  const count = (f: OrgFilter) => tips?.filter((tip) => tip.isActive && appliesTo(tip, f)).length;

  return (
    <div className="space-y-6">
      <Callout tone="info" title="So funktionieren die Weisheiten">
        Die 404-Seite zeigt immer die eingebauten Überlebensweisheiten. Was du hier anlegst, kommt dazu, und zwar nur
        auf den Domains der gewählten Verbände und in der gewählten Sprache. Der Titel passt sich dem Verband an (z. B.
        «Pfadi-Überlebensweisheit»).
      </Callout>

      {draft ? (
        <Card className="space-y-5 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-fg">
              {draft.id ? 'Weisheit bearbeiten' : 'Neue Weisheit'}
            </h2>
            <Button variant="ghost" size="icon-sm" onClick={() => setDraft(null)} aria-label="Formular schliessen">
              <X className="size-4" aria-hidden />
            </Button>
          </div>

          <Field label="Text" required hint={`${draft.text.length}/${MAX_LENGTH} Zeichen, nur Text (kein HTML)`}>
            <Textarea
              value={draft.text}
              maxLength={MAX_LENGTH}
              rows={3}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              placeholder="z. B. Wer das Zelt bei Regen aufstellt, schläft am trockensten."
            />
          </Field>

          <fieldset className="space-y-3 border-0 p-0">
            <legend className="mb-2 text-[13px] font-semibold text-fg">Gilt für</legend>
            <ChipRow>
              <Chip selected={draft.scope === 'all'} onClick={() => setDraft({ ...draft, scope: 'all' })}>
                Alle Verbände
              </Chip>
              <Chip selected={draft.scope === 'selected'} onClick={() => setDraft({ ...draft, scope: 'selected' })}>
                Einzelne Verbände
              </Chip>
            </ChipRow>
            {draft.scope === 'selected' && (
              <div className="space-y-2">
                <p className="text-xs text-fg-subtle">Einen oder mehrere auswählen:</p>
                <ChipRow>
                  {ORGANIZATION_TYPES.map((org) => (
                    <Chip key={org} selected={draft.organizations.includes(org)} onClick={() => toggleOrg(org)}>
                      {organizationLabel(org, true)}
                    </Chip>
                  ))}
                </ChipRow>
                {draftError && <p className="text-xs font-medium text-danger-ink">{draftError}</p>}
              </div>
            )}
          </fieldset>

          <Field label="Sprache" hint="Nur in dieser Sprache anzeigen, oder in allen.">
            <Select
              value={draft.locale}
              onChange={(e) => setDraft({ ...draft, locale: e.target.value as AppLocale | '' })}
            >
              <option value="">Alle Sprachen</option>
              {SUPPORTED_LOCALES.map((l) => (
                <option key={l} value={l}>
                  {LOCALE_LABELS[l]}
                </option>
              ))}
            </Select>
          </Field>

          <Switch
            checked={draft.isActive}
            onChange={(isActive) => setDraft({ ...draft, isActive })}
            label="Aktiv"
            description="Pausierte Weisheiten bleiben gespeichert, erscheinen aber nicht."
          />

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setDraft(null)}>
              Abbrechen
            </Button>
            <Button onClick={save} disabled={saving || draft.text.trim().length < 3 || Boolean(draftError)}>
              {draft.id ? 'Speichern' : 'Anlegen'}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="flex justify-end">
          <Button onClick={() => setDraft(emptyDraft())}>
            <Plus className="size-4" aria-hidden />
            Neue Weisheit
          </Button>
        </div>
      )}

      <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-2 border-0 p-0" aria-label="Verband">
        <span className="text-2xs font-semibold uppercase tracking-wider text-fg-subtle">Sichtbar bei</span>
        <ChipRow>
          <Chip selected={filter === 'ALL'} count={count('ALL')} onClick={() => setFilter('ALL')}>
            Alle
          </Chip>
          {ORGANIZATION_TYPES.map((org) => (
            <Chip key={org} selected={filter === org} count={count(org)} onClick={() => setFilter(org)}>
              {organizationLabel(org, true)}
            </Chip>
          ))}
        </ChipRow>
      </fieldset>

      {error && <Callout tone="danger">{error}</Callout>}

      {!tips && !error ? (
        <div className="space-y-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Sparkles aria-hidden />}
          title="Noch keine eigenen Weisheiten"
          description="Die 404-Seite zeigt bis dahin nur die eingebauten Texte."
        />
      ) : (
        <ul className="space-y-3">
          {visible.map((tip) => (
            <li key={tip.id}>
              <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <p className={tip.isActive ? 'text-sm text-fg' : 'text-sm text-fg-subtle line-through'}>
                    {tip.text}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <ScopeBadges tip={tip} />
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Switch
                    size="sm"
                    checked={tip.isActive}
                    onChange={() => void toggleActive(tip)}
                    ariaLabel={tip.isActive ? 'Weisheit pausieren' : 'Weisheit aktivieren'}
                  />
                  <Button variant="ghost" size="icon-sm" onClick={() => edit(tip)} aria-label="Bearbeiten">
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => void remove(tip)} aria-label="Löschen">
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
