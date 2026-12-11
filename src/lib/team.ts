import {
  DraftItem,
  ProfileId,
  SocialAccount,
  SocialPlatform,
  TeamMember,
} from '../types/desk';
import { resolveDraftAccountId, resolveDraftPlatform } from './accounts';
import { getProfileMeta } from './starterData';

export const TEAM_ROSTER: readonly TeamMember[] = [
  'Ammara Akhtar',
  'Farwa Jafar',
  'Nimra Akhtar',
  'Moneeb Akhtar',
  'Arooj Fatima',
] as const;

export const DEFAULT_ASSIGNEE: TeamMember = 'Ammara Akhtar';

const TEAM_ROSTER_SET = new Set<string>(TEAM_ROSTER);

export function isKnownTeamMember(value: string): value is TeamMember {
  return TEAM_ROSTER_SET.has(value.trim());
}

/**
 * Returns a valid existing assignment if present, or defaults any unassigned draft to Ammara Akhtar.
 * Never overwrites a valid prior assignment.
 */
export function resolveAssigneeOrDefault(rawAssignee: string | null | undefined): string {
  const trimmed = (rawAssignee ?? '').trim();
  if (!trimmed) {
    return DEFAULT_ASSIGNEE;
  }
  return trimmed;
}

/**
 * True when a draft is an active/uncompleted incoming reply task (urgent / high priority).
 * Completed (posted) and skipped replies do NOT qualify as urgent.
 */
export function isUrgentReply(item: Pick<DraftItem, 'targetType' | 'status'>): boolean {
  return item.targetType === 'reply' && item.status !== 'posted' && item.status !== 'skipped';
}

function getPriorityRank(item: Pick<DraftItem, 'targetType' | 'status'>): number {
  if (item.status === 'posted' || item.status === 'skipped') {
    return 2;
  }
  if (item.targetType === 'reply') {
    return 0;
  }
  return 1;
}

/**
 * Stable priority sort:
 * 0. Uncompleted incoming reply tasks (target_type = reply, status = new/assigned)
 * 1. Uncompleted top-level comments (target_type = post, status = new/assigned)
 * 2. Completed (posted) and skipped items (never occupy the urgent section)
 * Preserves relative order within each tier.
 */
export function sortDraftsByPriority(drafts: DraftItem[]): DraftItem[] {
  return drafts
    .map((item, originalIndex) => ({ item, originalIndex }))
    .sort((a, b) => {
      const rankDiff = getPriorityRank(a.item) - getPriorityRank(b.item);
      if (rankDiff !== 0) {
        return rankDiff;
      }
      return a.originalIndex - b.originalIndex;
    })
    .map((entry) => entry.item);
}

/**
 * Extracts a YYYY-MM month key from a genuine completion date (completedDatePkt).
 * Returns null for legacy posted records that lack a recorded completion timestamp/date.
 */
export function getRecordedCompletionMonthPkt(item: DraftItem): string | null {
  if (item.status !== 'posted') {
    return null;
  }
  if (item.completedDatePkt && /^\d{4}-\d{2}-\d{2}$/.test(item.completedDatePkt)) {
    return item.completedDatePkt.slice(0, 7);
  }
  return null;
}

export function formatMonthPktLabel(yearMonth: string): string {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
    return yearMonth;
  }
  const [year, month] = yearMonth.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, 1));
  return d.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
}

export function getAvailablePktMonths(drafts: DraftItem[], todayPktDate: string): string[] {
  const months = new Set<string>();
  const currentMonth = todayPktDate.slice(0, 7);
  if (/^\d{4}-\d{2}$/.test(currentMonth)) {
    months.add(currentMonth);
  }
  for (const item of drafts) {
    const completedMonth = getRecordedCompletionMonthPkt(item);
    if (completedMonth) {
      months.add(completedMonth);
    }
  }
  return Array.from(months).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
}

export interface TeamMemberActivityRow {
  member: TeamMember;
  assignedOpen: number;
  openReplies: number;
  doneInMonth: number;
  postedCommentsInMonth: number;
  postedRepliesInMonth: number;
}

export interface BrandBreakdownRow {
  profileId: ProfileId;
  brandName: string;
  openCount: number;
  doneInMonth: number;
  postedCommentsInMonth: number;
  postedRepliesInMonth: number;
}

export interface AccountBreakdownRow {
  accountId: string;
  label: string;
  platform: SocialPlatform;
  openCount: number;
  doneInMonth: number;
}

export interface TeamActivityReport {
  monthPkt: string;
  totalOpen: number;
  totalDoneInMonth: number;
  totalPostedCommentsInMonth: number;
  totalPostedRepliesInMonth: number;
  legacyUnknownPostedCount: number;
  legacyUnknownActorInMonthCount: number;
  byMember: TeamMemberActivityRow[];
  byBrand: BrandBreakdownRow[];
  byAccount: AccountBreakdownRow[];
}

export interface TeamActivityFilters {
  monthPkt: string;
  brandFilter: 'all' | ProfileId;
  accountFilter: 'all' | string;
}

