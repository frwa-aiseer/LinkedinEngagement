import { DailyLimitsMap, DraftItem, ProfileId, ProfileMeta, StatusFilter } from '../types/desk';

export const PROFILES: readonly ProfileMeta[] = [
  {
    id: 'moneeb-akhtar',
    name: 'Moneeb Akhtar',
    niche: 'Electrical',
    shortLabel: 'Moneeb Akhtar',
    defaultDailyLimit: 5,
  },
  {
    id: 'farwa-jafar',
    name: 'Farwa Jafar',
    niche: 'AI Engineering',
    shortLabel: 'Farwa Jafar',
    defaultDailyLimit: 5,
  },
  {
    id: 'pycodeai',
    name: 'PycodeAI',
    niche: 'AI Services',
    shortLabel: 'PycodeAI',
    defaultDailyLimit: 5,
  },
] as const;

export const DEFAULT_DAILY_LIMITS: DailyLimitsMap = {
  'moneeb-akhtar': 5,
  'farwa-jafar': 5,
  pycodeai: 5,
};

export const PROFILE_MAP: Record<ProfileId, ProfileMeta> = {
  'moneeb-akhtar': PROFILES[0],
  'farwa-jafar': PROFILES[1],
  pycodeai: PROFILES[2],
};

export function getProfileMeta(id: ProfileId): ProfileMeta {
  return PROFILE_MAP[id] ?? PROFILES[0];
}

export const STATUS_OPTIONS: readonly { value: Exclude<StatusFilter, 'all'>; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'posted', label: 'Posted' },
  { value: 'skipped', label: 'Skipped' },
] as const;

/**
 * Returns local calendar date formatted as YYYY-MM-DD.
 */
export function getTodayLocalDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the current calendar date (YYYY-MM-DD) in Asia/Karachi (PKT, UTC+5).
 */
export function getTodayPktDate(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to UTC+5 calculation if Intl timeZone is unavailable
  }
  const pktMs = now.getTime() + 5 * 60 * 60 * 1000;
  const pkt = new Date(pktMs);
  const year = pkt.getUTCFullYear();
  const month = String(pkt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(pkt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Verifies YYYY-MM-DD is a genuine calendar date (rejects e.g. 2026-02-30 or 2026-13-01).
 */
export function isValidCalendarDate(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return false;
  }
  const [year, month, day] = ymd.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/**
 * Formats an ISO timestamp for Asia/Karachi display.
 */
export function formatPktTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  try {
    return `${date.toLocaleString('en-US', {
      timeZone: 'Asia/Karachi',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })} PKT`;
  } catch {
    return date.toLocaleString();
  }
}

export function formatReadableDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return isoDate;
  }
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Three clearly labeled illustrative starter drafts across all three niches.
 * Intentionally contain NO fabricated LinkedIn URLs and NO fabricated screenshots.
 */
export function createStarterDrafts(scheduledDate: string = getTodayLocalDate()): DraftItem[] {
  const baseTime = new Date().toISOString();

  return [
    {
      id: 'sample-moneeb-electrical-01',
      profileId: 'moneeb-akhtar',
      title: 'Medium-voltage switchgear arc-flash coordination in retrofit industrial substations',
      targetType: 'post',
      sourceUrl: null,
      canonicalTargetKey: null,
      targetReference: null,
      parentUrn: null,
      comment:
        'Great point on clearing time vs. selectivity. In brownfield 11 kV upgrades, we often see incident energy drop by half simply by adding a maintenance-mode relay setting (50/51 instantaneous bypass) rather than oversizing upstream breakers. Have you seen facilities adopt zone-selective interlocking on older switchgear lineups?',
      screenshotDataUrl: null,
      screenshotName: null,
      assignee: 'Moneeb Akhtar',
      status: 'new',
      scheduledDate,
      postedDate: null,
      isSample: true,
      createdAt: baseTime,
      updatedAt: baseTime,
    },
    {
      id: 'sample-farwa-ai-eng-02',
      profileId: 'farwa-jafar',
      title: 'Evaluating structured extraction regressions before upgrading foundation model snapshots',
      targetType: 'reply',
      sourceUrl: null,
      canonicalTargetKey: null,
      targetReference: null,
      parentUrn: null,
      comment:
        'Strongly agree with separating schema compliance from factual recall in the eval harness. Even a 2% drift on edge-case null fields breaks downstream pipelines silently if teams only track average F1. Keeping a frozen 150-case golden set with failure diffs per prompt commit has saved us multiple rollbacks.',
      screenshotDataUrl: null,
      screenshotName: null,
      assignee: 'Farwa Jafar',
      status: 'assigned',
      scheduledDate,
      postedDate: null,
      isSample: true,
      createdAt: baseTime,
      updatedAt: baseTime,
    },
    {
      id: 'sample-pycodeai-services-03',
      profileId: 'pycodeai',
      title: 'Why fixed-milestone AI pilots with human review gates outperform open-ended PoCs',
      targetType: 'post',
      sourceUrl: null,
      canonicalTargetKey: null,
      targetReference: null,
      parentUrn: null,
      comment:
        'This mirrors what we see with ops teams adopting AI workflows: the bottleneck is rarely model capability—it is clear handoff boundaries. Scoping a 3-week pilot around one measurable queue with explicit human approval checkpoints turns skeptics into champions far faster than a broad "autonomous agent" pitch.',
      screenshotDataUrl: null,
      screenshotName: null,
      assignee: '',
      status: 'new',
      scheduledDate,
      postedDate: null,
      isSample: true,
      createdAt: baseTime,
      updatedAt: baseTime,
    },
  ];
}
