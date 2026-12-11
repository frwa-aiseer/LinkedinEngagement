import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  CornerDownRight,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Link2,
  Maximize2,
  MessageSquare,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import {
  getPlatformMeta,
  getSafeVerifiedTargetUrl,
  resolveDraftAccountId,
  resolveDraftPlatform,
} from '../lib/accounts';
import { formatReadableDate, getProfileMeta, STATUS_OPTIONS } from '../lib/starterData';
import {
  isKnownTeamMember,
  isUrgentReply,
  resolveAssigneeOrDefault,
  TEAM_ROSTER,
} from '../lib/team';
import { buildWhatsAppPrefillText, buildWhatsAppShareUrl } from '../lib/validators';
import { DraftItem, DraftStatus, ProfileLimitUsage, SocialAccount } from '../types/desk';

interface DraftCardProps {
  item: DraftItem;
  accounts: SocialAccount[];
  limitUsage: ProfileLimitUsage;
  todayDate: string;
  onUpdateComment: (id: string, nextComment: string) => void;
  onUpdateStatus: (id: string, nextStatus: DraftStatus) => void;
  onUpdateAssignee: (id: string, nextAssignee: string) => void;
  onUndoDone: (id: string) => void;
  onEdit: (item: DraftItem, focusUrl?: boolean) => void;
  onDelete: (id: string) => void;
  onOpenScreenshot: (src: string, caption: string) => void;
  onAnnounce: (message: string) => void;
}

