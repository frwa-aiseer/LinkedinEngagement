import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Copy, Upload, X } from 'lucide-react';
import {
  CHATGPT_DAILY_PROMPT_TEMPLATE,
  parseDailyChatGptBrief,
  ParsedBatchCandidate,
} from '../lib/dailyBatch';
import { formatReadableDate, getProfileMeta, getTodayLocalDate } from '../lib/starterData';
import { DraftItem } from '../types/desk';

interface DailyBriefModalProps {
  isOpen: boolean;
  existingDrafts: DraftItem[];
  defaultDate: string;
  onClose: () => void;
  onImportValid: (validCandidates: ParsedBatchCandidate[], scheduledDate: string) => void;
}

export function DailyBriefModal({
  isOpen,
  existingDrafts,
  defaultDate,
  onClose,
  onImportValid,
}: DailyBriefModalProps) {
  const [rawInput, setRawInput] = useState('');
  const [scheduledDate, setScheduledDate] = useState(defaultDate || getTodayLocalDate());
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showPromptBox, setShowPromptBox] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setScheduledDate(defaultDate || getTodayLocalDate());
    setCopiedPrompt(false);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [isOpen, defaultDate]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const parsed = useMemo(
    () => parseDailyChatGptBrief(rawInput, existingDrafts),
    [rawInput, existingDrafts],
  );

  const validCandidates = useMemo(
    () => parsed.candidates.filter((c) => c.valid),
    [parsed.candidates],
  );

  if (!isOpen) return null;

  const handleCopyPrompt = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(CHATGPT_DAILY_PROMPT_TEMPLATE);
        setCopiedPrompt(true);
        window.setTimeout(() => setCopiedPrompt(false), 2000);
        return;
      }
      throw new Error('Clipboard unavailable');
    } catch {
      setShowPromptBox(true);
    }
  };

  const handleImportSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (validCandidates.length === 0) return;
    onImportValid(validCandidates, scheduledDate);
    setRawInput('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-brief-heading"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[var(--color-ink)]/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 sm:px-6 py-4 bg-[var(--color-surface)] border-b border-[var(--color-rule)]">
          <div>
            <h2
              id="daily-brief-heading"
              className="font-serif text-lg sm:text-xl font-semibold text-[var(--color-ink)]"
            >
              Import Daily ChatGPT Brief
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              Populate today&apos;s verified LinkedIn targets in one paste. Every URL is strictly validated locally.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily import dialog"
            className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleImportSubmit} className="p-5 sm:p-6 space-y-5">
          {/* Prompt Helper & Target Date */}
          <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[var(--color-ink)]">
                Step 1 · Ask ChatGPT for today&apos;s verified batch
              </p>
              <p className="text-xs text-[var(--color-ink-secondary)]">
                Copy this prompt snippet into ChatGPT so daily research outputs ready-to-paste JSON or labeled blocks.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium bg-[var(--color-surface)] border border-[var(--color-rule)] hover:border-[var(--color-teal)] text-[var(--color-ink)] rounded-md cursor-pointer whitespace-nowrap"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--color-teal)]" aria-hidden="true" />
                    <span>Prompt copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[var(--color-teal)]" aria-hidden="true" />
                    <span>Copy ChatGPT format</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowPromptBox((prev) => !prev)}
                className="px-2.5 py-2 min-h-[40px] text-xs text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] underline-offset-2 hover:underline cursor-pointer whitespace-nowrap"
              >
                {showPromptBox ? 'Hide template' : 'View template'}
              </button>
            </div>
          </div>

          {showPromptBox && (
            <pre className="p-3.5 text-xs font-mono bg-[var(--color-paper-muted)] border border-[var(--color-rule)] rounded-md overflow-x-auto text-[var(--color-ink)]">
              {CHATGPT_DAILY_PROMPT_TEMPLATE}
            </pre>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="space-y-1.5">
              <label htmlFor="batch-date" className="block text-xs font-semibold text-[var(--color-ink)]">
                Schedule for date
              </label>
              <input
                id="batch-date"
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm font-mono bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
              />
            </div>
            <p className="sm:col-span-2 text-xs text-[var(--color-ink-muted)] pb-2">
              Imported drafts will appear under <strong className="text-[var(--color-ink)]">{formatReadableDate(scheduledDate)}</strong> and count toward each profile&apos;s daily account limit when posted.
            </p>
          </div>

          {/* Paste Input */}
          <div className="space-y-1.5">
            <label htmlFor="batch-textarea" className="block text-xs font-semibold text-[var(--color-ink)]">
              Step 2 · Paste ChatGPT daily output (JSON array or &ldquo;---&rdquo; separated blocks)
            </label>
            <textarea
              ref={inputRef}
              id="batch-textarea"
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              rows={8}
              dir="auto"
              placeholder={`Profile: Moneeb Akhtar\nType: post\nTitle: Transformer thermal monitoring on 33 kV feeders\nURL: https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/\nAssignee: Moneeb Akhtar\nComment: Solid breakdown of hotspot limits...`}
              className="w-full p-3.5 text-xs sm:text-sm font-mono bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-teal)] resize-y"
            />
          </div>

          {parsed.formatError && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 text-xs bg-[var(--color-crimson-soft)] border border-[var(--color-crimson)]/25 text-[var(--color-crimson)] rounded-md"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{parsed.formatError}</span>
            </div>
          )}

          {/* Validation Preview */}
          {parsed.candidates.length > 0 && (
            <div className="space-y-2.5 border-t border-[var(--color-rule)] pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--color-ink)]">
                  Validation preview ({validCandidates.length} ready / {parsed.candidates.length} total)
                </span>
                <span className="text-[var(--color-ink-muted)]">
                  Invalid or duplicate entries are skipped automatically
                </span>
              </div>

              <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {parsed.candidates.map((cand) => {
                  const profile = getProfileMeta(cand.profileId);
                  return (
                    <li
                      key={`${cand.rowIndex}-${cand.title}`}
                      className={`p-3 rounded-md border text-xs space-y-1 ${
                        cand.valid
                          ? 'bg-[var(--color-teal-soft)]/60 border-[var(--color-teal)]/30'
                          : 'bg-[var(--color-crimson-soft)]/70 border-[var(--color-crimson)]/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--color-ink)]">
                          #{cand.rowIndex} · {profile.name} ({cand.targetType === 'reply' ? 'Reply' : 'Post'}) — {cand.title}
                        </span>
                        {cand.valid ? (
                          <span className="inline-flex items-center gap-1 text-[var(--color-teal)] font-medium shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Valid</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[var(--color-crimson)] font-medium shrink-0">
                            <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Rejected</span>
                          </span>
                        )}
                      </div>
                      {cand.valid ? (
                        <p className="font-mono text-[11px] text-[var(--color-ink-secondary)] break-all">
                          {cand.cleanUrl}
                        </p>
                      ) : (
                        <p className="text-[var(--color-crimson)]">{cand.error}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="pt-4 border-t border-[var(--color-rule)] flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={validCandidates.length === 0}
              className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] text-sm font-medium rounded-md transition-colors ${
                validCandidates.length > 0
                  ? 'bg-[var(--color-teal)] hover:bg-[var(--color-teal-hover)] text-white cursor-pointer'
                  : 'bg-[var(--color-paper-muted)] text-[var(--color-ink-muted)] border border-[var(--color-rule)] cursor-not-allowed'
              }`}
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>
                Import {validCandidates.length > 0 ? `${validCandidates.length} ` : ''}verified{' '}
                {validCandidates.length === 1 ? 'draft' : 'drafts'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
