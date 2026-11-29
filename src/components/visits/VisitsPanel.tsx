import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Platform, Text, View } from 'react-native';
import { CalendarDays, Plus, WifiOff } from 'lucide-react-native';
import { useAuth } from '@/auth/AuthContext';
import {
  AppText,
  Button,
  Card,
  DualRoleGradientSurface,
  IconBadge,
  NoticeBanner,
  SectionHeader,
  type SelectOption,
} from '@/components/ds';
import type { Visit } from '@/database/models';
import { captureLocalWriteToken, type LocalWriteToken } from '@/database/localWrites';
import {
  createVisit,
  deleteVisit,
  isVisitPendingSync,
  updateVisit,
} from '@/database/repositories/visits';
import { todayIso } from '@/domain/recurrence';
import { formatAttendee, timeOfDay, upcomingVisits, type VisitInput } from '@/domain/visits';
import type { CareCircleMemberItem } from '@/hooks/useCareMemberships';
import { useVisitAttendees } from '@/hooks/useVisitAttendees';
import type { VisitsState } from '@/hooks/useVisits';
import { runSyncSafe } from '@/services/syncService';
import { iconSizes, iconStrokes, radii, useRoleTheme } from '@/theme';
import { VisitCard } from './VisitCard';
import { VisitDetailSheet } from './VisitDetailSheet';
import { VisitFormSheet } from './VisitFormSheet';

type Props = {
  canCoordinate: boolean;
  canCaregive?: boolean;
  offline: boolean;
  state: VisitsState;
  members: CareCircleMemberItem[];
  /** True while the circle memberships of this elderly are still loading from the database. */
  membersLoading: boolean;
  onSaved: (message: string) => void;
};

type FormState = { visit: Visit | null; token: LocalWriteToken; contextKey: string };

type DeleteCopy = { title: string; message: string; cancel: string; confirm: string };

function confirmDelete(copy: DeleteCopy, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(copy.message)) {
      onConfirm();
    }
    return;
  }
  Alert.alert(copy.title, copy.message, [
    { text: copy.cancel, style: 'cancel' },
    { text: copy.confirm, style: 'destructive', onPress: onConfirm },
  ]);
}

/** Re-evaluates "upcoming" every minute so finished visits leave the list on their own. */
function useNow(): { today: string; nowTime: string } {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return { today: todayIso(), nowTime: timeOfDay(now) };
}

