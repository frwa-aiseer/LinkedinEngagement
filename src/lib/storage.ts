import {
  DailyFeedConfig,
  DailyLimitsMap,
  DraftItem,
  DraftSourceKind,
  DraftStatus,
  ProfileId,
  ProfileLimitUsage,
  SocialPlatform,
  TargetType,
} from '../types/desk';
import { DEFAULT_LINKEDIN_ACCOUNT_IDS, validateTargetUrlForPlatform } from './accounts';
import { DEFAULT_DAILY_LIMITS, getTodayPktDate, PROFILES } from './starterData';
import { resolveAssigneeOrDefault } from './team';
import { isSafeImageDataUrl } from './validators';

const STORAGE_KEY = 'omnirank_engagement_desk_v1';
const LIMITS_STORAGE_KEY = 'omnirank_daily_limits_v1';
const FEED_CONFIG_STORAGE_KEY = 'omnirank_daily_feed_config_v1';

const VALID_PROFILES = new Set<ProfileId>(['moneeb-akhtar', 'farwa-jafar', 'pycodeai']);
const VALID_TARGET_TYPES = new Set<TargetType>(['post', 'reply']);
const VALID_STATUSES = new Set<DraftStatus>(['new', 'assigned', 'posted', 'skipped']);
const VALID_SOURCE_KINDS = new Set<DraftSourceKind>(['manual', 'sheet-feed']);
const VALID_PLATFORMS = new Set<SocialPlatform>([
  'linkedin',
  'facebook',
  'youtube',
  'instagram',
  'x',
]);
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SPREADSHEET_ID_PATTERN = /^[A-Za-z0-9-_]{15,120}$/;

const LEGACY_TEST_RECORD_IDS = new Set([
  'setup-test-2026-12-10',
  'sheet-setup-test-2026-12-10',
  'draft-26fc6324-2b07-4038-9806-a52c9df94851',
]);

const LEGACY_TEST_FEED_ROW_IDS = new Set([
  'setup-test-2026-12-10',
  'draft-26fc6324-2b07-4038-9806-a52c9df94851',
]);

export const GUARDED_DUPLICATE_MONEEB_STABLE_ID = 'Moneeb Akhtar:linkedin:7533123112112922624';
export const GUARDED_DUPLICATE_MONEEB_ACTIVITY_ID = '7533123112112922624';

function isLegacySeedOrTestRecord(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') {
    return false;
  }
  const record = raw as Record<string, unknown>;
  const id = typeof record.id === 'string' ? record.id.trim() : '';
  const feedRowId = typeof record.feedRowId === 'string' ? record.feedRowId.trim() : '';

  if (id.startsWith('sample-')) {
    return true;
  }
  if (record.isSample === true) {
    return true;
  }
  if (
    LEGACY_TEST_RECORD_IDS.has(id) ||
    (feedRowId !== '' && LEGACY_TEST_FEED_ROW_IDS.has(feedRowId))
  ) {
    return true;
  }

  return isPendingGuardedMoneebDuplicate(record);
}

/**
 * Identifies ONLY the cached imported duplicate Moneeb top-level post draft
 * (stable id Moneeb Akhtar:linkedin:7533123112112922624, often prefixed sheet-,
 * or exact activity ID 7533123112112922624) when pending (NOT posted history, NOT replies).
 */
