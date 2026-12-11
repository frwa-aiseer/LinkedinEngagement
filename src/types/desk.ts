export type ProfileId = 'moneeb-akhtar' | 'farwa-jafar' | 'pycodeai';

export type ProfileFilter = 'all' | ProfileId;

export type TargetType = 'post' | 'reply';

export type DraftStatus = 'new' | 'assigned' | 'posted' | 'skipped';

export type StatusFilter = 'all' | DraftStatus;

export type PriorityFilter = 'all' | 'urgent-replies' | 'top-level-posts';

export type DateFilterMode = 'today' | 'all' | 'custom';

export type DraftSourceKind = 'manual' | 'sheet-feed';

export type TeamMember =
  | 'Ammara Akhtar'
  | 'Farwa Jafar'
  | 'Nimra Akhtar'
  | 'Moneeb Akhtar'
  | 'Arooj Fatima';

export type AssigneeFilter = 'all' | TeamMember;

export type SocialPlatform = 'linkedin' | 'facebook' | 'youtube' | 'instagram' | 'x';

export type SocialAccountStatus = 'active' | 'inactive';

export interface SocialAccount {
  /** Stable account identifier (immutable once created). */
  id: string;
  /** Social posting profile / brand name (distinct from internal team member). */
  ownerBrand: string;
  platform: SocialPlatform;
  /** Validated @handle or platform profile URL. */
  handleOrProfileUrl: string;
  /** Goal and relevance keywords for editorial alignment. */
  keywords: string;
  /** Preferred discussion topics. */
  preferredTopics: string;
  status: SocialAccountStatus;
  /** Links built-in LinkedIn profiles to the existing ProfileId tabs and 10 a.m. Sheet feed. */
  linkedProfileId?: ProfileId | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProfileMeta {
  id: ProfileId;
  name: string;
  niche: string;
  shortLabel: string;
  defaultDailyLimit: number;
}

export type DailyLimitsMap = Record<ProfileId, number>;

export interface ProfileLimitUsage {
  profileId: ProfileId;
  limit: number;
  postedToday: number;
  queuedToday: number;
  remaining: number;
  atOrOverLimit: boolean;
}

export interface DraftItem {
  id: string;
  profileId: ProfileId;
  /** Optional stable SocialAccount ID from local registry (defaults to matching LinkedIn account). */
  accountId?: string | null;
  /** Social platform of this draft target (defaults to 'linkedin'). */
  platform?: SocialPlatform;
  title: string;
  targetType: TargetType;
  /** Verified, tracking-stripped permalink URL. Always null for illustrative starter samples. */
  sourceUrl: string | null;
  /** Canonical deduplication key derived from parsed URL (null for samples without verified URL). */
  canonicalTargetKey: string | null;
  /** Human-readable parsed target identifier, e.g. "Activity 7123456789" or "Pulse article". */
  targetReference: string | null;
  /** Parent comment/reply URN for Reply targets, if present. */
  parentUrn: string | null;
  /** Short editable Unicode comment draft. */
  comment: string;
  /** Optional local PNG/JPEG/WebP data URL (max 1 MB). Always null for samples. */
  screenshotDataUrl: string | null;
  screenshotName: string | null;
  /** Current team operator assigned to handle the draft (defaults to Ammara Akhtar). */
  assignee: string;
  status: DraftStatus;
  /** Immutable team operator recorded at the moment of manual Mark done / Posted. */
  completedBy?: string | null;
  /** ISO timestamp recorded when manually marked done / Posted (null for legacy undated records). */
  completedAt?: string | null;
  /** Asia/Karachi YYYY-MM-DD completion date recorded at Mark done / Posted (null for legacy undated records). */
  completedDatePkt?: string | null;
  /** Calendar date (YYYY-MM-DD, Asia/Karachi aligned for feed items) for daily queue tracking. */
  scheduledDate: string;
  /** Calendar date (YYYY-MM-DD) when marked posted, if status === 'posted'. */
  postedDate: string | null;
  /** Explicitly marks illustrative starter samples with no verified link. */
  isSample: boolean;
  /** Tracks whether this item came from manual entry or the read-only 10 a.m. Daily Feed. */
  sourceKind?: DraftSourceKind;
  /** Stable row ID from Google Sheet Queue tab (column A: id) for non-destructive merge. */
  feedRowId?: string | null;
  /** True once the user edits title/comment/target locally so feed refreshes never overwrite edits. */
  locallyEdited?: boolean;
  /** ISO timestamp of the last successful read-only feed sync for this row. */
  lastSyncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DailyFeedConfig {
  /** Remembered private Google Spreadsheet ID only. NEVER stores OAuth tokens. */
  spreadsheetId: string;
  sheetTitle: string | null;
  lastSuccessAt: string | null;
}

export interface SheetRowDiagnostic {
  rowNumber: number;
  rowId: string;
  level: 'warning' | 'rejected';
  reason: string;
}

export interface DailyFeedSyncSummary {
  totalDataRows: number;
  qualifyingRows: number;
  addedCount: number;
  updatedCount: number;
  preservedLocalEditsCount: number;
  skippedCount: number;
  diagnostics: SheetRowDiagnostic[];
  syncedAt: string;
}

export type DailyFeedStatus =
  | 'unconfigured'
  | 'lost-auth'
  | 'loading'
  | 'synced'
  | 'no-qualifying-rows'
  | 'header-error'
  | 'api-error';

export interface UrlValidationSuccess {
  valid: true;
  cleanUrl: string;
  canonicalTargetKey: string;
  targetReference: string;
  parentUrn: string | null;
  strippedTrackingCount: number;
  hasReplyParamsOnPost: boolean;
}

export interface UrlValidationError {
  valid: false;
  error: string;
}

export type UrlValidationResult = UrlValidationSuccess | UrlValidationError;

export interface DraftFormValues {
  title: string;
  targetType: TargetType;
  sourceUrl: string;
  profileId: ProfileId;
  accountId: string;
  comment: string;
  assignee: string;
  status: DraftStatus;
  scheduledDate: string;
  screenshotDataUrl: string | null;
  screenshotName: string | null;
}

export interface FormValidationErrors {
  title?: string;
  sourceUrl?: string;
  profileId?: string;
  accountId?: string;
  comment?: string;
  scheduledDate?: string;
  screenshot?: string;
}

export interface QueueCounts {
  total: number;
  new: number;
  assigned: number;
  posted: number;
  skipped: number;
  urgentReplies: number;
  openTopLevelPosts: number;
  byProfile: Record<ProfileId, number>;
}
