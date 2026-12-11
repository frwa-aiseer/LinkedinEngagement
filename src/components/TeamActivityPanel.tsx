import { useMemo, useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp, Info } from 'lucide-react';
import { getPlatformMeta } from '../lib/accounts';
import { PROFILES } from '../lib/starterData';
import {
  computeTeamActivityReport,
  formatMonthPktLabel,
  getAvailablePktMonths,
} from '../lib/team';
import { DraftItem, ProfileId, SocialAccount } from '../types/desk';

interface TeamActivityPanelProps {
  drafts: DraftItem[];
  accounts: SocialAccount[];
  todayPktDate: string;
  isExpanded: boolean;
  onToggleExpand: () => void;
}

export function TeamActivityPanel({
  drafts,
  accounts,
  todayPktDate,
  isExpanded,
  onToggleExpand,
}: TeamActivityPanelProps) {
  const availableMonths = useMemo(
    () => getAvailablePktMonths(drafts, todayPktDate),
    [drafts, todayPktDate],
  );

  const [selectedMonth, setSelectedMonth] = useState<string>(() => todayPktDate.slice(0, 7));
  const [brandFilter, setBrandFilter] = useState<'all' | ProfileId>('all');
  const [accountFilter, setAccountFilter] = useState<'all' | string>('all');

  const effectiveMonth = availableMonths.includes(selectedMonth)
    ? selectedMonth
    : availableMonths[0] ?? todayPktDate.slice(0, 7);

  const report = useMemo(
    () =>
      computeTeamActivityReport(drafts, accounts, {
        monthPkt: effectiveMonth,
        brandFilter,
        accountFilter,
      }),
    [drafts, accounts, effectiveMonth, brandFilter, accountFilter],
  );

  return (
    <section
      id="team-activity"
      aria-labelledby="team-activity-heading"
      className="bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg p-5 sm:p-6 space-y-4"
    >
      {/* Compact Header & Summary Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-ink-muted)]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-ink)]">
              <BarChart3 className="w-3.5 h-3.5 text-[var(--color-teal)] shrink-0" aria-hidden="true" />
              <span>Team Activity (PKT Month)</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-[var(--color-amber-ink)]">
              This browser only — not shared across devices
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2
              id="team-activity-heading"
              className="font-serif text-lg font-semibold text-[var(--color-ink)]"
            >
              {formatMonthPktLabel(report.monthPkt)}
            </h2>
            <p className="text-xs font-mono tabular-nums text-[var(--color-ink-secondary)]">
              {report.totalOpen} assigned/open · {report.totalDoneInMonth} done ({report.totalPostedCommentsInMonth}{' '}
              comments, {report.totalPostedRepliesInMonth} replies)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md cursor-pointer whitespace-nowrap self-start sm:self-center shrink-0"
        >
          <span>{isExpanded ? 'Collapse activity' : 'View breakdown'}</span>
          {isExpanded ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {isExpanded && (
        <div className="pt-4 border-t border-[var(--color-rule)] space-y-5">
          {/* Month (PKT), Brand, and Account/Platform Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor="activity-month-select" className="block text-xs font-medium text-[var(--color-ink-secondary)]">
                Month (Asia/Karachi)
              </label>
              <select
                id="activity-month-select"
                value={effectiveMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full px-3 py-2 min-h-[40px] text-xs sm:text-sm bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
              >
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatMonthPktLabel(ym)} ({ym})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="activity-brand-select" className="block text-xs font-medium text-[var(--color-ink-secondary)]">
                Brand / Profile
              </label>
              <select
                id="activity-brand-select"
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value as 'all' | ProfileId)}
                className="w-full px-3 py-2 min-h-[40px] text-xs sm:text-sm bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
              >
                <option value="all">All brands</option>
                {PROFILES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.niche})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="activity-account-select" className="block text-xs font-medium text-[var(--color-ink-secondary)]">
                Platform / Account
              </label>
              <select
                id="activity-account-select"
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="w-full px-3 py-2 min-h-[40px] text-xs sm:text-sm bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
              >
                <option value="all">All platforms &amp; accounts</option>
                {accounts.map((acct) => (
                  <option key={acct.id} value={acct.id}>
                    {acct.ownerBrand} · {getPlatformMeta(acct.platform).label}
                    {acct.status === 'inactive' ? ' (Inactive)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Per-Person Attribution Table (Desktop) & Cards (Mobile) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <h3 className="font-semibold text-[var(--color-ink)]">
                Per-operator activity (attributed to actual person who marked Posted)
              </h3>
              <span className="text-[var(--color-ink-muted)]">
                Distinct from social posting brand/profile
              </span>
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto border border-[var(--color-rule)] rounded-md">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[var(--color-paper)] border-b border-[var(--color-rule)] text-xs text-[var(--color-ink-muted)]">
                    <th className="py-2.5 px-3.5 font-medium">Team member</th>
                    <th className="py-2.5 px-3.5 font-medium text-right">Assigned / Open</th>
                    <th className="py-2.5 px-3.5 font-medium text-right">Urgent Replies</th>
                    <th className="py-2.5 px-3.5 font-medium text-right">Done ({effectiveMonth})</th>
                    <th className="py-2.5 px-3.5 font-medium text-right">Comments</th>
                    <th className="py-2.5 px-3.5 font-medium text-right">Replies</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-rule)]">
                  {report.byMember.map((row) => (
                    <tr key={row.member} className="hover:bg-[var(--color-paper)]/50">
                      <td className="py-2.5 px-3.5 font-medium text-[var(--color-ink)]">
                        {row.member}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[var(--color-ink)]">
                        {row.assignedOpen}
                      </td>
                      <td
                        className={`py-2.5 px-3.5 text-right font-mono tabular-nums ${
                          row.openReplies > 0
                            ? 'text-[var(--color-crimson)] font-semibold'
                            : 'text-[var(--color-ink-muted)]'
                        }`}
                      >
                        {row.openReplies}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-semibold text-[var(--color-teal)]">
                        {row.doneInMonth}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[var(--color-ink-secondary)]">
                        {row.postedCommentsInMonth}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-[var(--color-ink-secondary)]">
                        {row.postedRepliesInMonth}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="grid grid-cols-1 gap-2.5 md:hidden">
              {report.byMember.map((row) => (
                <div
                  key={row.member}
                  className="p-3.5 rounded-md bg-[var(--color-paper)] border border-[var(--color-rule)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--color-ink)]">
                      {row.member}
                    </span>
                    <span className="font-mono text-xs tabular-nums font-semibold text-[var(--color-teal)]">
                      {row.doneInMonth} done
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-[var(--color-ink-secondary)]">
                    <span>{row.assignedOpen} open</span>
                    <span>·</span>
                    <span className={row.openReplies > 0 ? 'text-[var(--color-crimson)] font-semibold' : ''}>
                      {row.openReplies} urgent replies
                    </span>
                    <span>·</span>
                    <span>
                      {row.postedCommentsInMonth} comments / {row.postedRepliesInMonth} replies
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Compact Breakdown by Brand & Platform/Account */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[var(--color-rule)]">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[var(--color-ink)]">
                Breakdown by Brand / Profile ({effectiveMonth})
              </h3>
              <ul className="divide-y divide-[var(--color-rule)] border border-[var(--color-rule)] rounded-md bg-[var(--color-paper)]/50 text-xs">
                {report.byBrand.map((b) => (
                  <li key={b.profileId} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--color-ink)]">{b.brandName}</span>
                    <span className="font-mono tabular-nums text-[var(--color-ink-secondary)]">
                      {b.openCount} open ·{' '}
                      <strong className="text-[var(--color-teal)]">{b.doneInMonth} done</strong> (
                      {b.postedCommentsInMonth}c / {b.postedRepliesInMonth}r)
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[var(--color-ink)]">
                Breakdown by Platform / Account ({effectiveMonth})
              </h3>
              <ul className="divide-y divide-[var(--color-rule)] border border-[var(--color-rule)] rounded-md bg-[var(--color-paper)]/50 text-xs">
                {report.byAccount.map((a) => {
                  const pMeta = getPlatformMeta(a.platform);
                  return (
                    <li key={a.accountId} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-medium text-[var(--color-ink)]">{a.label}</span>
                        <span className="text-[var(--color-ink-muted)] ml-1.5">
                          · {pMeta.label}
                          {!pMeta.supportsAutoFeed ? ' (Configured only · Manual)' : ''}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-[var(--color-ink-secondary)] shrink-0">
                        {a.openCount} open ·{' '}
                        <strong className="text-[var(--color-teal)]">{a.doneInMonth} done</strong>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Honest Legacy Undated Notice */}
          {(report.legacyUnknownPostedCount > 0 || report.legacyUnknownActorInMonthCount > 0) && (
            <div className="p-3 rounded-md bg-[var(--color-paper)] border border-[var(--color-rule)] flex items-start gap-2 text-xs text-[var(--color-ink-secondary)]">
              <Info className="w-4 h-4 text-[var(--color-ink-muted)] mt-0.5 shrink-0" aria-hidden="true" />
              <div className="space-y-0.5">
                {report.legacyUnknownPostedCount > 0 && (
                  <p>
                    <strong className="font-mono tabular-nums text-[var(--color-ink)]">
                      {report.legacyUnknownPostedCount}
                    </strong>{' '}
                    legacy posted {report.legacyUnknownPostedCount === 1 ? 'record has' : 'records have'} an{' '}
                    <strong>unknown</strong> completion date (pre-dating completion timestamps) and{' '}
                    {report.legacyUnknownPostedCount === 1 ? 'is' : 'are'} excluded from monthly totals rather than inventing dates.
                  </p>
                )}
                {report.legacyUnknownActorInMonthCount > 0 && (
                  <p>
                    <strong className="font-mono tabular-nums text-[var(--color-ink)]">
                      {report.legacyUnknownActorInMonthCount}
                    </strong>{' '}
                    completed {report.legacyUnknownActorInMonthCount === 1 ? 'record in' : 'records in'}{' '}
                    {effectiveMonth} has an unknown operator.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