export function isPendingGuardedMoneebDuplicate(record: Record<string, unknown>): boolean {
  const status = typeof record.status === 'string' ? record.status.trim().toLowerCase() : 'new';
  // NEVER remove legitimate posted history (or skipped history)
  if (status === 'posted' || status === 'skipped') {
    return false;
  }

  const targetType =
    typeof record.targetType === 'string' ? record.targetType.trim().toLowerCase() : 'post';
  // NEVER affect reply targets
  if (targetType === 'reply') {
    return false;
  }

  const id = typeof record.id === 'string' ? record.id.trim() : '';
  const feedRowId = typeof record.feedRowId === 'string' ? record.feedRowId.trim() : '';

  if (
    id === GUARDED_DUPLICATE_MONEEB_STABLE_ID ||
    id === `sheet-${GUARDED_DUPLICATE_MONEEB_STABLE_ID}` ||
    feedRowId === GUARDED_DUPLICATE_MONEEB_STABLE_ID
  ) {
    return true;
  }

  const profileId = typeof record.profileId === 'string' ? record.profileId.trim() : '';
  if (profileId !== 'moneeb-akhtar') {
    return false;
  }

  const canonicalKey =
    typeof record.canonicalTargetKey === 'string' ? record.canonicalTargetKey.trim() : '';
  if (canonicalKey === `activity:${GUARDED_DUPLICATE_MONEEB_ACTIVITY_ID}|post`) {
    return true;
  }

  const sourceUrl = typeof record.sourceUrl === 'string' ? record.sourceUrl.trim() : '';
  if (
    sourceUrl &&
    (sourceUrl.includes(`urn:li:activity:${GUARDED_DUPLICATE_MONEEB_ACTIVITY_ID}`) ||
      sourceUrl.includes(`activity-${GUARDED_DUPLICATE_MONEEB_ACTIVITY_ID}`))
  ) {
    return true;
  }

  return false;
}

export interface StorageSaveResult {
  ok: boolean;
  error?: string;
}

/**
 * Loads saved drafts from client-only localStorage, starting empty on first run,
 * removing only built-in sample-* / explicitly illustrative starter records, the two exact test records,
 * and the pending cached duplicate Moneeb draft (never posted history, never replies),
 * while defaulting unassigned drafts to Ammara Akhtar without overwriting valid prior assignments.
 */
export function loadDraftsFromStorage(): DraftItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const sanitized: DraftItem[] = [];
    let shouldPersistCleaned = false;

    for (const entry of parsed) {
      if (isLegacySeedOrTestRecord(entry)) {
        shouldPersistCleaned = true;
        continue;
      }
      const clean = sanitizeDraftItem(entry);
      if (clean) {
        if (
          entry &&
          typeof entry === 'object' &&
          typeof (entry as Record<string, unknown>).assignee === 'string' &&
          ((entry as Record<string, unknown>).assignee as string).trim() === ''
        ) {
          shouldPersistCleaned = true;
        }
        sanitized.push(clean);
      }
    }

    if (shouldPersistCleaned) {
      saveDraftsToStorage(sanitized);
    }

    return sanitized;
  } catch {
    return [];
  }
}

/**
 * Persists drafts to browser localStorage with explicit quota-error reporting.
 */
export function saveDraftsToStorage(drafts: DraftItem[]): StorageSaveResult {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return {
      ok: false,
      error: isQuota
        ? 'Browser storage quota reached. Remove an old screenshot or entry before saving a large image.'
        : 'Could not write to browser localStorage in this environment.',
    };
  }
}

export function loadDailyLimitsFromStorage(): DailyLimitsMap {
  try {
    const raw = window.localStorage.getItem(LIMITS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_DAILY_LIMITS };
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const limits: DailyLimitsMap = { ...DEFAULT_DAILY_LIMITS };
    for (const profile of PROFILES) {
      const value = parsed?.[profile.id];
      if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 50) {
        limits[profile.id] = value;
      }
    }
    return limits;
  } catch {
    return { ...DEFAULT_DAILY_LIMITS };
  }
}

export function saveDailyLimitsToStorage(limits: DailyLimitsMap): StorageSaveResult {
  try {
    window.localStorage.setItem(LIMITS_STORAGE_KEY, JSON.stringify(limits));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Could not save daily account limits to browser localStorage.',
    };
  }
}

/**
 * Loads remembered private Google Sheet configuration (ID, title, last success timestamp).
 * Strictly NEVER reads or writes OAuth access tokens to localStorage.
 */
