import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Plus, Upload } from 'lucide-react';
import { DailyBriefModal } from './components/DailyBriefModal';
import { DailyFeedPanel } from './components/DailyFeedPanel';
import { DraftCard } from './components/DraftCard';
import { DraftFormModal } from './components/DraftFormModal';
import { QueueControls } from './components/QueueControls';
import { ScreenshotModal } from './components/ScreenshotModal';
import { SocialAccountsModal } from './components/SocialAccountsModal';
import { TeamActivityPanel } from './components/TeamActivityPanel';
import { TopBar } from './components/TopBar';
import {
  DEFAULT_LINKEDIN_ACCOUNT_IDS,
  getPlatformMeta,
  loadSocialAccountsFromStorage,
  resolveDraftAccountId,
  resolveDraftPlatform,
  saveSocialAccountsToStorage,
} from './lib/accounts';
import { ParsedBatchCandidate } from './lib/dailyBatch';
import {
  clearInMemoryAccessToken,
  getInMemoryAccessToken,
  initGoogleSheetsAuth,
  signInForSheetsReadOnly,
  signOutGoogleSheets,
} from './lib/googleAuth';
import { fetchPrivateSheetQueue, parseAndMergeSheetValues } from './lib/sheetsFeed';
import { getProfileMeta, getTodayPktDate } from './lib/starterData';
import {
  computeDailyLimitUsage,
  loadDailyFeedConfig,
  loadDailyLimitsFromStorage,
  loadDraftsFromStorage,
  saveDailyFeedConfig,
  saveDailyLimitsToStorage,
  saveDraftsToStorage,
} from './lib/storage';
import {
  isUrgentReply,
  resolveAssigneeOrDefault,
  sortDraftsByPriority,
} from './lib/team';
import {
  AssigneeFilter,
  DailyFeedConfig,
  DailyFeedStatus,
  DailyFeedSyncSummary,
  DailyLimitsMap,
  DateFilterMode,
  DraftFormValues,
  DraftItem,
  DraftStatus,
  PriorityFilter,
  ProfileFilter,
  ProfileId,
  QueueCounts,
  SocialAccount,
  SocialPlatform,
  StatusFilter,
} from './types/desk';

