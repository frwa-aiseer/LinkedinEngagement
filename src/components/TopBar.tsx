import { Plus } from 'lucide-react';

interface TopBarProps {
  showUrduGuide: boolean;
  showShortcuts: boolean;
  isActivityExpanded: boolean;
  onOpenTeamActivity: () => void;
  onOpenSocialAccounts: () => void;
  onToggleUrduGuide: () => void;
  onToggleShortcuts: () => void;
  onOpenNewDraft: () => void;
}

export function TopBar({
  showUrduGuide,
  showShortcuts,
  isActivityExpanded,
  onOpenTeamActivity,
  onOpenSocialAccounts,
  onToggleUrduGuide,
  onToggleShortcuts,
  onOpenNewDraft,
}: TopBarProps) {
  return (
    <>
      <header className="bg-[var(--color-surface)] border-b border-[var(--color-rule)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#desk-queue"
            className="font-serif text-lg sm:text-xl font-semibold tracking-tight text-[var(--color-ink)] whitespace-nowrap shrink-0"
          >
            OmniRank Engagement Desk
          </a>

          <nav aria-label="Desk sections" className="hidden md:flex items-center gap-5 text-sm text-[var(--color-ink-secondary)]">
            <a
              href="#daily-feed"
              className="hover:text-[var(--color-ink)] underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              10 a.m. Feed
            </a>
            <button
              type="button"
              onClick={onOpenTeamActivity}
              aria-expanded={isActivityExpanded}
              className={`cursor-pointer underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                isActivityExpanded
                  ? 'text-[var(--color-teal)] underline font-medium'
                  : 'hover:text-[var(--color-ink)] hover:underline'
              }`}
            >
              Team Activity
            </button>
            <button
              type="button"
              onClick={onOpenSocialAccounts}
              className="cursor-pointer hover:text-[var(--color-ink)] underline-offset-4 hover:underline transition-colors whitespace-nowrap shrink-0"
            >
              Social Accounts
            </button>
            <button
              type="button"
              onClick={onToggleUrduGuide}
              aria-expanded={showUrduGuide}
              className={`cursor-pointer underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                showUrduGuide
                  ? 'text-[var(--color-teal)] underline font-medium'
                  : 'hover:text-[var(--color-ink)] hover:underline'
              }`}
            >
              Urdu Guide
            </button>
            <button
              type="button"
              onClick={onToggleShortcuts}
              aria-expanded={showShortcuts}
              className={`cursor-pointer underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                showShortcuts
                  ? 'text-[var(--color-teal)] underline font-medium'
                  : 'hover:text-[var(--color-ink)] hover:underline'
              }`}
            >
              Shortcuts
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenNewDraft}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-md bg-[var(--color-teal)] text-white text-sm font-medium hover:bg-[var(--color-teal-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Add Draft</span>
            </button>
          </div>
        </div>
      </header>

      <section
        aria-label="Preview environment notice"
        className="bg-[var(--color-paper-muted)] border-b border-[var(--color-rule)]"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[var(--color-ink)]">
            <span className="font-semibold">Preview · this browser only</span>
            <span className="text-[var(--color-ink-muted)]" aria-hidden="true">
              /
            </span>
            <span className="font-medium text-[var(--color-teal)]">
              Daily drafts still arrive in ChatGPT
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-ink-secondary)]">
            Optional read-only 10 a.m. Google Sheet feed + full manual fallback. Assignments, activity, and statuses stay in this browser only.
          </p>
        </div>
      </section>
    </>
  );
}