export function loadDailyFeedConfig(): DailyFeedConfig | null {
  try {
    const raw = window.localStorage.getItem(FEED_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const spreadsheetId =
      typeof parsed.spreadsheetId === 'string' && SPREADSHEET_ID_PATTERN.test(parsed.spreadsheetId.trim())
        ? parsed.spreadsheetId.trim()
        : null;
    if (!spreadsheetId) return null;

    const sheetTitle =
      typeof parsed.sheetTitle === 'string' && parsed.sheetTitle.trim()
        ? parsed.sheetTitle.trim().slice(0, 140)
        : null;
    const lastSuccessAt =
      typeof parsed.lastSuccessAt === 'string' && parsed.lastSuccessAt.trim()
        ? parsed.lastSuccessAt.trim()
        : null;

    return {
      spreadsheetId,
      sheetTitle,
      lastSuccessAt,
    };
  } catch {
    return null;
  }
}

/**
 * Saves ONLY the remembered private Sheet ID and benign display metadata (no tokens).
 */
export function saveDailyFeedConfig(config: DailyFeedConfig | null): StorageSaveResult {
  try {
    if (!config) {
      window.localStorage.removeItem(FEED_CONFIG_STORAGE_KEY);
      return { ok: true };
    }
    const cleanPayload: DailyFeedConfig = {
      spreadsheetId: config.spreadsheetId.trim(),
      sheetTitle: config.sheetTitle ? config.sheetTitle.trim().slice(0, 140) : null,
      lastSuccessAt: config.lastSuccessAt ?? null,
    };
    window.localStorage.setItem(FEED_CONFIG_STORAGE_KEY, JSON.stringify(cleanPayload));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Could not save private Sheet ID in this browser.',
    };
  }
}

/**
 * Computes daily account limit utilization for a given calendar date (YYYY-MM-DD).
 */
export function computeDailyLimitUsage(
  drafts: DraftItem[],
  limits: DailyLimitsMap,
  targetDate: string,
): Record<ProfileId, ProfileLimitUsage> {
  const result = {} as Record<ProfileId, ProfileLimitUsage>;

  for (const profile of PROFILES) {
    const limit = limits[profile.id] ?? profile.defaultDailyLimit;
    let postedToday = 0;
    let queuedToday = 0;

    for (const item of drafts) {
      if (item.profileId !== profile.id) continue;

      const effectivePostedDate = item.completedDatePkt ?? item.postedDate ?? item.scheduledDate;
      if (item.status === 'posted' && effectivePostedDate === targetDate) {
        postedToday += 1;
      } else if ((item.status === 'new' || item.status === 'assigned') && item.scheduledDate === targetDate) {
        queuedToday += 1;
      }
    }

    result[profile.id] = {
      profileId: profile.id,
      limit,
      postedToday,
      queuedToday,
      remaining: Math.max(0, limit - postedToday),
      atOrOverLimit: postedToday >= limit,
    };
  }

  return result;
}