/**
 * Computes monthly PKT Team Activity metrics.
 * - Completed attribution uses immutable `completedBy` (distinct from social posting brand/profile).
 * - Monthly completed counts use logged `completedDatePkt` (YYYY-MM).
 * - Legacy posted records lacking `completedDatePkt` are counted honestly under `legacyUnknownPostedCount`
 *   and never assigned an invented completion date.
 */
export function computeTeamActivityReport(
  drafts: DraftItem[],
  accounts: SocialAccount[],
  filters: TeamActivityFilters,
): TeamActivityReport {
  const accountMap = new Map<string, SocialAccount>();
  for (const acct of accounts) {
    accountMap.set(acct.id, acct);
  }

  const memberMap = new Map<TeamMember, TeamMemberActivityRow>();
  for (const member of TEAM_ROSTER) {
    memberMap.set(member, {
      member,
      assignedOpen: 0,
      openReplies: 0,
      doneInMonth: 0,
      postedCommentsInMonth: 0,
      postedRepliesInMonth: 0,
    });
  }

  const brandMap = new Map<ProfileId, BrandBreakdownRow>();
  for (const pid of ['moneeb-akhtar', 'farwa-jafar', 'pycodeai'] as ProfileId[]) {
    brandMap.set(pid, {
      profileId: pid,
      brandName: getProfileMeta(pid).name,
      openCount: 0,
      doneInMonth: 0,
      postedCommentsInMonth: 0,
      postedRepliesInMonth: 0,
    });
  }

  const acctBreakdownMap = new Map<string, AccountBreakdownRow>();
  for (const acct of accounts) {
    acctBreakdownMap.set(acct.id, {
      accountId: acct.id,
      label: `${acct.ownerBrand}`,
      platform: acct.platform,
      openCount: 0,
      doneInMonth: 0,
    });
  }

  let totalOpen = 0;
  let totalDoneInMonth = 0;
  let totalPostedCommentsInMonth = 0;
  let totalPostedRepliesInMonth = 0;
  let legacyUnknownPostedCount = 0;
  let legacyUnknownActorInMonthCount = 0;

  for (const item of drafts) {
    const resolvedAccountId = resolveDraftAccountId(item, accounts);
    const resolvedPlatform = resolveDraftPlatform(item, accounts);

    if (filters.brandFilter !== 'all' && item.profileId !== filters.brandFilter) {
      continue;
    }
    if (filters.accountFilter !== 'all' && resolvedAccountId !== filters.accountFilter) {
      continue;
    }

    if (!acctBreakdownMap.has(resolvedAccountId)) {
      const linked = accountMap.get(resolvedAccountId);
      acctBreakdownMap.set(resolvedAccountId, {
        accountId: resolvedAccountId,
        label: linked ? linked.ownerBrand : getProfileMeta(item.profileId).name,
        platform: resolvedPlatform,
        openCount: 0,
        doneInMonth: 0,
      });
    }

    const brandRow = brandMap.get(item.profileId);
    const acctRow = acctBreakdownMap.get(resolvedAccountId);

    if (item.status === 'new' || item.status === 'assigned') {
      totalOpen += 1;
      if (brandRow) brandRow.openCount += 1;
      if (acctRow) acctRow.openCount += 1;

      const effectiveAssignee = resolveAssigneeOrDefault(item.assignee);
      if (isKnownTeamMember(effectiveAssignee)) {
        const mRow = memberMap.get(effectiveAssignee)!;
        mRow.assignedOpen += 1;
        if (item.targetType === 'reply') {
          mRow.openReplies += 1;
        }
      }
      continue;
    }

    if (item.status === 'posted') {
      const completedMonth = getRecordedCompletionMonthPkt(item);
      if (!completedMonth) {
        legacyUnknownPostedCount += 1;
        continue;
      }

      if (completedMonth !== filters.monthPkt) {
        continue;
      }

      totalDoneInMonth += 1;
      if (item.targetType === 'reply') {
        totalPostedRepliesInMonth += 1;
      } else {
        totalPostedCommentsInMonth += 1;
      }

      if (brandRow) {
        brandRow.doneInMonth += 1;
        if (item.targetType === 'reply') {
          brandRow.postedRepliesInMonth += 1;
        } else {
          brandRow.postedCommentsInMonth += 1;
        }
      }

      if (acctRow) {
        acctRow.doneInMonth += 1;
      }

      const actor = (item.completedBy ?? '').trim();
      if (actor && isKnownTeamMember(actor)) {
        const mRow = memberMap.get(actor)!;
        mRow.doneInMonth += 1;
        if (item.targetType === 'reply') {
          mRow.postedRepliesInMonth += 1;
        } else {
          mRow.postedCommentsInMonth += 1;
        }
      } else {
        legacyUnknownActorInMonthCount += 1;
      }
    }
  }

  return {
    monthPkt: filters.monthPkt,
    totalOpen,
    totalDoneInMonth,
    totalPostedCommentsInMonth,
    totalPostedRepliesInMonth,
    legacyUnknownPostedCount,
    legacyUnknownActorInMonthCount,
    byMember: TEAM_ROSTER.map((m) => memberMap.get(m)!),
    byBrand: Array.from(brandMap.values()),
    byAccount: Array.from(acctBreakdownMap.values()),
  };
}
