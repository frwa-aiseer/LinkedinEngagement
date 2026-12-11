import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  CornerDownRight,
  Globe,
  Keyboard,
  Search,
  SlidersHorizontal,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { formatReadableDate, PROFILES, STATUS_OPTIONS } from '../lib/starterData';
import { TEAM_ROSTER } from '../lib/team';
import {
  AssigneeFilter,
  DailyLimitsMap,
  DateFilterMode,
  PriorityFilter,
  ProfileFilter,
  ProfileId,
  ProfileLimitUsage,
  QueueCounts,
  StatusFilter,
} from '../types/desk';

interface QueueControlsProps {
  activeProfile: ProfileFilter;
  activeStatus: StatusFilter;
  activePriority: PriorityFilter;
  activeAssignee: AssigneeFilter;
  dateFilterMode: DateFilterMode;
  selectedDate: string;
  todayDate: string;
  unpostedEarlierCount: number;
  searchQuery: string;
  counts: QueueCounts;
  filteredCount: number;
  dailyLimits: DailyLimitsMap;
  limitUsageByProfile: Record<ProfileId, ProfileLimitUsage>;
  showUrduGuide: boolean;
  showShortcuts: boolean;
  isActivityExpanded: boolean;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectProfile: (profile: ProfileFilter) => void;
  onSelectStatus: (status: StatusFilter) => void;
  onSelectPriority: (priority: PriorityFilter) => void;
  onSelectAssignee: (assignee: AssigneeFilter) => void;
  onChangeDateFilter: (mode: DateFilterMode, customDate?: string) => void;
  onRolloverEarlierToToday: () => void;
  onUpdateDailyLimit: (profileId: ProfileId, nextLimit: number) => void;
  onOpenDailyImport: () => void;
  onOpenSocialAccounts: () => void;
  onToggleTeamActivity: () => void;
  onSearchChange: (query: string) => void;
  onToggleUrduGuide: () => void;
  onToggleShortcuts: () => void;
}