function generateDraftId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `draft-${crypto.randomUUID()}`;
  }
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const [todayPktDate, setTodayPktDate] = useState<string>(() => getTodayPktDate());
  const [drafts, setDrafts] = useState<DraftItem[]>(() => loadDraftsFromStorage());
  const [accounts, setAccounts] = useState<SocialAccount[]>(() => loadSocialAccountsFromStorage());
  const [dailyLimits, setDailyLimits] = useState<DailyLimitsMap>(() => loadDailyLimitsFromStorage());

  // Read-only 10 a.m. Daily Feed state (remembered Sheet ID only; tokens stay strictly in memory)
  const [feedConfig, setFeedConfig] = useState<DailyFeedConfig | null>(() => loadDailyFeedConfig());
  const [feedStatus, setFeedStatus] = useState<DailyFeedStatus>(() =>
    loadDailyFeedConfig() ? 'lost-auth' : 'unconfigured',
  );
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedSummary, setFeedSummary] = useState<DailyFeedSyncSummary | null>(null);
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [hasAccessToken, setHasAccessToken] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);

  const [activeProfile, setActiveProfile] = useState<ProfileFilter>('all');
  const [activeStatus, setActiveStatus] = useState<StatusFilter>('all');
  const [activePriority, setActivePriority] = useState<PriorityFilter>('all');
  const [activeAssignee, setActiveAssignee] = useState<AssigneeFilter>('all');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayPktDate());
  const [searchQuery, setSearchQuery] = useState('');
  const [showUrduGuide, setShowUrduGuide] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [isActivityExpanded, setIsActivityExpanded] = useState(false);
  const [isAccountsModalOpen, setIsAccountsModalOpen] = useState(false);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDailyImportOpen, setIsDailyImportOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DraftItem | null>(null);
  const [focusUrlOnEdit, setFocusUrlOnEdit] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const draftsRef = useRef<DraftItem[]>(drafts);
  const feedConfigRef = useRef<DailyFeedConfig | null>(feedConfig);
  const isSyncingRef = useRef<boolean>(false);

  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  useEffect(() => {
    feedConfigRef.current = feedConfig;
  }, [feedConfig]);

  const announce = useCallback((message: string) => {
    setLiveAnnouncement('');
    window.setTimeout(() => setLiveAnnouncement(message), 20);
  }, []);

  // Automatically keep Today's PKT calendar date synced when the day rolls over or tab regains focus
  useEffect(() => {
    const syncToday = () => {
      const current = getTodayPktDate();
      setTodayPktDate((prev) => {
        if (prev !== current) {
          setSelectedDate((sel) => (sel === prev ? current : sel));
          return current;
        }
        return prev;
      });
    };

    const interval = window.setInterval(syncToday, 60_000);
    window.addEventListener('focus', syncToday);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', syncToday);
    };
  }, []);

  const persistDrafts = useCallback((nextDrafts: DraftItem[]): boolean => {
    const result = saveDraftsToStorage(nextDrafts);
    if (!result.ok) {
      setStorageError(result.error ?? 'Failed to save changes locally.');
      return false;
    }
    setStorageError(null);
    draftsRef.current = nextDrafts;
    setDrafts(nextDrafts);
    return true;
  }, []);

  const persistAccounts = useCallback((nextAccounts: SocialAccount[]): boolean => {
    const result = saveSocialAccountsToStorage(nextAccounts);
    if (!result.ok) {
      setStorageError(result.error ?? 'Failed to save Social Accounts registry locally.');
      return false;
    }
    setStorageError(null);
    setAccounts(nextAccounts);
    return true;
  }, []);

  const syncPrivateSheet = useCallback(
    async (spreadsheetId: string, explicitToken?: string) => {
      if (isSyncingRef.current) return;
      const token = explicitToken ?? getInMemoryAccessToken();
      if (!token) {
        setHasAccessToken(false);
        setFeedStatus('lost-auth');
        setFeedError(
          'Google authorization is required in this browser session. Sign in with Google to read your private sheet.',
        );
        return;
      }

      isSyncingRef.current = true;
      setFeedStatus('loading');
      setFeedError(null);

      try {
        const fetchRes = await fetchPrivateSheetQueue(spreadsheetId, token);
        if (!fetchRes.ok) {
          if (fetchRes.kind === 'lost-auth') {
            clearInMemoryAccessToken();
            setHasAccessToken(false);
            setFeedStatus('lost-auth');
          } else {
            setFeedStatus('api-error');
          }
          setFeedError(fetchRes.error);
          announce(fetchRes.error);
          return;
        }

        const currentPkt = getTodayPktDate();
        setTodayPktDate(currentPkt);
        const nowIso = new Date().toISOString();

        const merged = parseAndMergeSheetValues(fetchRes.values, draftsRef.current, {
          todayPkt: currentPkt,
          nowIso,
        });

        if (!merged.ok) {
          setFeedStatus('header-error');
          setFeedError(merged.error);
          announce('Google Sheet header mismatch detected.');
          return;
        }

        const saved = persistDrafts(merged.mergedDrafts);
        if (!saved) {
          setFeedStatus('api-error');
          setFeedError(
            'Read succeeded, but browser storage quota prevented saving all merged drafts locally.',
          );
          return;
        }

        const nextConfig: DailyFeedConfig = {
          spreadsheetId,
          sheetTitle: fetchRes.sheetTitle ?? feedConfigRef.current?.sheetTitle ?? null,
          lastSuccessAt: nowIso,
        };
        saveDailyFeedConfig(nextConfig);
        setFeedConfig(nextConfig);
        setFeedSummary(merged.summary);
        setFeedError(null);

        if (merged.summary.qualifyingRows === 0) {
          setFeedStatus('no-qualifying-rows');
          announce('10 a.m. Daily Feed checked: no qualifying rows found.');
        } else {
          setFeedStatus('synced');
          announce(
            `10 a.m. Daily Feed synced: ${merged.summary.addedCount} added, ${merged.summary.updatedCount} refreshed.`,
          );
        }
      } finally {
        isSyncingRef.current = false;
      }
    },
    [announce, persistDrafts],
  );

  // Initialize Firebase Auth listener and auto-load feed on open once authorized in memory
  useEffect(() => {
    const unsubscribe = initGoogleSheetsAuth({
      onSignedInWithToken: (user, accessToken) => {
        setGoogleUserEmail(user.email ?? null);
        setHasAccessToken(true);
        const remembered = feedConfigRef.current;
        if (remembered?.spreadsheetId) {
          void syncPrivateSheet(remembered.spreadsheetId, accessToken);
        } else {
          setFeedStatus('unconfigured');
        }
      },
      onNeedsReauth: (user) => {
        setGoogleUserEmail(user?.email ?? null);
        setHasAccessToken(false);
        const remembered = feedConfigRef.current;
        if (remembered?.spreadsheetId) {
          setFeedStatus('lost-auth');
        } else {
          setFeedStatus('unconfigured');
        }
      },
    });
    return () => unsubscribe();
  }, [syncPrivateSheet]);

  const handleSignInAndSync = useCallback(
    async (pendingSpreadsheetId?: string) => {
      setIsSigningIn(true);
      setFeedError(null);
      try {
        const { user, accessToken } = await signInForSheetsReadOnly();
        setGoogleUserEmail(user.email ?? null);
        setHasAccessToken(true);

        const targetId = pendingSpreadsheetId ?? feedConfigRef.current?.spreadsheetId;
        if (targetId) {
          const nextConfig: DailyFeedConfig = {
            spreadsheetId: targetId,
            sheetTitle:
              pendingSpreadsheetId && pendingSpreadsheetId !== feedConfigRef.current?.spreadsheetId
                ? null
                : (feedConfigRef.current?.sheetTitle ?? null),
            lastSuccessAt:
              pendingSpreadsheetId && pendingSpreadsheetId !== feedConfigRef.current?.spreadsheetId
                ? null
                : (feedConfigRef.current?.lastSuccessAt ?? null),
          };
          saveDailyFeedConfig(nextConfig);
          setFeedConfig(nextConfig);
          await syncPrivateSheet(targetId, accessToken);
        } else {
          setFeedStatus('unconfigured');
          announce('Signed in with read-only Google Sheets permission. Paste your private Sheet ID to load.');
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Google Sign-In was cancelled or failed. Existing local drafts remain intact.';
        setFeedError(msg);
        setFeedStatus(feedConfigRef.current ? 'lost-auth' : 'api-error');
        announce('Google Sign-In did not complete.');
      } finally {
        setIsSigningIn(false);
      }
    },
    [announce, syncPrivateSheet],
  );

  const handleConnectSheet = useCallback(
    (spreadsheetId: string) => {
      const nextConfig: DailyFeedConfig = {
        spreadsheetId,
        sheetTitle: null,
        lastSuccessAt: null,
      };
      saveDailyFeedConfig(nextConfig);
      setFeedConfig(nextConfig);
      setFeedSummary(null);
      setFeedError(null);

      const token = getInMemoryAccessToken();
      if (token) {
        void syncPrivateSheet(spreadsheetId, token);
      } else {
        setFeedStatus('lost-auth');
      }
    },
    [syncPrivateSheet],
  );

  const handleRefreshFeed = useCallback(() => {
    const current = feedConfigRef.current;
    if (!current?.spreadsheetId) return;
    void syncPrivateSheet(current.spreadsheetId);
  }, [syncPrivateSheet]);

  const handleDisconnectSheet = useCallback(() => {
    saveDailyFeedConfig(null);
    setFeedConfig(null);
    setFeedSummary(null);
    setFeedError(null);
    setFeedStatus('unconfigured');
    announce('Remembered Sheet ID cleared. All merged local drafts remain in this browser.');
  }, [announce]);

  const handleSignOutGoogle = useCallback(async () => {
    await signOutGoogleSheets();
    setGoogleUserEmail(null);
    setHasAccessToken(false);
    setFeedError(null);
    setFeedStatus(feedConfigRef.current ? 'lost-auth' : 'unconfigured');
    announce('Signed out of Google Sheets. All local drafts remain available.');
  }, [announce]);

  const handleUpdateDailyLimit = useCallback(
    (profileId: ProfileId, nextLimit: number) => {
      const next = { ...dailyLimits, [profileId]: nextLimit };
      const res = saveDailyLimitsToStorage(next);
      if (!res.ok) {
        setStorageError(res.error ?? 'Failed to save daily account limit.');
        return;
      }
      setDailyLimits(next);
    },
    [dailyLimits],
  );

  // Global keyboard controls (N = new draft, / = focus search)
  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (isFormOpen || isDailyImportOpen || isAccountsModalOpen || lightbox) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isEditable) return;

      if (event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        setEditingItem(null);
        setFocusUrlOnEdit(false);
        setStorageError(null);
        setIsFormOpen(true);
      } else if (event.key === '/') {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isFormOpen, isDailyImportOpen, isAccountsModalOpen, lightbox]);

  const effectiveLimitDate = dateFilterMode === 'custom' ? selectedDate : todayPktDate;

  const limitUsageByProfile = useMemo(
    () => computeDailyLimitUsage(drafts, dailyLimits, effectiveLimitDate),
    [drafts, dailyLimits, effectiveLimitDate],
  );

  const draftsInDateScope = useMemo(() => {
    if (dateFilterMode === 'all') return drafts;
    const targetDate = dateFilterMode === 'today' ? todayPktDate : selectedDate;
    return drafts.filter((item) => item.scheduledDate === targetDate);
  }, [drafts, dateFilterMode, todayPktDate, selectedDate]);

  const unpostedEarlierCount = useMemo(
    () =>
      drafts.filter(
        (item) =>
          item.scheduledDate < todayPktDate &&
          (item.status === 'new' || item.status === 'assigned'),
      ).length,
    [drafts, todayPktDate],
  );

  const counts: QueueCounts = useMemo(() => {
    const base: QueueCounts = {
      total: draftsInDateScope.length,
      new: 0,
      assigned: 0,
      posted: 0,
      skipped: 0,
      urgentReplies: 0,
      openTopLevelPosts: 0,
      byProfile: {
        'moneeb-akhtar': 0,
        'farwa-jafar': 0,
        pycodeai: 0,
      },
    };

    for (const item of draftsInDateScope) {
      base.byProfile[item.profileId] += 1;
      if (activeProfile === 'all' || item.profileId === activeProfile) {
        base[item.status] += 1;
        if (isUrgentReply(item)) {
          base.urgentReplies += 1;
        } else if (item.targetType === 'post' && item.status !== 'posted' && item.status !== 'skipped') {
          base.openTopLevelPosts += 1;
        }
      }
    }
    return base;
  }, [draftsInDateScope, activeProfile]);

  const filteredDrafts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = draftsInDateScope.filter((item) => {
      if (activeProfile !== 'all' && item.profileId !== activeProfile) {
        return false;
      }
      if (activeStatus !== 'all' && item.status !== activeStatus) {
        return false;
      }
      if (activePriority === 'urgent-replies' && !isUrgentReply(item)) {
        return false;
      }
      if (
        activePriority === 'top-level-posts' &&
        !(item.targetType === 'post' && item.status !== 'posted' && item.status !== 'skipped')
      ) {
        return false;
      }
      if (activeAssignee !== 'all' && resolveAssigneeOrDefault(item.assignee) !== activeAssignee) {
        return false;
      }
      if (!q) return true;

      const profile = getProfileMeta(item.profileId);
      const acctId = resolveDraftAccountId(item, accounts);
      const acct = accounts.find((a) => a.id === acctId);
      const platformLabel = getPlatformMeta(resolveDraftPlatform(item, accounts)).label;
      return (
        item.title.toLowerCase().includes(q) ||
        item.comment.toLowerCase().includes(q) ||
        resolveAssigneeOrDefault(item.assignee).toLowerCase().includes(q) ||
        (item.completedBy?.toLowerCase().includes(q) ?? false) ||
        profile.name.toLowerCase().includes(q) ||
        profile.niche.toLowerCase().includes(q) ||
        (acct?.ownerBrand.toLowerCase().includes(q) ?? false) ||
        platformLabel.toLowerCase().includes(q) ||
        (item.targetReference?.toLowerCase().includes(q) ?? false)
      );
    });

    return sortDraftsByPriority(matched);
  }, [
    draftsInDateScope,
    activeProfile,
    activeStatus,
    activePriority,
    activeAssignee,
    searchQuery,
    accounts,
  ]);

  const defaultFormProfile: ProfileId = activeProfile === 'all' ? 'moneeb-akhtar' : activeProfile;
  const activeScheduleDate = dateFilterMode === 'custom' ? selectedDate : todayPktDate;

  const handleOpenNewDraft = () => {
    setEditingItem(null);
    setFocusUrlOnEdit(false);
    setStorageError(null);
    setIsFormOpen(true);
  };

  const handleEditDraft = (item: DraftItem, focusUrl = false) => {
    setEditingItem(item);
    setFocusUrlOnEdit(focusUrl);
    setStorageError(null);
    setIsFormOpen(true);
  };

  const handleFormSubmit = (
    values: DraftFormValues,
    meta: {
      editingId?: string;
      platform: SocialPlatform;
      cleanUrl: string | null;
      canonicalTargetKey: string | null;
      targetReference: string | null;
      parentUrn: string | null;
      isSample: boolean;
    },
  ) => {
    const now = new Date().toISOString();
    const resolvedAssignee = resolveAssigneeOrDefault(values.assignee);
    const resolvedAccountId = values.accountId || DEFAULT_LINKEDIN_ACCOUNT_IDS[values.profileId];

    if (meta.editingId) {
      const next = drafts.map((item) => {
        if (item.id !== meta.editingId) return item;

        const wasPosted = item.status === 'posted';
        const isNowPosted = values.status === 'posted';

        // Preserve immutable completion attribution when already posted; log new attribution when newly marked posted; clear on undo/non-posted.
        const nextCompletedBy = isNowPosted
          ? wasPosted
            ? (item.completedBy ?? null)
            : resolvedAssignee
          : null;
        const nextCompletedAt = isNowPosted
          ? wasPosted
            ? (item.completedAt ?? null)
            : now
          : null;
        const nextCompletedDatePkt = isNowPosted
          ? wasPosted
            ? (item.completedDatePkt ?? null)
            : todayPktDate
          : null;

        return {
          ...item,
          profileId: values.profileId,
          accountId: resolvedAccountId,
          platform: meta.platform,
          title: values.title.trim(),
          targetType: values.targetType,
          sourceUrl: meta.cleanUrl,
          canonicalTargetKey: meta.canonicalTargetKey,
          targetReference: meta.targetReference,
          parentUrn: meta.parentUrn,
          comment: values.comment,
          assignee: resolvedAssignee,
          status: values.status,
          completedBy: nextCompletedBy,
          completedAt: nextCompletedAt,
          completedDatePkt: nextCompletedDatePkt,
          scheduledDate: values.scheduledDate,
          postedDate: isNowPosted ? (item.postedDate ?? todayPktDate) : null,
          screenshotDataUrl: meta.isSample ? null : values.screenshotDataUrl,
          screenshotName: meta.isSample ? null : values.screenshotName,
          isSample: meta.isSample,
          locallyEdited: true,
          updatedAt: now,
        };
      });
      if (persistDrafts(next)) {
        setIsFormOpen(false);
        setEditingItem(null);
        setFocusUrlOnEdit(false);
        announce('Discussion draft updated.');
      }
      return;
    }

    const isCreatedPosted = values.status === 'posted';
    const created: DraftItem = {
      id: generateDraftId(),
      profileId: values.profileId,
      accountId: resolvedAccountId,
      platform: meta.platform,
      title: values.title.trim(),
      targetType: values.targetType,
      sourceUrl: meta.cleanUrl,
      canonicalTargetKey: meta.canonicalTargetKey,
      targetReference: meta.targetReference,
      parentUrn: meta.parentUrn,
      comment: values.comment,
      assignee: resolvedAssignee,
      status: values.status,
      completedBy: isCreatedPosted ? resolvedAssignee : null,
      completedAt: isCreatedPosted ? now : null,
      completedDatePkt: isCreatedPosted ? todayPktDate : null,
      scheduledDate: values.scheduledDate,
      postedDate: isCreatedPosted ? todayPktDate : null,
      screenshotDataUrl: values.screenshotDataUrl,
      screenshotName: values.screenshotName,
      isSample: false,
      sourceKind: 'manual',
      feedRowId: null,
      locallyEdited: false,
      lastSyncedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const next = [created, ...drafts];
    if (persistDrafts(next)) {
      setIsFormOpen(false);
      setEditingItem(null);
      setFocusUrlOnEdit(false);
      if (activeProfile !== 'all' && activeProfile !== created.profileId) {
        setActiveProfile(created.profileId);
      }
      if (activeStatus !== 'all' && activeStatus !== created.status) {
        setActiveStatus('all');
      }
      if (activePriority !== 'all') {
        setActivePriority('all');
      }
      if (activeAssignee !== 'all' && activeAssignee !== created.assignee) {
        setActiveAssignee('all');
      }
      if (created.scheduledDate !== activeScheduleDate && dateFilterMode !== 'all') {
        setDateFilterMode(created.scheduledDate === todayPktDate ? 'today' : 'custom');
        setSelectedDate(created.scheduledDate);
      }
      announce('Verified draft added to queue.');
    }
  };

  const handleImportDailyBatch = (
    validCandidates: ParsedBatchCandidate[],
    batchDate: string,
  ) => {
    const now = new Date().toISOString();
    const newItems: DraftItem[] = validCandidates.map((cand) => ({
      id: generateDraftId(),
      profileId: cand.profileId,
      accountId: DEFAULT_LINKEDIN_ACCOUNT_IDS[cand.profileId],
      platform: 'linkedin',
      title: cand.title,
      targetType: cand.targetType,
      sourceUrl: cand.cleanUrl ?? null,
      canonicalTargetKey: cand.canonicalTargetKey ?? null,
      targetReference: cand.targetReference ?? null,
      parentUrn: cand.parentUrn ?? null,
      comment: cand.comment,
      screenshotDataUrl: null,
      screenshotName: null,
      assignee: resolveAssigneeOrDefault(cand.assignee),
      status: cand.assignee.trim() ? 'assigned' : 'new',
      completedBy: null,
      completedAt: null,
      completedDatePkt: null,
      scheduledDate: batchDate,
      postedDate: null,
      isSample: false,
      sourceKind: 'manual',
      feedRowId: null,
      locallyEdited: false,
      lastSyncedAt: null,
      createdAt: now,
      updatedAt: now,
    }));

    const next = [...newItems, ...drafts];
    if (persistDrafts(next)) {
      setIsDailyImportOpen(false);
      setDateFilterMode(batchDate === todayPktDate ? 'today' : 'custom');
      setSelectedDate(batchDate);
      announce(`Imported ${newItems.length} verified drafts for ${batchDate}.`);
    }
  };

  const handleRolloverEarlierToToday = () => {
    const now = new Date().toISOString();
    const next = drafts.map((item) =>
      item.scheduledDate < todayPktDate && (item.status === 'new' || item.status === 'assigned')
        ? { ...item, scheduledDate: todayPktDate, updatedAt: now }
        : item,
    );
    if (persistDrafts(next)) {
      setDateFilterMode('today');
      setSelectedDate(todayPktDate);
      announce(`Moved ${unpostedEarlierCount} unposted drafts to Today's queue.`);
    }
  };

  const handleUpdateComment = (id: string, nextComment: string) => {
    const now = new Date().toISOString();
    const next = drafts.map((item) =>
      item.id === id
        ? { ...item, comment: nextComment, locallyEdited: true, updatedAt: now }
        : item,
    );
    persistDrafts(next);
  };

  const handleUndoDone = (id: string) => {
    const now = new Date().toISOString();
    const next = drafts.map((item) =>
      item.id === id
        ? {
            ...item,
            status: 'assigned' as DraftStatus,
            completedBy: null,
            completedAt: null,
            completedDatePkt: null,
            postedDate: null,
            updatedAt: now,
          }
        : item,
    );
    if (persistDrafts(next)) {
      announce('Posted status undone locally. Completion attribution cleared.');
    }
  };

  const handleUpdateStatus = (id: string, nextStatus: DraftStatus) => {
    const now = new Date().toISOString();
    const pktDate = getTodayPktDate();
    const next = drafts.map((item) => {
      if (item.id !== id) return item;
      if (nextStatus === 'posted') {
        const actor = item.completedBy ?? resolveAssigneeOrDefault(item.assignee);
        return {
          ...item,
          status: nextStatus,
          completedBy: actor,
          completedAt: item.completedAt ?? now,
          completedDatePkt: item.completedDatePkt ?? pktDate,
          postedDate: item.postedDate ?? pktDate,
          updatedAt: now,
        };
      }
      return {
        ...item,
        status: nextStatus,
        completedBy: null,
        completedAt: null,
        completedDatePkt: null,
        postedDate: null,
        updatedAt: now,
      };
    });
    if (persistDrafts(next)) {
      announce(`Local bookkeeping status updated to ${nextStatus}.`);
    }
  };

  /**
   * Reassignment updates ONLY `assignee` and NEVER overwrites immutable completion
   * attribution (`completedBy`, `completedAt`, `completedDatePkt`) on posted records.
   */
  const handleUpdateAssignee = (id: string, nextAssignee: string) => {
    const now = new Date().toISOString();
    const resolved = resolveAssigneeOrDefault(nextAssignee);
    const next = drafts.map((item) =>
      item.id === id ? { ...item, assignee: resolved, updatedAt: now } : item,
    );
    persistDrafts(next);
  };

  const handleDeleteDraft = (id: string) => {
    const next = drafts.filter((item) => item.id !== id);
    if (persistDrafts(next)) {
      announce('Draft removed from this browser.');
    }
  };

  const handleSaveAccount = (account: SocialAccount) => {
    const exists = accounts.some((a) => a.id === account.id);
    const next = exists
      ? accounts.map((a) => (a.id === account.id ? account : a))
      : [...accounts, account];
    if (persistAccounts(next)) {
      announce(
        exists
          ? `Updated ${account.ownerBrand} in Social Accounts registry.`
          : `Added ${account.ownerBrand} (${getPlatformMeta(account.platform).label}) to Social Accounts registry.`,
      );
    }
  };

  const handleToggleAccountStatus = (accountId: string) => {
    const now = new Date().toISOString();
    const next = accounts.map((a) =>
      a.id === accountId
        ? {
            ...a,
            status: (a.status === 'active' ? 'inactive' : 'active') as SocialAccount['status'],
            updatedAt: now,
          }
        : a,
    );
    if (persistAccounts(next)) {
      const updated = next.find((a) => a.id === accountId);
      if (updated) {
        announce(`${updated.ownerBrand} marked ${updated.status}.`);
      }
    }
  };

  const handleOpenTeamActivityFromNav = () => {
    setIsActivityExpanded(true);
    window.setTimeout(() => {
      document.getElementById('team-activity')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-paper)] text-[var(--color-ink)]">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <TopBar
        showUrduGuide={showUrduGuide}
        showShortcuts={showShortcuts}
        isActivityExpanded={isActivityExpanded}
        onOpenTeamActivity={handleOpenTeamActivityFromNav}
        onOpenSocialAccounts={() => setIsAccountsModalOpen(true)}
        onToggleUrduGuide={() => setShowUrduGuide((prev) => !prev)}
        onToggleShortcuts={() => setShowShortcuts((prev) => !prev)}
        onOpenNewDraft={handleOpenNewDraft}
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {storageError && !isFormOpen && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-4 text-sm bg-[var(--color-crimson-soft)] border border-[var(--color-crimson)]/30 text-[var(--color-crimson)] rounded-lg"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{storageError}</span>
          </div>
        )}

        {/* Separate Read-Only 10 a.m. Daily Feed Panel */}
        <DailyFeedPanel
          status={feedStatus}
          config={feedConfig}
          userEmail={googleUserEmail}
          hasAccessToken={hasAccessToken}
          isSigningIn={isSigningIn}
          todayPktDate={todayPktDate}
          errorMessage={feedError}
          summary={feedSummary}
          onSignInAndSync={handleSignInAndSync}
          onConnectSheet={handleConnectSheet}
          onRefresh={handleRefreshFeed}
          onDisconnectSheet={handleDisconnectSheet}
          onSignOut={handleSignOutGoogle}
        />

        {/* Compact Monthly PKT Team Activity Dashboard */}
        <TeamActivityPanel
          drafts={drafts}
          accounts={accounts}
          todayPktDate={todayPktDate}
          isExpanded={isActivityExpanded}
          onToggleExpand={() => setIsActivityExpanded((prev) => !prev)}
        />

        <div id="desk-queue" className="space-y-6">
          <QueueControls
            activeProfile={activeProfile}
            activeStatus={activeStatus}
            activePriority={activePriority}
            activeAssignee={activeAssignee}
            dateFilterMode={dateFilterMode}
            selectedDate={selectedDate}
            todayDate={todayPktDate}
            unpostedEarlierCount={unpostedEarlierCount}
            searchQuery={searchQuery}
            counts={counts}
            filteredCount={filteredDrafts.length}
            dailyLimits={dailyLimits}
            limitUsageByProfile={limitUsageByProfile}
            showUrduGuide={showUrduGuide}
            showShortcuts={showShortcuts}
            isActivityExpanded={isActivityExpanded}
            searchInputRef={searchInputRef}
            onSelectProfile={setActiveProfile}
            onSelectStatus={setActiveStatus}
            onSelectPriority={setActivePriority}
            onSelectAssignee={setActiveAssignee}
            onChangeDateFilter={(mode, customDate) => {
              setDateFilterMode(mode);
              if (customDate) {
                setSelectedDate(customDate);
              } else if (mode === 'today') {
                setSelectedDate(todayPktDate);
              }
            }}
            onRolloverEarlierToToday={handleRolloverEarlierToToday}
            onUpdateDailyLimit={handleUpdateDailyLimit}
            onOpenDailyImport={() => setIsDailyImportOpen(true)}
            onOpenSocialAccounts={() => setIsAccountsModalOpen(true)}
            onToggleTeamActivity={handleOpenTeamActivityFromNav}
            onSearchChange={setSearchQuery}
            onToggleUrduGuide={() => setShowUrduGuide((prev) => !prev)}
            onToggleShortcuts={() => setShowShortcuts((prev) => !prev)}
          />

          {/* Draft Queue Cards */}
          {filteredDrafts.length > 0 ? (
            <section aria-label="Discussion drafts" className="space-y-4">
              {filteredDrafts.map((item) => (
                <DraftCard
                  key={item.id}
                  item={item}
                  accounts={accounts}
                  limitUsage={limitUsageByProfile[item.profileId]}
                  todayDate={todayPktDate}
                  onUpdateComment={handleUpdateComment}
                  onUpdateStatus={handleUpdateStatus}
                  onUpdateAssignee={handleUpdateAssignee}
                  onUndoDone={handleUndoDone}
                  onEdit={handleEditDraft}
                  onDelete={handleDeleteDraft}
                  onOpenScreenshot={(src, caption) => setLightbox({ src, caption })}
                  onAnnounce={announce}
                />
              ))}
            </section>
          ) : (
            <section
              aria-label="Empty queue state"
              className="bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg px-6 py-12 text-center space-y-4"
            >
              {drafts.length === 0 ? (
                <>
                  <h2 className="font-serif text-xl font-semibold text-[var(--color-ink)]">
                    Your local engagement queue is empty
                  </h2>
                  <p className="text-sm text-[var(--color-ink-secondary)] max-w-md mx-auto">
                    Connect your private 10 a.m. Google Sheet above, import a ChatGPT daily brief, or paste a single verified URL manually.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsDailyImportOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-md bg-[var(--color-teal)] text-white text-sm font-medium hover:bg-[var(--color-teal-hover)] transition-colors cursor-pointer"
                    >
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      <span>Import Daily Brief</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenNewDraft}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-md bg-[var(--color-ink)] text-white text-sm font-medium hover:bg-[var(--color-ink-secondary)] transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Add verified draft</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="font-serif text-xl font-semibold text-[var(--color-ink)]">
                    No drafts match the current filters
                  </h2>
                  <p className="text-sm text-[var(--color-ink-secondary)] max-w-md mx-auto">
                    Switch to All days, clear profile/priority/assignee/status filters, or import today&apos;s batch from ChatGPT.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveProfile('all');
                        setActiveStatus('all');
                        setActivePriority('all');
                        setActiveAssignee('all');
                        setDateFilterMode('all');
                        setSearchQuery('');
                      }}
                      className="px-4 py-2.5 min-h-[44px] rounded-md bg-[var(--color-paper)] text-[var(--color-ink)] border border-[var(--color-rule)] hover:bg-[var(--color-paper-muted)] text-sm font-medium transition-colors cursor-pointer"
                    >
                      Show all days &amp; profiles
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsDailyImportOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-md bg-[var(--color-teal)] text-white text-sm font-medium hover:bg-[var(--color-teal-hover)] transition-colors cursor-pointer"
                    >
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      <span>Import Daily Brief</span>
                    </button>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      </main>

      <footer className="mt-12 border-t border-[var(--color-rule)] bg-[var(--color-surface)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--color-ink-muted)]">
          <p>
            OmniRank Engagement Desk · Standalone private preview. Assignments, activity, and statuses stay in this browser only.
          </p>
          <p>
            Read-only Google Sheets integration · No automated social actions or runtime AI calls.
          </p>
        </div>
      </footer>

      <DraftFormModal
        isOpen={isFormOpen}
        editingItem={editingItem}
        focusUrlOnOpen={focusUrlOnEdit}
        defaultProfileId={defaultFormProfile}
        defaultScheduledDate={activeScheduleDate}
        existingDrafts={drafts}
        accounts={accounts}
        limitUsageByProfile={limitUsageByProfile}
        storageError={storageError}
        onClose={() => {
          setIsFormOpen(false);
          setEditingItem(null);
          setFocusUrlOnEdit(false);
        }}
        onSubmit={handleFormSubmit}
      />

      <DailyBriefModal
        isOpen={isDailyImportOpen}
        existingDrafts={drafts}
        defaultDate={activeScheduleDate}
        onClose={() => setIsDailyImportOpen(false)}
        onImportValid={handleImportDailyBatch}
      />

      <SocialAccountsModal
        isOpen={isAccountsModalOpen}
        accounts={accounts}
        onClose={() => setIsAccountsModalOpen(false)}
        onSaveAccount={handleSaveAccount}
        onToggleStatus={handleToggleAccountStatus}
      />

      <ScreenshotModal
        src={lightbox?.src ?? null}
        caption={lightbox?.caption ?? ''}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
