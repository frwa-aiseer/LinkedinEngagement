import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Unlink,
} from 'lucide-react';
import {
  REQUESTED_SHEETS_SCOPE,
  REQUESTED_SHEETS_SCOPE_LABEL,
} from '../lib/googleAuth';
import {
  EXPECTED_QUEUE_HEADERS,
  extractSpreadsheetId,
  QUEUE_TAB_RANGE,
} from '../lib/sheetsFeed';
import { formatPktTimestamp } from '../lib/starterData';
import {
  DailyFeedConfig,
  DailyFeedStatus,
  DailyFeedSyncSummary,
} from '../types/desk';

interface DailyFeedPanelProps {
  status: DailyFeedStatus;
  config: DailyFeedConfig | null;
  userEmail: string | null;
  hasAccessToken: boolean;
  isSigningIn: boolean;
  todayPktDate: string;
  errorMessage: string | null;
  summary: DailyFeedSyncSummary | null;
  onSignInAndSync: (pendingSpreadsheetId?: string) => void;
  onConnectSheet: (spreadsheetId: string) => void;
  onRefresh: () => void;
  onDisconnectSheet: () => void;
  onSignOut: () => void;
}

function GoogleSignInButton({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center justify-center gap-3 px-4 py-2.5 min-h-[44px] rounded-md bg-white border border-[#747775] text-[#1F1F1F] text-sm font-medium hover:bg-[#F7F8F8] active:bg-[#EFEFEF] disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
    >
      <svg
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="w-4 h-4 shrink-0 block"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
        <path fill="none" d="M0 0h48v48H0z" />
      </svg>
      <span>{label}</span>
    </button>
  );
}

export function DailyFeedPanel({
  status,
  config,
  userEmail,
  hasAccessToken,
  isSigningIn,
  todayPktDate,
  errorMessage,
  summary,
  onSignInAndSync,
  onConnectSheet,
  onRefresh,
  onDisconnectSheet,
  onSignOut,
}: DailyFeedPanelProps) {
  const [sheetInput, setSheetInput] = useState(config?.spreadsheetId ?? '');
  const [sheetInputError, setSheetInputError] = useState<string | null>(null);
  const [isChangingSheet, setIsChangingSheet] = useState(false);
  const [showSchemaGuide, setShowSchemaGuide] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [copiedHeaders, setCopiedHeaders] = useState(false);

  const handleSheetFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = extractSpreadsheetId(sheetInput);
    if (!parsed.ok) {
      setSheetInputError(parsed.error);
      return;
    }
    setSheetInputError(null);
    setIsChangingSheet(false);

    if (hasAccessToken) {
      onConnectSheet(parsed.spreadsheetId);
    } else {
      onConnectSheet(parsed.spreadsheetId);
    }
  };

  const handleCopyExpectedHeaders = async () => {
    const tsv = EXPECTED_QUEUE_HEADERS.join('\t');
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(tsv);
        setCopiedHeaders(true);
        window.setTimeout(() => setCopiedHeaders(false), 2000);
      }
    } catch {
      // Schema guide remains visible for manual copy
      setShowSchemaGuide(true);
    }
  };

  const showConnectInput = !config || isChangingSheet;

  return (
    <section
      id="daily-feed"
      aria-labelledby="daily-feed-heading"
      className="bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg p-5 sm:p-6 space-y-4"
    >
      {/* Panel Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[var(--color-rule)]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-ink-muted)]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-teal)]">
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Read-only private Google Sheet</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>Tab {QUEUE_TAB_RANGE}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">PKT cutoff: {todayPktDate}</span>
          </div>

          <h2
            id="daily-feed-heading"
            className="font-serif text-lg sm:text-xl font-semibold text-[var(--color-ink)]"
          >
            10 a.m. Daily Feed
          </h2>

          <p className="text-xs sm:text-sm text-[var(--color-ink-secondary)]">
            Reads current and past-dated rows written by your external schedule into one private sheet, merging by stable row ID without overwriting local edits. Bookkeeping statuses remain local in this browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {config && hasAccessToken && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={status === 'loading'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium bg-[var(--color-teal)] text-white hover:bg-[var(--color-teal-hover)] disabled:opacity-60 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${status === 'loading' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{status === 'loading' ? 'Refreshing…' : 'Refresh feed'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSchemaGuide((prev) => !prev)}
            aria-expanded={showSchemaGuide}
            className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md cursor-pointer whitespace-nowrap"
          >
            <span>Sheet columns</span>
            {showSchemaGuide ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Distinct Status Banners */}
      {status === 'lost-auth' && (
        <div
          role="alert"
          className="p-4 rounded-md bg-[var(--color-amber-soft)] border border-[var(--color-rule)] flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-amber-ink)]">
              <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Google Sheets authorization required</span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--color-ink-secondary)]">
              {errorMessage ||
                'OAuth tokens are kept strictly in browser memory (never stored in localStorage). Sign in with the sheet owner account to read your remembered private sheet.'}
            </p>
            <p className="text-xs font-mono text-[var(--color-ink-muted)] break-all">
              Requested scope: {REQUESTED_SHEETS_SCOPE}
            </p>
          </div>
          <GoogleSignInButton
            label={isSigningIn ? 'Signing in…' : 'Sign in with Google'}
            disabled={isSigningIn}
            onClick={() => onSignInAndSync()}
          />
        </div>
      )}

      {(status === 'header-error' || status === 'api-error') && errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-md bg-[var(--color-crimson-soft)] border border-[var(--color-crimson)]/25 space-y-2.5"
        >
          <div className="flex items-start gap-2.5 text-sm text-[var(--color-crimson)]">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">
                {status === 'header-error'
                  ? 'Sheet header mismatch in Queue!A1:O1'
                  : 'Could not read private Google Sheet'}
              </p>
              <p className="text-xs sm:text-sm leading-relaxed">{errorMessage}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            {status === 'header-error' && (
              <button
                type="button"
                onClick={handleCopyExpectedHeaders}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--color-surface)] border border-[var(--color-rule)] text-[var(--color-ink)] rounded hover:border-[var(--color-teal)] cursor-pointer"
              >
                {copiedHeaders ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--color-teal)]" aria-hidden="true" />
                    <span>Expected A1:O1 headers copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy expected A1:O1 headers</span>
                  </>
                )}
              </button>
            )}
            <span className="text-[var(--color-ink-secondary)]">
              All existing local drafts and manual entry controls remain available below.
            </span>
          </div>
        </div>
      )}

      {status === 'no-qualifying-rows' && summary && (
        <div
          role="status"
          className="p-4 rounded-md bg-[var(--color-paper)] border border-[var(--color-rule)] space-y-2"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-ink)]">
            <AlertTriangle className="w-4 h-4 text-[var(--color-amber-ink)] shrink-0" aria-hidden="true" />
            <span>Connected &amp; verified — no qualifying rows found in Queue!A:O</span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-ink-secondary)]">
            {summary.totalDataRows === 0
              ? 'Headers in A1:O1 matched, but the Queue tab currently has no data rows.'
              : `Scanned ${summary.totalDataRows} data ${
                  summary.totalDataRows === 1 ? 'row' : 'rows'
                }, but 0 qualified for today or earlier (${todayPktDate} Asia/Karachi). ${summary.skippedCount} skipped or rejected.`}
          </p>
        </div>
      )}

      {status === 'synced' && summary && (
        <div
          role="status"
          className="p-4 rounded-md bg-[var(--color-teal-soft)]/70 border border-[var(--color-teal)]/25 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-teal)]">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Feed synced ({summary.qualifyingRows} qualifying{' '}
                {summary.qualifyingRows === 1 ? 'row' : 'rows'})
              </span>
            </span>
            <span className="font-mono tabular-nums text-[var(--color-ink-secondary)]">
              Last success: {formatPktTimestamp(summary.syncedAt)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-[var(--color-ink-secondary)]">
            <span>+{summary.addedCount} added</span>
            <span>{summary.updatedCount} refreshed</span>
            <span>{summary.preservedLocalEditsCount} local edits preserved</span>
            {summary.skippedCount > 0 && (
              <span className="text-[var(--color-amber-ink)]">{summary.skippedCount} skipped</span>
            )}
          </div>
        </div>
      )}

      {/* Row Diagnostics Drawer (warnings/rejections from last read) */}
      {summary && summary.diagnostics.length > 0 && (
        <div className="border-t border-[var(--color-rule)] pt-3 space-y-2">
          <button
            type="button"
            onClick={() => setShowDiagnostics((prev) => !prev)}
            aria-expanded={showDiagnostics}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] cursor-pointer"
          >
            <span>
              {showDiagnostics ? 'Hide' : 'Show'} row validation notes ({summary.diagnostics.length})
            </span>
            {showDiagnostics ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>

          {showDiagnostics && (
            <ul className="space-y-1.5 max-h-48 overflow-y-auto text-xs pr-1">
              {summary.diagnostics.map((d, idx) => (
                <li
                  key={`${d.rowNumber}-${d.rowId}-${idx}`}
                  className={`p-2.5 rounded border ${
                    d.level === 'rejected'
                      ? 'bg-[var(--color-crimson-soft)]/70 border-[var(--color-crimson)]/20 text-[var(--color-crimson)]'
                      : 'bg-[var(--color-amber-soft)]/70 border-[var(--color-rule)] text-[var(--color-amber-ink)]'
                  }`}
                >
                  <span className="font-mono font-semibold">
                    Row {d.rowNumber} ({d.rowId}):
                  </span>{' '}
                  <span>{d.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Connected Sheet Metadata Strip */}
      {config && !isChangingSheet && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-[var(--color-rule)] text-xs">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--color-ink)]">
              <span className="font-semibold">
                {config.sheetTitle ? config.sheetTitle : 'Private Google Sheet'}
              </span>
              <span className="text-[var(--color-ink-muted)]" aria-hidden="true">·</span>
              <span className="font-mono text-[var(--color-ink-muted)] break-all">
                ID: {config.spreadsheetId}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--color-ink-muted)]">
              {userEmail && <span>Owner session: {userEmail}</span>}
              {config.lastSuccessAt && (
                <span className="font-mono tabular-nums">
                  Last successful read: {formatPktTimestamp(config.lastSuccessAt)}
                </span>
              )}
              <span>Local-only statuses · Sheet is never modified</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSheetInput(config.spreadsheetId);
                setSheetInputError(null);
                setIsChangingSheet(true);
              }}
              className="px-3 py-1.5 min-h-[36px] text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md cursor-pointer whitespace-nowrap"
            >
              Change sheet
            </button>

            <button
              type="button"
              onClick={onDisconnectSheet}
              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-crimson)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md cursor-pointer whitespace-nowrap"
            >
              <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Forget sheet ID</span>
            </button>

            {userEmail && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Owner Authorization & Private Sheet Connection Form */}
      {showConnectInput && (
        <div className="pt-2 border-t border-[var(--color-rule)] space-y-4">
          {/* Explicit Scope Transparency Notice */}
          <div className="p-3.5 rounded-md bg-[var(--color-paper)] border border-[var(--color-rule)] space-y-1.5 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--color-ink)]">
              <ShieldCheck className="w-4 h-4 text-[var(--color-teal)] shrink-0" aria-hidden="true" />
              <span>Scope &amp; privacy notice (owner consent required)</span>
            </div>
            <p className="text-[var(--color-ink-secondary)]">
              Requested scope: <code className="font-mono text-[var(--color-ink)]">{REQUESTED_SHEETS_SCOPE_LABEL}</code>
            </p>
            <p className="text-[var(--color-ink-muted)]">
              Only your remembered Sheet ID is saved in this browser. Access tokens stay strictly in memory and clear on sign-out or reload. The sheet stays private and is never edited.
            </p>
          </div>

          <form onSubmit={handleSheetFormSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <label htmlFor="private-sheet-input" className="block text-xs font-semibold text-[var(--color-ink)]">
                Private Google Sheet URL or Spreadsheet ID
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="private-sheet-input"
                  type="text"
                  value={sheetInput}
                  onChange={(e) => {
                    setSheetInput(e.target.value);
                    setSheetInputError(null);
                  }}
                  placeholder="https://docs.google.com/spreadsheets/d/1AbC.../edit or raw Sheet ID"
                  className="flex-1 px-3.5 py-2.5 min-h-[44px] text-xs sm:text-sm font-mono bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] placeholder:font-sans focus:border-[var(--color-teal)]"
                />

                {hasAccessToken ? (
                  <button
                    type="submit"
                    className="px-4 py-2.5 min-h-[44px] text-sm font-medium bg-[var(--color-teal)] text-white hover:bg-[var(--color-teal-hover)] rounded-md cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Connect &amp; Load Sheet
                  </button>
                ) : (
                  <GoogleSignInButton
                    label={isSigningIn ? 'Signing in…' : 'Sign in with Google'}
                    disabled={isSigningIn}
                    onClick={() => {
                      const trimmed = sheetInput.trim();
                      if (trimmed) {
                        const parsed = extractSpreadsheetId(trimmed);
                        if (!parsed.ok) {
                          setSheetInputError(parsed.error);
                          return;
                        }
                        setSheetInputError(null);
                        setIsChangingSheet(false);
                        onSignInAndSync(parsed.spreadsheetId);
                      } else {
                        setSheetInputError(null);
                        onSignInAndSync();
                      }
                    }}
                  />
                )}

                {isChangingSheet && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsChangingSheet(false);
                      setSheetInputError(null);
                    }}
                    className="px-3.5 py-2.5 min-h-[44px] text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md cursor-pointer whitespace-nowrap"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {sheetInputError && (
                <p role="alert" className="text-xs text-[var(--color-crimson)] flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{sheetInputError}</span>
                </p>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Expandable Exact Schema Guide */}
      {showSchemaGuide && (
        <div className="pt-3 border-t border-[var(--color-rule)] space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[var(--color-ink)]">
              Expected tab &ldquo;Queue&rdquo; columns A1:O1
            </span>
            <button
              type="button"
              onClick={handleCopyExpectedHeaders}
              className="inline-flex items-center gap-1 text-[var(--color-teal)] hover:underline cursor-pointer"
            >
              {copiedHeaders ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copied TSV header row</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy header row (TSV)</span>
                </>
              )}
            </button>
          </div>
          <p className="font-mono text-[11px] p-3 bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md overflow-x-auto text-[var(--color-ink)]">
            {EXPECTED_QUEUE_HEADERS.join(' | ')}
          </p>
          <ul className="list-disc list-inside space-y-1 text-[var(--color-ink-secondary)]">
            <li>
              <code className="font-mono">date_pkt</code>: <code className="font-mono">YYYY-MM-DD</code> in Asia/Karachi; only current and past dates load.
            </li>
            <li>
              <code className="font-mono">profile</code>: <code className="font-mono">Moneeb Akhtar</code>, <code className="font-mono">Farwa Jafar</code>, or <code className="font-mono">PycodeAI</code>.
            </li>
            <li>
              <code className="font-mono">target_type</code>: <code className="font-mono">post</code> or <code className="font-mono">reply</code> (reply requires <code className="font-mono">commentUrn</code> or <code className="font-mono">replyUrn</code> in <code className="font-mono">exact_url</code>).
            </li>
            <li>
              <code className="font-mono">screenshot_mime</code> + <code className="font-mono">screenshot_1..7</code>: optional raw PNG/JPEG/WebP base64 split across cells (max 1 MB decoded; external image links rejected).
            </li>
          </ul>
        </div>
      )}
    </section>
  );
}