export function VisitsPanel({
  canCoordinate,
  canCaregive = false,
  offline,
  state,
  members,
  membersLoading,
  onSaved,
}: Props) {
  const theme = useRoleTheme();
  const { t } = useTranslation(['shifts', 'common', 'errors']);
  const isDualRole = canCoordinate && canCaregive;
  const showDualEmptyIcon = isDualRole || (!canCoordinate && !canCaregive);
  const { user } = useAuth();
  const { visits, elderlyId, userId, lastSyncedAt, isLoading } = state;
  const { today, nowTime } = useNow();
  const contextKey = userId && elderlyId ? `${userId}|${elderlyId}` : null;

  const [form, setForm] = useState<FormState | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [isSaving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [boundKey, setBoundKey] = useState(contextKey);

  // Changing person or account closes any open sheet (render-time adjust).
  if (boundKey !== contextKey) {
    setBoundKey(contextKey);
    setForm(null);
    setDetailId(null);
    setFormError(null);
    setActionError(null);
    setSaving(false);
  }

  const upcoming = useMemo(() => upcomingVisits(visits, today, nowTime), [visits, today, nowTime]);
  const detail = detailId ? (visits.find((visit) => visit.id === detailId) ?? null) : null;

  const { candidates, isLoading: candidatesLoading } = useVisitAttendees(
    elderlyId,
    members,
    membersLoading,
  );

  const membersById = useMemo(() => {
    const map = new Map<string, { fullName: string; roles: readonly string[] }>();
    for (const member of members) {
      map.set(member.userId, member);
    }
    for (const candidate of candidates) {
      map.set(candidate.userId, candidate);
    }
    return map;
  }, [members, candidates]);

  const candidateIds = useMemo(() => new Set(candidates.map((c) => c.userId)), [candidates]);
  // Ready when someone can be assigned. Otherwise, before the first download of this circle the
  // memberships are simply missing; after it, the circle really has no active members.
  const circleDownloaded = lastSyncedAt !== null;
  const membersReady = !candidatesLoading && candidates.length > 0;
  const membersMessage = membersReady
    ? null
    : candidatesLoading
      ? t('visits.members.loading')
      : !circleDownloaded
        ? offline
          ? t('visits.members.connectToDownload')
          : t('visits.members.downloading')
        : t('visits.members.none');
  const isMembersWarning = Boolean(
    membersMessage && !candidatesLoading && (offline || circleDownloaded),
  );

  const membershipByUser = useMemo(
    () => new Map(members.map((member) => [member.userId, member] as const)),
    [members],
  );
  // Same rule as sync: only attendees with membership rows (none active) are held for review.
  const needsReview = (visit: Visit) =>
    canCoordinate &&
    isVisitPendingSync(visit) &&
    membershipByUser.has(visit.attendeeId) &&
    !candidateIds.has(visit.attendeeId);

  const attendeeOptions = useMemo<SelectOption[]>(
    () =>
      candidates.map((candidate) => ({
        value: candidate.userId,
        label: formatAttendee(candidate),
        description: candidate.isCurrentUser ? t('visits.you') : undefined,
      })),
    [candidates, t],
  );

  function openForm(visit: Visit | null) {
    if (!userId || !elderlyId || !contextKey) {
      return;
    }
    setDetailId(null);
    setFormError(null);
    setForm({ visit, token: captureLocalWriteToken(userId, elderlyId), contextKey });
  }

  async function submit(input: VisitInput) {
    if (!user || !elderlyId || !form || form.contextKey !== contextKey) {
      setForm(null);
      setActionError(t('errors:localWrite.careContextChanged'));
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (form.visit) {
        await updateVisit(user, form.visit, input, form.token, today);
      } else {
        await createVisit(user, elderlyId, input, form.token, today);
      }
      setForm(null);
      onSaved(offline ? t('visits.toast.savedOffline') : t('visits.toast.saved'));
      // Background push; never blocks the UI or shows network errors here.
      void runSyncSafe();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : t('visits.errors.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  function remove(visit: Visit) {
    if (!user || !userId || !elderlyId || !contextKey) {
      return;
    }
    const token = captureLocalWriteToken(userId, elderlyId);
    const openedKey = contextKey;
    const copy = {
      title: t('visits.delete.title'),
      message: t('visits.delete.message', { title: visit.title }),
      cancel: t('common:actions.cancel'),
      confirm: t('common:actions.delete'),
    };
    confirmDelete(copy, () => {
      void (async () => {
        try {
          if (openedKey !== contextKey) {
            throw new Error(t('errors:localWrite.careContextChanged'));
          }
          await deleteVisit(user, visit, token);
          setDetailId(null);
          onSaved(t('visits.toast.deleted'));
          void runSyncSafe();
        } catch (error) {
          setActionError(error instanceof Error ? error.message : t('visits.errors.deleteFailed'));
        }
      })();
    });
  }

  const neverDownloaded = lastSyncedAt === null && visits.length === 0;
  const canCreateVisit = Boolean(canCoordinate && elderlyId && !isLoading && membersReady);

  return (
    <View className="gap-4">
      <View className="flex-row flex-wrap items-center justify-between gap-3">
        <SectionHeader
          title={t('visits.panel.title')}
          subtitle={
            canCoordinate ? t('visits.panel.subtitleCoordinator') : t('visits.panel.subtitle')
          }
          className="min-w-[180px] flex-1"
        />
        {canCoordinate ? (
          <Button
            label={t('visits.newVisit')}
            accessibilityLabel={t('visits.newVisit')}
            variant="brand"
            size="sm"
            leftIcon={<Plus size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />}
            disabled={!canCreateVisit}
            onPress={() => openForm(null)}
          />
        ) : null}
      </View>

      {canCoordinate && elderlyId && !isLoading && membersMessage ? (
        isMembersWarning ? (
          <View accessibilityLiveRegion="polite">
            <NoticeBanner message={membersMessage} />
          </View>
        ) : (
          <Text
            accessibilityLiveRegion="polite"
            className="font-sans text-[13px] leading-[18px] text-ink-muted"
          >
            {membersMessage}
          </Text>
        )
      ) : null}

      {actionError ? (
        <View
          accessibilityRole="alert"
          className="rounded-compact border border-red-200 bg-red-50 px-3.5 py-2.5"
        >
          <AppText variant="body2" tone="danger">
            {actionError}
          </AppText>
        </View>
      ) : null}

      {isLoading ? (
        <View className="items-center gap-2.5 py-10">
          <ActivityIndicator color={theme.brand.primary} />
          <Text className="font-sans text-[13px] text-ink-muted">{t('visits.panel.loading')}</Text>
        </View>
      ) : elderlyId === null ? (
        <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
          {showDualEmptyIcon ? (
            // TODO(dual-role-gradient): provisional, revisar estilo final
            <DualRoleGradientSurface
              tone="soft"
              borderRadius={radii.full}
              className="items-center justify-center"
              style={{ width: 52, height: 52 }}
            >
              <View style={{ position: 'relative', zIndex: 1 }}>
                <CalendarDays
                  size={iconSizes.md}
                  color={theme.brand.dark}
                  strokeWidth={iconStrokes.regular}
                />
              </View>
            </DualRoleGradientSurface>
          ) : (
            <IconBadge
              size={52}
              tone="brand"
              icon={
                <CalendarDays
                  size={iconSizes.md}
                  color={theme.brand.dark}
                  strokeWidth={iconStrokes.regular}
                />
              }
            />
          )}
          <AppText
            variant="subtitle"
            tone="brandDark"
            accessibilityRole="header"
            className="text-center"
          >
            {t('screen.noElderly.title')}
          </AppText>
          <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
            {t('visits.panel.noElderlyBody')}
          </Text>
        </Card>
      ) : neverDownloaded ? (
        offline ? (
          <Card
            variant="outlined"
            className="items-center gap-3 rounded-card p-6"
            accessibilityRole="alert"
          >
            <IconBadge
              size={52}
              tone="warning"
              icon={
                <WifiOff
                  size={iconSizes.md}
                  color={theme.neutral.ink}
                  strokeWidth={iconStrokes.regular}
                />
              }
            />
            <AppText
              variant="subtitle"
              tone="brandDark"
              accessibilityRole="header"
              className="text-center"
            >
              {t('screen.notDownloadedTitle')}
            </AppText>
            <Text
              accessibilityLiveRegion="polite"
              className="text-center font-sans text-[14px] leading-[20px] text-ink-muted"
            >
              {t('sync.notDownloaded')}
            </Text>
          </Card>
        ) : (
          <View className="items-center gap-2.5 py-10">
            <ActivityIndicator color={theme.brand.primary} />
            <Text className="font-sans text-[13px] text-ink-muted">
              {t('visits.panel.downloading')}
            </Text>
          </View>
        )
      ) : upcoming.length === 0 ? (
        <Card variant="outlined" className="items-center gap-3 rounded-card p-6">
          <IconBadge
            size={52}
            tone="brand"
            icon={
              <CalendarDays
                size={iconSizes.md}
                color={theme.brand.dark}
                strokeWidth={iconStrokes.regular}
              />
            }
          />
          <AppText
            variant="subtitle"
            tone="brandDark"
            accessibilityRole="header"
            className="text-center"
          >
            {t('visits.panel.emptyTitle')}
          </AppText>
          <Text className="text-center font-sans text-[14px] leading-[20px] text-ink-muted">
            {t('visits.panel.emptyBody')}
          </Text>
          {canCreateVisit ? (
            <Button
              label={t('visits.newVisit')}
              variant="brand"
              size="sm"
              leftIcon={
                <Plus size={15} color={theme.brand.dark} strokeWidth={iconStrokes.regular} />
              }
              className="mt-1 self-center"
              onPress={() => openForm(null)}
            />
          ) : null}
        </Card>
      ) : (
        <View className="gap-3">
          {upcoming.map((visit) => (
            <VisitCard
              key={visit.id}
              visit={visit}
              pendingSync={isVisitPendingSync(visit)}
              needsReview={needsReview(visit)}
              dualRole={isDualRole}
              onPress={() => setDetailId(visit.id)}
            />
          ))}
        </View>
      )}

      {detail ? (
        <VisitDetailSheet
          key={`detail|${contextKey}|${detail.id}`}
          visit={detail}
          today={today}
          attendeeLabel={formatAttendee(membersById.get(detail.attendeeId))}
          pendingSync={isVisitPendingSync(detail)}
          needsReview={needsReview(detail)}
          editBlockedMessage={membersMessage}
          canEdit={canCoordinate}
          onClose={() => setDetailId(null)}
          onEdit={() => openForm(detail)}
          onDelete={() => remove(detail)}
        />
      ) : null}

      {canCoordinate && form && form.contextKey === contextKey ? (
        <VisitFormSheet
          key={`form|${form.contextKey}|${form.visit?.id ?? 'new'}`}
          visit={form.visit}
          today={today}
          attendeeOptions={attendeeOptions}
          existing={visits}
          isSaving={isSaving}
          errorMessage={formError}
          onSubmit={(input) => void submit(input)}
          onClose={() => {
            if (!isSaving) {
              setForm(null);
            }
          }}
        />
      ) : null}
    </View>
  );
}