function sanitizeDraftItem(raw: unknown): DraftItem | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const id = typeof record.id === 'string' && record.id.trim() ? record.id.trim() : null;
  const profileId =
    typeof record.profileId === 'string' && VALID_PROFILES.has(record.profileId as ProfileId)
      ? (record.profileId as ProfileId)
      : null;
  const targetType =
    typeof record.targetType === 'string' && VALID_TARGET_TYPES.has(record.targetType as TargetType)
      ? (record.targetType as TargetType)
      : 'post';
  const status =
    typeof record.status === 'string' && VALID_STATUSES.has(record.status as DraftStatus)
      ? (record.status as DraftStatus)
      : 'new';
  const title = typeof record.title === 'string' ? record.title.trim().slice(0, 180) : '';
  const comment = typeof record.comment === 'string' ? record.comment.slice(0, 2000) : '';

  if (!id || !profileId || !title) {
    return null;
  }

  const platform: SocialPlatform =
    typeof record.platform === 'string' && VALID_PLATFORMS.has(record.platform as SocialPlatform)
      ? (record.platform as SocialPlatform)
      : 'linkedin';

  const accountId =
    typeof record.accountId === 'string' && record.accountId.trim()
      ? record.accountId.trim().slice(0, 100)
      : DEFAULT_LINKEDIN_ACCOUNT_IDS[profileId];

  let isSample = Boolean(record.isSample);
  let sourceUrl: string | null = null;
  let canonicalTargetKey: string | null = null;
  let targetReference: string | null = null;
  let parentUrn: string | null = null;

  if (!isSample && typeof record.sourceUrl === 'string' && record.sourceUrl.trim()) {
    const validated = validateTargetUrlForPlatform(platform, record.sourceUrl, targetType);
    if (validated.valid) {
      sourceUrl = validated.cleanUrl;
      canonicalTargetKey = validated.canonicalTargetKey;
      targetReference = validated.targetReference;
      parentUrn = validated.parentUrn;
    } else {
      isSample = true;
    }
  } else if (!sourceUrl) {
    isSample = true;
  }

  const screenshotDataUrl =
    !isSample &&
    typeof record.screenshotDataUrl === 'string' &&
    isSafeImageDataUrl(record.screenshotDataUrl)
      ? record.screenshotDataUrl
      : null;

  const screenshotName =
    screenshotDataUrl && typeof record.screenshotName === 'string'
      ? record.screenshotName.slice(0, 80)
      : null;

  const rawAssignee = typeof record.assignee === 'string' ? record.assignee.trim().slice(0, 80) : '';
  const assignee = resolveAssigneeOrDefault(rawAssignee);

  const createdAt =
    typeof record.createdAt === 'string' && record.createdAt ? record.createdAt : new Date().toISOString();
  const updatedAt =
    typeof record.updatedAt === 'string' && record.updatedAt ? record.updatedAt : createdAt;

  const fallbackDate = getTodayPktDate();
  const scheduledDate =
    typeof record.scheduledDate === 'string' && DATE_PATTERN.test(record.scheduledDate)
      ? record.scheduledDate
      : createdAt.slice(0, 10).match(DATE_PATTERN)
        ? createdAt.slice(0, 10)
        : fallbackDate;

  // Preserve genuine completion timestamps/dates ONLY when actually recorded; never invent for legacy records
  const completedBy =
    status === 'posted' && typeof record.completedBy === 'string' && record.completedBy.trim()
      ? record.completedBy.trim().slice(0, 80)
      : null;

  const completedAt =
    status === 'posted' && typeof record.completedAt === 'string' && record.completedAt.trim()
      ? record.completedAt.trim()
      : null;

  const completedDatePkt =
    status === 'posted' &&
    typeof record.completedDatePkt === 'string' &&
    DATE_PATTERN.test(record.completedDatePkt)
      ? record.completedDatePkt
      : null;

  const postedDate =
    status === 'posted'
      ? completedDatePkt ??
        (typeof record.postedDate === 'string' && DATE_PATTERN.test(record.postedDate)
          ? record.postedDate
          : null)
      : null;

  const sourceKind: DraftSourceKind =
    typeof record.sourceKind === 'string' && VALID_SOURCE_KINDS.has(record.sourceKind as DraftSourceKind)
      ? (record.sourceKind as DraftSourceKind)
      : 'manual';

  const feedRowId =
    typeof record.feedRowId === 'string' && record.feedRowId.trim()
      ? record.feedRowId.trim().slice(0, 120)
      : null;

  const locallyEdited = Boolean(record.locallyEdited);
  const lastSyncedAt =
    typeof record.lastSyncedAt === 'string' && record.lastSyncedAt.trim()
      ? record.lastSyncedAt.trim()
      : null;

  return {
    id,
    profileId,
    accountId,
    platform,
    title,
    targetType,
    sourceUrl,
    canonicalTargetKey,
    targetReference,
    parentUrn,
    comment,
    screenshotDataUrl,
    screenshotName,
    assignee,
    status,
    completedBy,
    completedAt,
    completedDatePkt,
    scheduledDate,
    postedDate,
    isSample,
    sourceKind,
    feedRowId,
    locallyEdited,
    lastSyncedAt,
    createdAt,
    updatedAt,
  };
}