export function DraftCard({
  item,
  accounts,
  limitUsage,
  todayDate,
  onUpdateComment,
  onUpdateStatus,
  onUpdateAssignee,
  onUndoDone,
  onEdit,
  onDelete,
  onOpenScreenshot,
  onAnnounce,
}: DraftCardProps) {
  const profile = getProfileMeta(item.profileId);
  const urgentReply = isUrgentReply(item);
  const resolvedPlatform = resolveDraftPlatform(item, accounts);
  const platformMeta = getPlatformMeta(resolvedPlatform);
  const resolvedAccountId = resolveDraftAccountId(item, accounts);
  const linkedAccount = accounts.find((a) => a.id === resolvedAccountId) ?? null;
  const postingBrandLabel = linkedAccount ? linkedAccount.ownerBrand : profile.name;
  const isManualFuturePlatform = !platformMeta.supportsAutoFeed;

  const safeTargetUrl = getSafeVerifiedTargetUrl(item, accounts);
  const effectiveAssignee = resolveAssigneeOrDefault(item.assignee);
  const hasNonRosterLegacyAssignee = !isKnownTeamMember(effectiveAssignee);

  const [draftText, setDraftText] = useState(item.comment);
  const liveItem = draftText === item.comment ? item : { ...item, comment: draftText };
  const whatsAppUrl = buildWhatsAppShareUrl(liveItem, safeTargetUrl);
  const whatsAppPreviewText = buildWhatsAppPrefillText(liveItem, safeTargetUrl);

  const [savedFeedback, setSavedFeedback] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'idle' | 'comment' | 'link' | 'whatsapp' | 'fallback'>('idle');
  const [manualCopyContent, setManualCopyContent] = useState<{ label: string; text: string } | null>(null);
  const [showScreenshotInline, setShowScreenshotInline] = useState(false);
  const [showWhatsAppPreview, setShowWhatsAppPreview] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const manualCopyRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setDraftText(item.comment);
  }, [item.comment]);

  const hasUnsavedComment = draftText !== item.comment;

  const handleSaveInlineComment = () => {
    const trimmed = draftText.trim();
    if (!trimmed) {
      setDraftText(item.comment);
      return;
    }
    onUpdateComment(item.id, draftText);
    setSavedFeedback(true);
    onAnnounce('Draft comment saved locally.');
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  const copyWithFallback = async (
    text: string,
    mode: 'comment' | 'link' | 'whatsapp',
    label: string,
    successAnnouncement: string,
  ) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        setCopiedMode(mode);
        onAnnounce(successAnnouncement);
        window.setTimeout(() => setCopiedMode('idle'), 2200);
        return;
      }
      throw new Error('Clipboard API unavailable');
    } catch {
      setCopiedMode('fallback');
      setManualCopyContent({ label, text });
      onAnnounce('Automatic copy blocked. Select and copy the text from the visible box below.');
      window.setTimeout(() => {
        manualCopyRef.current?.focus();
        manualCopyRef.current?.select();
      }, 40);
    }
  };

  const statusTone = (status: DraftStatus) => {
    switch (status) {
      case 'posted':
        return 'text-[var(--color-teal)]';
      case 'assigned':
        return 'text-[var(--color-ink)]';
      case 'skipped':
        return 'text-[var(--color-ink-muted)]';
      case 'new':
      default:
        return 'text-[var(--color-amber-ink)]';
    }
  };

  const isToday = item.scheduledDate === todayDate;

  return (
    <article
      aria-labelledby={`draft-title-${item.id}`}
      className={`bg-[var(--color-surface)] border rounded-lg overflow-hidden transition-colors ${
        urgentReply
          ? 'border-[var(--color-crimson)]/45 border-l-4 border-l-[var(--color-crimson)]'
          : 'border-[var(--color-rule)]'
      }`}
    >
      {/* Distinct High Priority - Reply Strip (only on uncompleted reply tasks) */}
      {urgentReply && (
        <div className="px-5 sm:px-6 py-2 bg-[var(--color-crimson-soft)] border-b border-[var(--color-crimson)]/20 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center gap-2 font-semibold text-[var(--color-crimson)]">
            <CornerDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>High priority - Reply</span>
          </div>
        </div>
      )}

      <div className="p-5 sm:p-6">
        {/* Top Editorial Metadata Line */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[var(--color-rule)]">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-ink-muted)]">
              <span className="font-semibold text-[var(--color-ink)]">{postingBrandLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium text-[var(--color-ink-secondary)]">
                <Globe className="w-3 h-3 text-[var(--color-teal)]" aria-hidden="true" />
                <span>{isManualFuturePlatform ? `Manual · ${platformMeta.label}` : platformMeta.label}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>{profile.niche}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium text-[var(--color-ink-secondary)]">
                {item.targetType === 'reply' ? (
                  <>
                    <CornerDownRight
                      className={`w-3.5 h-3.5 ${urgentReply ? 'text-[var(--color-crimson)]' : 'text-[var(--color-teal)]'}`}
                      aria-hidden="true"
                    />
                    <span>Reply target</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5 text-[var(--color-ink-secondary)]" aria-hidden="true" />
                    <span>Post target</span>
                  </>
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--color-ink-secondary)]">
                <Calendar className="w-3 h-3 text-[var(--color-ink-muted)]" aria-hidden="true" />
                <span>{isToday ? `Today (${item.scheduledDate})` : formatReadableDate(item.scheduledDate)}</span>
              </span>
              {item.sourceKind === 'sheet-feed' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--color-teal)]">
                    10 a.m. Daily Feed
                  </span>
                  {item.locallyEdited && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[var(--color-ink-secondary)]">Local edits preserved</span>
                    </>
                  )}
                </>
              )}
              {item.isSample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--color-amber-ink)]">
                    Illustrative starter sample (no verified link)
                  </span>
                </>
              )}
            </div>

            <h2
              id={`draft-title-${item.id}`}
              className="font-serif text-lg sm:text-xl font-semibold text-[var(--color-ink)] leading-snug [text-wrap:balance]"
            >
              {item.title}
            </h2>

            {resolvedPlatform === 'linkedin' && limitUsage.atOrOverLimit && item.status !== 'posted' && (
              <div className="flex items-center gap-1.5 text-xs text-[var(--color-crimson)] font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Daily limit reached for {profile.name} ({limitUsage.postedToday}/{limitUsage.limit})</span>
              </div>
            )}
          </div>

          {/* Right Utility: Edit & Delete */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(item, false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] hover:bg-[var(--color-paper-muted)] border border-[var(--color-rule)] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>

            {!confirmingDelete ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                aria-label={`Delete draft ${item.title}`}
                className="inline-flex items-center justify-center p-2.5 min-h-[40px] min-w-[40px] text-[var(--color-ink-muted)] hover:text-[var(--color-crimson)] hover:bg-[var(--color-crimson-soft)] border border-transparent hover:border-[var(--color-rule)] rounded-md transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-[var(--color-crimson-soft)] border border-[var(--color-crimson)]/25 rounded-md px-2 py-1">
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  className="px-2 py-1 text-xs font-semibold text-[var(--color-crimson)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="px-2 py-1 text-xs text-[var(--color-ink-secondary)] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Exact Target Post / Reply Destination Block */}
        <div className="py-3.5 border-b border-[var(--color-rule)]">
          {safeTargetUrl ? (
            <div className="bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      urgentReply ? 'text-[var(--color-crimson)]' : 'text-[var(--color-teal)]'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Exact {platformMeta.label} target (
                      {item.targetType === 'reply' ? 'Incoming comment reply link' : 'Main post'})
                    </span>
                  </span>
                  {item.targetReference && (
                    <>
                      <span className="text-[var(--color-ink-muted)]" aria-hidden="true">·</span>
                      <span className="font-mono text-[var(--color-ink-secondary)]">{item.targetReference}</span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    copyWithFallback(
                      safeTargetUrl,
                      'link',
                      `Exact ${platformMeta.label} target URL (select and copy):`,
                      `Exact ${platformMeta.label} target link copied.`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[var(--color-ink)] bg-[var(--color-surface)] border border-[var(--color-rule)] hover:border-[var(--color-teal)] rounded cursor-pointer whitespace-nowrap"
                >
                  {copiedMode === 'link' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--color-teal)]" aria-hidden="true" />
                      <span>Link copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[var(--color-ink-muted)]" aria-hidden="true" />
                      <span>Copy post link</span>
                    </>
                  )}
                </button>
              </div>

              <a
                href={safeTargetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block font-mono text-xs text-[var(--color-ink)] hover:text-[var(--color-teal)] underline underline-offset-2 break-all"
              >
                {safeTargetUrl}
              </a>

              {item.targetType === 'reply' && item.parentUrn && (
                <p className="font-mono text-[11px] text-[var(--color-ink-muted)] break-all">
                  Parent comment reference: {item.parentUrn}
                </p>
              )}
            </div>
          ) : (
            <div className="bg-[var(--color-amber-soft)]/60 border border-[var(--color-rule)] rounded-md p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[var(--color-amber-ink)]">
                  No verified {platformMeta.label} target URL attached yet
                </p>
                <p className="text-xs text-[var(--color-ink-secondary)]">
                  Paste the exact {platformMeta.label} post or reply URL to enable Open original, Copy post link, and WhatsApp handoff.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEdit(item, true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-md bg-[var(--color-ink)] text-white text-xs font-medium hover:bg-[var(--color-ink-secondary)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Attach verified link</span>
              </button>
            </div>
          )}
        </div>

        {/* Main Editable Comment Draft */}
        <div className="py-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`comment-editor-${item.id}`}
              className="text-xs font-medium text-[var(--color-ink-secondary)]"
            >
              Editable comment draft
            </label>
            <div className="flex items-center gap-3 text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
              {savedFeedback && (
                <span className="font-sans text-[var(--color-teal)] font-medium">Saved locally</span>
              )}
              {hasUnsavedComment && (
                <span className="font-sans text-[var(--color-amber-ink)] font-medium">Unsaved edits</span>
              )}
              <span>{draftText.length} chars</span>
            </div>
          </div>

          <textarea
            id={`comment-editor-${item.id}`}
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onBlur={() => {
              if (hasUnsavedComment && draftText.trim()) {
                handleSaveInlineComment();
              }
            }}
            rows={4}
            dir="auto"
            maxLength={2000}
            className="w-full p-3.5 text-sm sm:text-[15px] leading-relaxed text-[var(--color-ink)] bg-[var(--color-paper)]/60 border border-[var(--color-rule)] rounded-md focus:bg-[var(--color-surface)] focus:border-[var(--color-teal)] resize-y"
          />

          {hasUnsavedComment && (
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDraftText(item.comment)}
                className="px-3 py-1.5 text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] cursor-pointer"
              >
                Revert
              </button>
              <button
                type="button"
                onClick={handleSaveInlineComment}
                className="px-3.5 py-1.5 text-xs font-medium bg-[var(--color-ink)] text-white rounded-md hover:bg-[var(--color-ink-secondary)] transition-colors cursor-pointer"
              >
                Save draft
              </button>
            </div>
          )}
        </div>

        {/* Expandable Optional Screenshot */}
        {item.screenshotDataUrl && (
          <div className="py-3 border-t border-[var(--color-rule)]">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowScreenshotInline((prev) => !prev)}
                aria-expanded={showScreenshotInline}
                className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] py-1 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-[var(--color-teal)]" aria-hidden="true" />
                <span>
                  {showScreenshotInline ? 'Hide attached screenshot' : 'Show attached screenshot'}
                </span>
                {item.screenshotName && (
                  <span className="text-[var(--color-ink-muted)] font-normal truncate max-w-[180px] sm:max-w-xs">
                    ({item.screenshotName})
                  </span>
                )}
                {showScreenshotInline ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              {showScreenshotInline && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenScreenshot(
                      item.screenshotDataUrl!,
                      `${item.title}${item.screenshotName ? ` — ${item.screenshotName}` : ''}`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-teal)] hover:underline py-1 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Expand full view</span>
                </button>
              )}
            </div>

            {showScreenshotInline && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() =>
                    onOpenScreenshot(
                      item.screenshotDataUrl!,
                      `${item.title}${item.screenshotName ? ` — ${item.screenshotName}` : ''}`,
                    )
                  }
                  aria-label="Open full-size screenshot preview"
                  className="block w-full max-w-md rounded-md overflow-hidden border border-[var(--color-rule)] bg-[var(--color-paper)] cursor-pointer text-left"
                >
                  <img
                    src={item.screenshotDataUrl}
                    alt={`Screenshot reference for ${item.title}`}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-64 object-contain bg-[var(--color-paper)]"
                  />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Action Bar: Open Original, Copy Comment (+ Fallback), WhatsApp Prefill / Copy Handoff */}
        <div className="pt-4 border-t border-[var(--color-rule)] flex flex-wrap items-center gap-2">
          {/* Open Original */}
          {safeTargetUrl ? (
            <a
              href={safeTargetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] sm:min-h-[40px] rounded-md bg-[var(--color-ink)] text-white text-xs sm:text-sm font-medium hover:bg-[var(--color-ink-secondary)] transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Open original</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              title={`Attach a verified ${platformMeta.label} URL to enable Open original`}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] sm:min-h-[40px] rounded-md bg-[var(--color-paper-muted)] text-[var(--color-ink-muted)] border border-[var(--color-rule)] text-xs sm:text-sm font-medium cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Open original</span>
            </button>
          )}

          {/* Copy Comment */}
          <button
            type="button"
            onClick={() =>
              copyWithFallback(
                draftText,
                'comment',
                'Manual copy draft comment (select and copy):',
                'Comment draft copied to clipboard.',
              )
            }
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] sm:min-h-[40px] rounded-md bg-[var(--color-teal)] text-white text-xs sm:text-sm font-medium hover:bg-[var(--color-teal-hover)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedMode === 'comment' ? (
              <>
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Copy comment</span>
              </>
            )}
          </button>

          {/* Visible Manual Copy Fallback Toggle */}
          <button
            type="button"
            onClick={() => {
              if (manualCopyContent) {
                setManualCopyContent(null);
              } else {
                setManualCopyContent({
                  label: 'Manual copy draft comment (read-only):',
                  text: draftText,
                });
                window.setTimeout(() => {
                  manualCopyRef.current?.focus();
                  manualCopyRef.current?.select();
                }, 30);
              }
            }}
            aria-expanded={Boolean(manualCopyContent)}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[40px] rounded-md bg-[var(--color-surface)] text-[var(--color-ink-secondary)] border border-[var(--color-rule)] hover:border-[var(--color-ink-muted)] hover:text-[var(--color-ink)] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{manualCopyContent ? 'Hide copy box' : 'Manual copy'}</span>
          </button>

          {/* WhatsApp Handoff (Prefill Open + Direct Copy of Urdu Handoff) */}
          {whatsAppUrl && whatsAppPreviewText ? (
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  copyWithFallback(
                    whatsAppPreviewText,
                    'whatsapp',
                    'Urdu WhatsApp handoff message (paste into WhatsApp):',
                    'Urdu WhatsApp handoff text with exact link copied.',
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[40px] rounded-md bg-[var(--color-teal-soft)] text-[var(--color-teal)] border border-[var(--color-teal)]/30 hover:bg-[var(--color-teal)] hover:text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedMode === 'whatsapp' ? (
                  <>
                    <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>WhatsApp text copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Copy WhatsApp (Urdu)</span>
                  </>
                )}
              </button>

              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Opens WhatsApp with prefilled Urdu instructions, exact link, and draft (manual Send required)"
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[40px] rounded-md bg-[var(--color-surface)] text-[var(--color-teal)] border border-[var(--color-rule)] hover:border-[var(--color-teal)] text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Open WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={() => setShowWhatsAppPreview((prev) => !prev)}
                aria-expanded={showWhatsAppPreview}
                className="px-2 py-2 min-h-[40px] text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] underline-offset-2 hover:underline cursor-pointer whitespace-nowrap"
              >
                {showWhatsAppPreview ? 'Hide preview' : 'Preview'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled
              aria-disabled="true"
              title={`Attach a verified ${platformMeta.label} URL to enable WhatsApp handoff`}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] sm:min-h-[40px] rounded-md bg-[var(--color-paper-muted)] text-[var(--color-ink-muted)] border border-[var(--color-rule)] text-xs sm:text-sm font-medium cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>WhatsApp (Urdu)</span>
            </button>
          )}
        </div>

        {/* Team Assignment & Local Bookkeeping Status Row */}
        <div className="mt-4 pt-4 border-t border-[var(--color-rule)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2 text-xs">
                <User className="w-3.5 h-3.5 text-[var(--color-ink-muted)] shrink-0" aria-hidden="true" />
                <label htmlFor={`assignee-${item.id}`} className="text-[var(--color-ink-muted)] whitespace-nowrap">
                  Assigned to:
                </label>
                <select
                  id={`assignee-${item.id}`}
                  value={effectiveAssignee}
                  onChange={(e) => {
                    const nextMember = e.target.value;
                    onUpdateAssignee(item.id, nextMember);
                    onAnnounce(`Assigned to ${nextMember} in this browser.`);
                  }}
                  aria-label={`Team member assigned to ${item.title}`}
                  className="min-h-[38px] px-2.5 py-1.5 text-xs font-medium bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] cursor-pointer focus:border-[var(--color-teal)]"
                >
                  {hasNonRosterLegacyAssignee && (
                    <option value={effectiveAssignee}>{effectiveAssignee} (legacy)</option>
                  )}
                  {TEAM_ROSTER.map((member) => (
                    <option key={member} value={member}>
                      {member}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <label htmlFor={`status-${item.id}`} className="text-[var(--color-ink-muted)] whitespace-nowrap">
                  Status:
                </label>
                <select
                  id={`status-${item.id}`}
                  value={item.status}
                  onChange={(e) => onUpdateStatus(item.id, e.target.value as DraftStatus)}
                  aria-label={`Manual bookkeeping status for ${item.title}`}
                  className={`min-h-[38px] px-2.5 py-1.5 text-xs font-semibold bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md cursor-pointer focus:border-[var(--color-teal)] ${statusTone(item.status)}`}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Immutable Completion Attribution (shown only once Posted) */}
            {item.status === 'posted' && (
              <div className="flex flex-wrap items-center gap-2.5 px-3 py-1.5 rounded-md bg-[var(--color-teal-soft)] border border-[var(--color-teal)]/25 text-xs">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-teal)] shrink-0" aria-hidden="true" />
                <span className="text-[var(--color-ink)]">
                  {item.completedBy && item.completedDatePkt ? (
                    <>
                      Posted by <strong className="font-semibold">{item.completedBy}</strong> on{' '}
                      <span className="font-mono tabular-nums">{item.completedDatePkt}</span> (PKT)
                    </>
                  ) : item.completedDatePkt ? (
                    <>
                      Posted on <span className="font-mono tabular-nums">{item.completedDatePkt}</span> (PKT) ·
                      actor unknown
                    </>
                  ) : (
                    <>Posted · completion date &amp; actor unknown (legacy record)</>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => onUndoDone(item.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-surface)] border border-[var(--color-rule)] rounded cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Undo</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Visible Copy Fallback Panel */}
        {manualCopyContent && (
          <div className="mt-4 pt-4 border-t border-[var(--color-rule)] space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--color-ink)]">
                {copiedMode === 'fallback'
                  ? 'Clipboard access was blocked in this preview — press Ctrl/Cmd + C below:'
                  : manualCopyContent.label}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    manualCopyRef.current?.focus();
                    manualCopyRef.current?.select();
                  }}
                  className="text-[var(--color-teal)] hover:underline cursor-pointer"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setManualCopyContent(null)}
                  className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
            <textarea
              ref={manualCopyRef}
              readOnly
              value={manualCopyContent.text}
              rows={4}
              dir="auto"
              aria-label="Manual copy text fallback"
              onFocus={(e) => e.currentTarget.select()}
              className="w-full p-3 text-xs sm:text-sm font-mono bg-[var(--color-paper-muted)] border border-[var(--color-rule-strong)] rounded-md text-[var(--color-ink)]"
            />
          </div>
        )}

        {/* Optional Preview of WhatsApp Prefilled Text (Urdu instructions + exact link + draft) */}
        {showWhatsAppPreview && whatsAppPreviewText && (
          <div className="mt-4 pt-4 border-t border-[var(--color-rule)] space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--color-ink)]">
                WhatsApp prefilled message preview (browsers cannot auto-send; paste or tap Send in WhatsApp):
              </span>
              <button
                type="button"
                onClick={() => setShowWhatsAppPreview(false)}
                className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
              >
                Close
              </button>
            </div>
            <pre
              dir="auto"
              className="p-3.5 text-xs sm:text-sm whitespace-pre-wrap break-words bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink-secondary)] font-sans leading-relaxed"
            >
              {whatsAppPreviewText}
            </pre>
          </div>
        )}
      </div>
    </article>
  );
}