export function QueueControls({
  activeProfile,
  activeStatus,
  activePriority,
  activeAssignee,
  dateFilterMode,
  selectedDate,
  todayDate,
  unpostedEarlierCount,
  searchQuery,
  counts,
  filteredCount,
  dailyLimits,
  limitUsageByProfile,
  showUrduGuide,
  showShortcuts,
  isActivityExpanded,
  searchInputRef,
  onSelectProfile,
  onSelectStatus,
  onSelectPriority,
  onSelectAssignee,
  onChangeDateFilter,
  onRolloverEarlierToToday,
  onUpdateDailyLimit,
  onOpenDailyImport,
  onOpenSocialAccounts,
  onToggleTeamActivity,
  onSearchChange,
  onToggleUrduGuide,
  onToggleShortcuts,
}: QueueControlsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [editingLimits, setEditingLimits] = useState(false);

  const tabs: Array<{ id: ProfileFilter; label: string; niche?: string; count: number }> = [
    { id: 'all', label: 'All profiles', count: counts.total },
    ...PROFILES.map((p) => ({
      id: p.id as ProfileFilter,
      label: p.name,
      niche: p.niche,
      count: counts.byProfile[p.id],
    })),
  ];

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') {
      return;
    }
    event.preventDefault();
    let nextIndex = index;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    }
    const nextTab = tabs[nextIndex];
    onSelectProfile(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  };

  const activeDateLabel =
    dateFilterMode === 'all'
      ? 'All dates'
      : dateFilterMode === 'today'
        ? `Today · ${formatReadableDate(todayDate)}`
        : formatReadableDate(selectedDate);

  return (
    <div className="space-y-6">
      {/* Editorial Desk Heading & Queue Summary Row */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 border-b border-[var(--color-rule)] pb-5">
        <div className="max-w-2xl">
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[var(--color-ink)] tracking-tight [text-wrap:balance]">
            Daily LinkedIn Engagement Queue
          </h1>
          <p className="mt-1.5 text-sm text-[var(--color-ink-secondary)]">
            Showing <strong className="font-medium text-[var(--color-ink)]">{activeDateLabel}</strong>. Statuses and daily account limits are tracked locally in this browser.
          </p>
        </div>

        {/* Clean Tabular Queue Counters (zero pills) */}
        <dl
          aria-label="Queue counters"
          className="grid grid-cols-4 gap-4 sm:gap-6 pt-2 lg:pt-0 border-t lg:border-t-0 border-[var(--color-rule)]"
        >
          <div>
            <dt className="text-xs text-[var(--color-ink-muted)]">New</dt>
            <dd className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-[var(--color-ink)]">
              {counts.new}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--color-ink-muted)]">Assigned</dt>
            <dd className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-[var(--color-teal)]">
              {counts.assigned}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--color-ink-muted)]">Posted</dt>
            <dd className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-[var(--color-ink)]">
              {counts.posted}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--color-ink-muted)]">Skipped</dt>
            <dd className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-[var(--color-ink-muted)]">
              {counts.skipped}
            </dd>
          </div>
        </dl>
      </div>

      {/* Daily Date Switcher + Batch ChatGPT Import Bar */}
      <section
        aria-label="Daily schedule and batch import"
        className="bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink)] mr-1">
            <Calendar className="w-3.5 h-3.5 text-[var(--color-teal)]" aria-hidden="true" />
            <span>Daily view:</span>
          </span>

          <button
            type="button"
            onClick={() => onChangeDateFilter('today')}
            aria-pressed={dateFilterMode === 'today'}
            className={`px-3 py-1.5 min-h-[38px] text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              dateFilterMode === 'today'
                ? 'bg-[var(--color-ink)] text-white border-[var(--color-ink)]'
                : 'bg-[var(--color-paper)] text-[var(--color-ink-secondary)] border-[var(--color-rule)] hover:text-[var(--color-ink)]'
            }`}
          >
            Today ({todayDate})
          </button>

          <button
            type="button"
            onClick={() => onChangeDateFilter('all')}
            aria-pressed={dateFilterMode === 'all'}
            className={`px-3 py-1.5 min-h-[38px] text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              dateFilterMode === 'all'
                ? 'bg-[var(--color-ink)] text-white border-[var(--color-ink)]'
                : 'bg-[var(--color-paper)] text-[var(--color-ink-secondary)] border-[var(--color-rule)] hover:text-[var(--color-ink)]'
            }`}
          >
            All days
          </button>

          <label htmlFor="daily-date-picker" className="sr-only">
            Filter by specific date
          </label>
          <input
            id="daily-date-picker"
            type="date"
            value={dateFilterMode === 'custom' ? selectedDate : todayDate}
            onChange={(e) => {
              if (e.target.value) {
                onChangeDateFilter(e.target.value === todayDate ? 'today' : 'custom', e.target.value);
              }
            }}
            className="px-2.5 py-1.5 min-h-[38px] text-xs font-mono bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unpostedEarlierCount > 0 && (
            <button
              type="button"
              onClick={onRolloverEarlierToToday}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium bg-[var(--color-amber-soft)] text-[var(--color-amber-ink)] border border-[var(--color-rule)] hover:border-[var(--color-amber-ink)]/40 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Move {unpostedEarlierCount} unposted from earlier days to Today</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenDailyImport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium bg-[var(--color-teal-soft)] text-[var(--color-teal)] border border-[var(--color-teal)]/30 hover:bg-[var(--color-teal)] hover:text-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import Daily Brief</span>
          </button>
        </div>
      </section>

      {/* Per-Profile Daily Account Limits Utilization Strip */}
      <section
        id="account-limits"
        aria-label="Daily account limit utilization"
        className="bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold text-[var(--color-ink)]">
              Daily Account Limit Utilization ({formatReadableDate(dateFilterMode === 'custom' ? selectedDate : todayDate)})
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              Tracks how many manual LinkedIn comments/replies each profile posts per day against its safe daily limit.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingLimits((prev) => !prev)}
            aria-expanded={editingLimits}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{editingLimits ? 'Done editing limits' : 'Adjust daily limits'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          {PROFILES.map((profile) => {
            const usage = limitUsageByProfile[profile.id];
            const pct = Math.min(100, Math.round((usage.postedToday / Math.max(1, usage.limit)) * 100));
            return (
              <div
                key={profile.id}
                className="p-3.5 rounded-md bg-[var(--color-paper)] border border-[var(--color-rule)] space-y-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-sm font-semibold text-[var(--color-ink)]">{profile.name}</span>
                    <span className="text-xs text-[var(--color-ink-muted)] ml-1.5">({profile.niche})</span>
                  </div>
                  <span
                    className={`font-mono text-xs tabular-nums font-semibold shrink-0 ${
                      usage.atOrOverLimit ? 'text-[var(--color-crimson)]' : 'text-[var(--color-teal)]'
                    }`}
                  >
                    {usage.postedToday} / {usage.limit} posted
                  </span>
                </div>

                {/* Clean progress bar */}
                <div
                  className="h-1.5 w-full bg-[var(--color-paper-muted)] rounded-full overflow-hidden"
                  role="progressbar"
                  aria-valuenow={usage.postedToday}
                  aria-valuemin={0}
                  aria-valuemax={usage.limit}
                  aria-label={`${profile.name} daily limit usage`}
                >
                  <div
                    className={`h-full transition-all ${
                      usage.atOrOverLimit ? 'bg-[var(--color-crimson)]' : 'bg-[var(--color-teal)]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
                  <span>{usage.queuedToday} queued today</span>
                  <span>{usage.remaining} left</span>
                </div>

                {editingLimits && (
                  <div className="pt-2 border-t border-[var(--color-rule)] flex items-center justify-between gap-2">
                    <label htmlFor={`limit-${profile.id}`} className="text-xs text-[var(--color-ink-secondary)]">
                      Daily cap:
                    </label>
                    <input
                      id={`limit-${profile.id}`}
                      type="number"
                      min={1}
                      max={50}
                      value={dailyLimits[profile.id]}
                      onChange={(e) => {
                        const parsed = Number.parseInt(e.target.value, 10);
                        if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 50) {
                          onUpdateDailyLimit(profile.id, parsed);
                        }
                      }}
                      className="w-20 px-2 py-1 text-xs font-mono tabular-nums bg-[var(--color-surface)] border border-[var(--color-rule)] rounded text-[var(--color-ink)]"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Profile Tabs */}
      <div className="border-b border-[var(--color-rule)] overflow-x-auto">
        <div
          role="tablist"
          aria-label="Filter by profile"
          className="flex items-stretch gap-1 min-w-max"
        >
          {tabs.map((tab, index) => {
            const isActive = activeProfile === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onSelectProfile(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={`relative px-4 py-3 min-h-[44px] text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-baseline gap-2 border-b-2 ${
                  isActive
                    ? 'border-[var(--color-teal)] text-[var(--color-ink)] font-semibold'
                    : 'border-transparent text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] hover:border-[var(--color-rule-strong)]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.niche && (
                  <span className="text-xs font-normal text-[var(--color-ink-muted)]">
                    ({tab.niche})
                  </span>
                )}
                <span className="font-mono text-xs tabular-nums text-[var(--color-ink-muted)]">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Priority Summary, Priority Filter & Team Assignee Filter */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg p-3.5 sm:p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Priority Summary + Filter */}
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by priority">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink)] mr-0.5">
              <CornerDownRight
                className={`w-3.5 h-3.5 ${counts.urgentReplies > 0 ? 'text-[var(--color-crimson)]' : 'text-[var(--color-ink-muted)]'}`}
                aria-hidden="true"
              />
              <span>Priority:</span>
            </span>

            <button
              type="button"
              onClick={() => onSelectPriority('all')}
              aria-pressed={activePriority === 'all'}
              className={`px-3 py-1.5 min-h-[38px] text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                activePriority === 'all'
                  ? 'bg-[var(--color-ink)] text-white border-[var(--color-ink)]'
                  : 'bg-[var(--color-paper)] text-[var(--color-ink-secondary)] border-[var(--color-rule)] hover:text-[var(--color-ink)]'
              }`}
            >
              All priorities
            </button>

            <button
              type="button"
              onClick={() => onSelectPriority('urgent-replies')}
              aria-pressed={activePriority === 'urgent-replies'}
              className={`px-3 py-1.5 min-h-[38px] text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap font-mono tabular-nums ${
                activePriority === 'urgent-replies'
                  ? 'bg-[var(--color-crimson)] text-white border-[var(--color-crimson)]'
                  : counts.urgentReplies > 0
                    ? 'bg-[var(--color-crimson-soft)] text-[var(--color-crimson)] border-[var(--color-crimson)]/30 hover:border-[var(--color-crimson)]'
                    : 'bg-[var(--color-paper)] text-[var(--color-ink-secondary)] border-[var(--color-rule)] hover:text-[var(--color-ink)]'
              }`}
            >
              High priority · Replies ({counts.urgentReplies})
            </button>

            <button
              type="button"
              onClick={() => onSelectPriority('top-level-posts')}
              aria-pressed={activePriority === 'top-level-posts'}
              className={`px-3 py-1.5 min-h-[38px] text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap font-mono tabular-nums ${
                activePriority === 'top-level-posts'
                  ? 'bg-[var(--color-ink)] text-white border-[var(--color-ink)]'
                  : 'bg-[var(--color-paper)] text-[var(--color-ink-secondary)] border-[var(--color-rule)] hover:text-[var(--color-ink)]'
              }`}
            >
              Open top-level posts ({counts.openTopLevelPosts})
            </button>
          </div>

          {/* Team Assignee Filter */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Users className="w-3.5 h-3.5 text-[var(--color-teal)] shrink-0" aria-hidden="true" />
            <label htmlFor="queue-assignee-filter" className="font-medium text-[var(--color-ink-secondary)] whitespace-nowrap">
              Assignee:
            </label>
            <select
              id="queue-assignee-filter"
              value={activeAssignee}
              onChange={(e) => onSelectAssignee(e.target.value as AssigneeFilter)}
              className="min-h-[38px] px-2.5 py-1.5 text-xs font-medium bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] cursor-pointer focus:border-[var(--color-teal)]"
            >
              <option value="all">All team members</option>
              {TEAM_ROSTER.map((member) => (
                <option key={member} value={member}>
                  {member}
                </option>
              ))}
            </select>
            <span className="text-[11px] text-[var(--color-ink-muted)]">
              This browser only — not shared across devices
            </span>
          </div>
        </div>
      </div>

      {/* Status Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
          <button
            type="button"
            onClick={() => onSelectStatus('all')}
            aria-pressed={activeStatus === 'all'}
            className={`px-3 py-2 min-h-[40px] text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeStatus === 'all'
                ? 'bg-[var(--color-ink)] text-white border-[var(--color-ink)]'
                : 'bg-[var(--color-surface)] text-[var(--color-ink-secondary)] border-[var(--color-rule)] hover:border-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            All statuses
          </button>
          {STATUS_OPTIONS.map((opt) => {
            const selected = activeStatus === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onSelectStatus(opt.value)}
                aria-pressed={selected}
                className={`px-3 py-2 min-h-[40px] text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selected
                    ? 'bg-[var(--color-ink)] text-white border-[var(--color-ink)]'
                    : 'bg-[var(--color-surface)] text-[var(--color-ink-secondary)] border-[var(--color-rule)] hover:border-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search
              className="w-4 h-4 text-[var(--color-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search titles, drafts, assignees…"
              aria-label="Search engagement drafts"
              className="w-full pl-9 pr-8 py-2 min-h-[40px] text-sm bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-teal)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex md:hidden items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onToggleTeamActivity}
              aria-expanded={isActivityExpanded}
              aria-label="View Team Activity"
              className={`p-2.5 min-h-[40px] min-w-[40px] rounded-md border transition-colors cursor-pointer ${
                isActivityExpanded
                  ? 'bg-[var(--color-teal-soft)] border-[var(--color-teal)] text-[var(--color-teal)]'
                  : 'bg-[var(--color-surface)] border-[var(--color-rule)] text-[var(--color-ink-secondary)]'
              }`}
            >
              <BarChart3 className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenSocialAccounts}
              aria-label="Open Social Accounts settings"
              className="p-2.5 min-h-[40px] min-w-[40px] rounded-md border bg-[var(--color-surface)] border-[var(--color-rule)] text-[var(--color-ink-secondary)] transition-colors cursor-pointer"
            >
              <Globe className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onToggleUrduGuide}
              aria-expanded={showUrduGuide}
              aria-label="Toggle Urdu WhatsApp instructions"
              className={`p-2.5 min-h-[40px] min-w-[40px] rounded-md border transition-colors cursor-pointer ${
                showUrduGuide
                  ? 'bg-[var(--color-teal-soft)] border-[var(--color-teal)] text-[var(--color-teal)]'
                  : 'bg-[var(--color-surface)] border-[var(--color-rule)] text-[var(--color-ink-secondary)]'
              }`}
            >
              <BookOpen className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onToggleShortcuts}
              aria-expanded={showShortcuts}
              aria-label="Toggle keyboard controls"
              className={`p-2.5 min-h-[40px] min-w-[40px] rounded-md border transition-colors cursor-pointer ${
                showShortcuts
                  ? 'bg-[var(--color-teal-soft)] border-[var(--color-teal)] text-[var(--color-teal)]'
                  : 'bg-[var(--color-surface)] border-[var(--color-rule)] text-[var(--color-ink-secondary)]'
              }`}
            >
              <Keyboard className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Optional Urdu WhatsApp Instructions Panel */}
      {showUrduGuide && (
        <aside
          aria-label="Urdu manual posting instructions"
          className="bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-4 border-b border-[var(--color-rule)] pb-3">
            <div>
              <h2 className="font-serif text-base font-semibold text-[var(--color-ink)]">
                Optional Urdu WhatsApp Instructions
              </h2>
              <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
                WhatsApp links only prefill this Urdu handoff checklist alongside the verified target URL and draft comment.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleUrduGuide}
              aria-label="Close Urdu instructions"
              className="p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div dir="rtl" lang="ur" className="font-urdu text-sm sm:text-base text-[var(--color-ink)] space-y-2">
            <p className="font-semibold text-[var(--color-teal)]">
              دستی لنکڈ ان انگیجمنٹ کی ہدایات (اومنی رینک ڈیسک)
            </p>
            <ol className="list-decimal list-inside space-y-1.5 text-[var(--color-ink-secondary)]">
              <li>روزانہ ریسرچ اور ڈرافٹس ChatGPT سے الگ موصول ہوتے ہیں؛ یہاں صرف تصدیق شدہ LinkedIn لنک اور اسکرین شاٹ شامل کریں۔</li>
              <li>تصدیق شدہ لنک کھول کر پوسٹ یا متعلقہ کمنٹ (Reply) کا سیاق و سباق خود پڑھیں۔</li>
              <li>ڈرافٹ کاپی کریں، ضرورت کے مطابق ترمیم کریں، اور LinkedIn پر دستی طور پر پوسٹ کریں۔</li>
              <li>پوسٹنگ مکمل ہونے کے بعد اس براؤزر میں اسٹیٹس کو &ldquo;Posted&rdquo; پر تبدیل کر دیں۔</li>
            </ol>
          </div>
        </aside>
      )}

      {/* Optional Visible Keyboard Controls Reference */}
      {showShortcuts && (
        <aside
          aria-label="Keyboard controls"
          className="bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[var(--color-ink-secondary)]">
            <span className="font-semibold text-[var(--color-ink)]">Keyboard controls:</span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono text-xs bg-[var(--color-paper-muted)] border border-[var(--color-rule)] rounded text-[var(--color-ink)]">
                N
              </kbd>{' '}
              New draft
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono text-xs bg-[var(--color-paper-muted)] border border-[var(--color-rule)] rounded text-[var(--color-ink)]">
                /
              </kbd>{' '}
              Focus search
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono text-xs bg-[var(--color-paper-muted)] border border-[var(--color-rule)] rounded text-[var(--color-ink)]">
                ← / →
              </kbd>{' '}
              Switch profile tabs
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 font-mono text-xs bg-[var(--color-paper-muted)] border border-[var(--color-rule)] rounded text-[var(--color-ink)]">
                Esc
              </kbd>{' '}
              Close open dialogs
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleShortcuts}
            aria-label="Close keyboard controls"
            className="self-end sm:self-center p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </aside>
      )}

      {/* Quiet count line */}
      <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)]">
        <p className="tabular-nums">
          Showing <span className="font-medium text-[var(--color-ink)]">{filteredCount}</span> of{' '}
          <span className="font-medium text-[var(--color-ink)]">{counts.total}</span>{' '}
          {counts.total === 1 ? 'draft' : 'drafts'} {dateFilterMode === 'all' ? 'across all days' : `for ${activeDateLabel}`}
        </p>
        {(activeProfile !== 'all' ||
          activeStatus !== 'all' ||
          activePriority !== 'all' ||
          activeAssignee !== 'all' ||
          searchQuery.trim() !== '' ||
          dateFilterMode !== 'today') && (
          <button
            type="button"
            onClick={() => {
              onSelectProfile('all');
              onSelectStatus('all');
              onSelectPriority('all');
              onSelectAssignee('all');
              onChangeDateFilter('today');
              onSearchChange('');
            }}
            className="text-[var(--color-teal)] hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>
    </div>
  );
}
