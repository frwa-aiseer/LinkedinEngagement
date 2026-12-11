import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CornerDownRight,
  FileText,
  Image as ImageIcon,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_LINKEDIN_ACCOUNT_IDS,
  getPlatformMeta,
  resolveDraftAccountId,
  validateTargetUrlForPlatform,
} from '../lib/accounts';
import { getTodayPktDate, PROFILES, STATUS_OPTIONS } from '../lib/starterData';
import {
  DEFAULT_ASSIGNEE,
  isKnownTeamMember,
  resolveAssigneeOrDefault,
  TEAM_ROSTER,
} from '../lib/team';
import {
  findDuplicateDraft,
  MAX_SCREENSHOT_BYTES,
  validateAndReadScreenshotFile,
  validateDraftForm,
} from '../lib/validators';
import {
  DraftFormValues,
  DraftItem,
  DraftStatus,
  FormValidationErrors,
  ProfileId,
  ProfileLimitUsage,
  SocialAccount,
  SocialPlatform,
  TargetType,
} from '../types/desk';

interface DraftFormModalProps {
  isOpen: boolean;
  editingItem: DraftItem | null;
  focusUrlOnOpen?: boolean;
  defaultProfileId: ProfileId;
  defaultScheduledDate: string;
  existingDrafts: DraftItem[];
  accounts: SocialAccount[];
  limitUsageByProfile: Record<ProfileId, ProfileLimitUsage>;
  storageError: string | null;
  onClose: () => void;
  onSubmit: (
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
  ) => void;
}

export function DraftFormModal({
  isOpen,
  editingItem,
  focusUrlOnOpen = false,
  defaultProfileId,
  defaultScheduledDate,
  existingDrafts,
  accounts,
  limitUsageByProfile,
  storageError,
  onClose,
  onSubmit,
}: DraftFormModalProps) {
  const [title, setTitle] = useState('');
  const [targetType, setTargetType] = useState<TargetType>('post');
  const [sourceUrl, setSourceUrl] = useState('');
  const [profileId, setProfileId] = useState<ProfileId>(defaultProfileId);
  const [accountId, setAccountId] = useState<string>(DEFAULT_LINKEDIN_ACCOUNT_IDS[defaultProfileId]);
  const [comment, setComment] = useState('');
  const [assignee, setAssignee] = useState<string>(DEFAULT_ASSIGNEE);
  const [status, setStatus] = useState<DraftStatus>('new');
  const [scheduledDate, setScheduledDate] = useState(defaultScheduledDate || getTodayPktDate());
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [screenshotName, setScreenshotName] = useState<string | null>(null);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormValidationErrors>({});
  const [submittedOnce, setSubmittedOnce] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingItem) {
      setTitle(editingItem.title);
      setTargetType(editingItem.targetType);
      setSourceUrl(editingItem.sourceUrl ?? '');
      setProfileId(editingItem.profileId);
      setAccountId(resolveDraftAccountId(editingItem, accounts));
      setComment(editingItem.comment);
      setAssignee(resolveAssigneeOrDefault(editingItem.assignee));
      setStatus(editingItem.status);
      setScheduledDate(editingItem.scheduledDate || getTodayPktDate());
      setScreenshotDataUrl(editingItem.screenshotDataUrl);
      setScreenshotName(editingItem.screenshotName);
    } else {
      setTitle('');
      setTargetType('post');
      setSourceUrl('');
      setProfileId(defaultProfileId);
      setAccountId(DEFAULT_LINKEDIN_ACCOUNT_IDS[defaultProfileId]);
      setComment('');
      setAssignee(DEFAULT_ASSIGNEE);
      setStatus('new');
      setScheduledDate(defaultScheduledDate || getTodayPktDate());
      setScreenshotDataUrl(null);
      setScreenshotName(null);
    }
    setScreenshotError(null);
    setErrors({});
    setSubmittedOnce(false);
    window.setTimeout(() => {
      if (focusUrlOnOpen) {
        urlInputRef.current?.focus();
      } else {
        titleInputRef.current?.focus();
      }
    }, 20);
  }, [isOpen, editingItem, defaultProfileId, defaultScheduledDate, focusUrlOnOpen, accounts]);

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

  const selectableAccounts = useMemo(() => {
    return accounts.filter((a) => a.status === 'active' || a.id === accountId);
  }, [accounts, accountId]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === accountId) ?? null,
    [accounts, accountId],
  );
  const selectedPlatform: SocialPlatform = selectedAccount?.platform ?? 'linkedin';
  const platformMeta = getPlatformMeta(selectedPlatform);

  const liveUrlPreview = useMemo(() => {
    if (!sourceUrl.trim()) return null;
    const parsed = validateTargetUrlForPlatform(selectedPlatform, sourceUrl, targetType);
    if (!parsed.valid) {
      return { ok: false as const, message: parsed.error };
    }
    const duplicate = findDuplicateDraft(
      existingDrafts,
      profileId,
      parsed.canonicalTargetKey,
      editingItem?.id,
    );
    if (duplicate) {
      return {
        ok: false as const,
        message: `Duplicate target for this profile: already queued under "${duplicate.title}".`,
      };
    }
    return {
      ok: true as const,
      result: parsed,
    };
  }, [sourceUrl, selectedPlatform, targetType, profileId, existingDrafts, editingItem?.id]);

  if (!isOpen) {
    return null;
  }

  const isEditingSampleWithoutUrl = Boolean(editingItem?.isSample);
  const selectedProfileUsage = limitUsageByProfile[profileId];
  const hasLegacyNonRosterAssignee = !isKnownTeamMember(assignee);

  const handleAccountChange = (nextAccountId: string) => {
    setAccountId(nextAccountId);
    const chosen = accounts.find((a) => a.id === nextAccountId);
    if (chosen?.linkedProfileId) {
      setProfileId(chosen.linkedProfileId);
    }
  };

  const handleProfileChange = (nextProfileId: ProfileId) => {
    setProfileId(nextProfileId);
    if (!selectedAccount || selectedAccount.linkedProfileId) {
      setAccountId(DEFAULT_LINKEDIN_ACCOUNT_IDS[nextProfileId]);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    setScreenshotError(null);
    const file = event.target.files?.[0];
    if (!file) return;

    const result = await validateAndReadScreenshotFile(file);
    if (!result.ok) {
      setScreenshotError(result.error);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    setScreenshotDataUrl(result.dataUrl);
    setScreenshotName(result.fileName);
  };

  const handleClearScreenshot = () => {
    setScreenshotDataUrl(null);
    setScreenshotName(null);
    setScreenshotError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setSubmittedOnce(true);

    const formValues: DraftFormValues = {
      title,
      targetType,
      sourceUrl,
      profileId,
      accountId,
      comment,
      assignee: resolveAssigneeOrDefault(assignee),
      status,
      scheduledDate,
      screenshotDataUrl,
      screenshotName,
    };

    const validation = validateDraftForm(formValues, existingDrafts, {
      editingId: editingItem?.id,
      isEditingSampleWithoutUrl: isEditingSampleWithoutUrl && !sourceUrl.trim(),
      urlValidator: (url, type) => validateTargetUrlForPlatform(selectedPlatform, url, type),
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});

    if (validation.urlResult && validation.urlResult.valid) {
      onSubmit(formValues, {
        editingId: editingItem?.id,
        platform: selectedPlatform,
        cleanUrl: validation.urlResult.cleanUrl,
        canonicalTargetKey: validation.urlResult.canonicalTargetKey,
        targetReference: validation.urlResult.targetReference,
        parentUrn: validation.urlResult.parentUrn,
        isSample: false,
      });
    } else {
      onSubmit(
        {
          ...formValues,
          screenshotDataUrl: null,
          screenshotName: null,
        },
        {
          editingId: editingItem?.id,
          platform: selectedPlatform,
          cleanUrl: null,
          canonicalTargetKey: null,
          targetReference: null,
          parentUrn: null,
          isSample: true,
        },
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-form-heading"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[var(--color-ink)]/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg shadow-xl">
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 sm:px-6 py-4 bg-[var(--color-surface)] border-b border-[var(--color-rule)]">
          <div>
            <h2
              id="draft-form-heading"
              className="font-serif text-lg sm:text-xl font-semibold text-[var(--color-ink)]"
            >
              {editingItem ? 'Edit Discussion Draft' : 'Add Verified Engagement Draft'}
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              Saved only in this browser. Tracking parameters are stripped automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close form"
            className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-5 sm:p-6 space-y-5">
          {storageError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 text-sm bg-[var(--color-crimson-soft)] border border-[var(--color-crimson)]/30 text-[var(--color-crimson)] rounded-md"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{storageError}</span>
            </div>
          )}

          {/* Social Account & Brand / Profile */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="field-account" className="block text-xs font-semibold text-[var(--color-ink)]">
                Social posting account <span className="text-[var(--color-crimson)]">*</span>
              </label>
              <select
                id="field-account"
                value={accountId}
                onChange={(e) => handleAccountChange(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
              >
                {selectableAccounts.map((acct) => {
                  const pMeta = getPlatformMeta(acct.platform);
                  return (
                    <option key={acct.id} value={acct.id}>
                      {acct.ownerBrand} · {pMeta.label}
                      {!pMeta.supportsAutoFeed ? ' (Manual)' : ''}
                      {acct.status === 'inactive' ? ' [Inactive]' : ''}
                    </option>
                  );
                })}
              </select>
              {!platformMeta.supportsAutoFeed && (
                <p className="text-xs text-[var(--color-amber-ink)]">
                  Manual {platformMeta.label} target only (no automatic discovery or posting).
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="field-profile" className="block text-xs font-semibold text-[var(--color-ink)]">
                Brand queue / daily cap <span className="text-[var(--color-crimson)]">*</span>
              </label>
              <select
                id="field-profile"
                value={profileId}
                onChange={(e) => handleProfileChange(e.target.value as ProfileId)}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
              >
                {PROFILES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.niche})
                  </option>
                ))}
              </select>
              {selectedProfileUsage && selectedPlatform === 'linkedin' && (
                <p className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
                  Daily usage: {selectedProfileUsage.postedToday}/{selectedProfileUsage.limit} posted today ({selectedProfileUsage.remaining} left)
                </p>
              )}
            </div>
          </div>

          {/* Target Type */}
          <fieldset className="space-y-1.5">
            <legend className="block text-xs font-semibold text-[var(--color-ink)]">
              Target type <span className="text-[var(--color-crimson)]">*</span>
            </legend>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTargetType('post')}
                aria-pressed={targetType === 'post'}
                className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] text-sm font-medium rounded-md border transition-colors cursor-pointer ${
                  targetType === 'post'
                    ? 'bg-[var(--color-ink)] text-white border-[var(--color-ink)]'
                    : 'bg-[var(--color-paper)] text-[var(--color-ink-secondary)] border-[var(--color-rule)] hover:text-[var(--color-ink)]'
                }`}
              >
                <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Post (top-level comment)</span>
              </button>
              <button
                type="button"
                onClick={() => setTargetType('reply')}
                aria-pressed={targetType === 'reply'}
                className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] text-sm font-medium rounded-md border transition-colors cursor-pointer ${
                  targetType === 'reply'
                    ? 'bg-[var(--color-crimson)] text-white border-[var(--color-crimson)]'
                    : 'bg-[var(--color-paper)] text-[var(--color-ink-secondary)] border-[var(--color-rule)] hover:text-[var(--color-ink)]'
                }`}
              >
                <CornerDownRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Reply (High priority)</span>
              </button>
            </div>
          </fieldset>

          {/* Discussion Title */}
          <div className="space-y-1.5">
            <label htmlFor="field-title" className="block text-xs font-semibold text-[var(--color-ink)]">
              Source discussion title <span className="text-[var(--color-crimson)]">*</span>
            </label>
            <input
              ref={titleInputRef}
              id="field-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={180}
              placeholder="e.g., Grid protection relay coordination on 11 kV feeders"
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? 'error-title' : undefined}
              className="w-full px-3.5 py-2.5 min-h-[44px] text-sm bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-teal)]"
            />
            {errors.title && (
              <p id="error-title" role="alert" className="text-xs text-[var(--color-crimson)] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.title}</span>
              </p>
            )}
          </div>

          {/* Exact Target URL */}
          <div className="space-y-1.5">
            <label htmlFor="field-url" className="block text-xs font-semibold text-[var(--color-ink)]">
              Exact {platformMeta.label} URL{' '}
              {isEditingSampleWithoutUrl ? (
                <span className="font-normal text-[var(--color-ink-muted)]">
                  (paste a verified URL to activate Open &amp; Share)
                </span>
              ) : (
                <span className="text-[var(--color-crimson)]">*</span>
              )}
            </label>
            <input
              ref={urlInputRef}
              id="field-url"
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder={
                selectedPlatform === 'linkedin' && targetType === 'reply'
                  ? 'https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/?commentUrn=urn:li:comment:(activity:7123456789012345678,7123456790000000000)'
                  : platformMeta.exampleTargetUrl
              }
              aria-invalid={Boolean(errors.sourceUrl || (liveUrlPreview && !liveUrlPreview.ok))}
              aria-describedby="url-helper error-url"
              className="w-full px-3.5 py-2.5 min-h-[44px] text-sm font-mono bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] placeholder:font-sans focus:border-[var(--color-teal)]"
            />
            <p id="url-helper" className="text-xs text-[var(--color-ink-muted)] leading-relaxed">
              {selectedPlatform === 'linkedin' ? (
                <>
                  Accepts <code className="font-mono">https://</code> on <code className="font-mono">linkedin.com</code>{' '}
                  (or valid subdomain): <code className="font-mono">/feed/update/urn:li:activity:&lt;digits&gt;/</code>,{' '}
                  <code className="font-mono">/posts/&lt;slug&gt;_activity-&lt;digits&gt;...</code>, or{' '}
                  <code className="font-mono">/pulse/&lt;slug&gt;</code>.
                  {targetType === 'reply'
                    ? ' Reply targets also require a commentUrn or replyUrn query parameter.'
                    : ' Company pages, profile pages, lookalike domains, credentials, and nonstandard ports are rejected.'}
                </>
              ) : (
                <>
                  Manual {platformMeta.label} target: requires <code className="font-mono">https://</code> on an approved{' '}
                  {platformMeta.label} host pointing to an actual content permalink (profile homepages and unsafe URLs are rejected).
                </>
              )}
            </p>

            {/* Live validation status */}
            {liveUrlPreview && liveUrlPreview.ok && (
              <div className="p-3 bg-[var(--color-teal-soft)] border border-[var(--color-teal)]/25 rounded-md space-y-1 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-[var(--color-teal)]">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Valid {platformMeta.label} {targetType === 'reply' ? 'Reply' : 'Post'} target ·{' '}
                    {liveUrlPreview.result.targetReference}
                    {liveUrlPreview.result.strippedTrackingCount > 0 &&
                      ` (${liveUrlPreview.result.strippedTrackingCount} tracking ${
                        liveUrlPreview.result.strippedTrackingCount === 1 ? 'param' : 'params'
                      } stripped)`}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[var(--color-ink-secondary)] break-all">
                  Saved URL: {liveUrlPreview.result.cleanUrl}
                </p>
                {liveUrlPreview.result.hasReplyParamsOnPost && (
                  <p className="text-[var(--color-amber-ink)]">
                    Note: This link contains a commentUrn/replyUrn parameter. Switch Target type to Reply if you want to keep the parent comment target.
                  </p>
                )}
              </div>
            )}

            {((liveUrlPreview && !liveUrlPreview.ok) || (submittedOnce && errors.sourceUrl)) && (
              <p
                id="error-url"
                role="alert"
                className="text-xs text-[var(--color-crimson)] flex items-start gap-1.5"
              >
                <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{errors.sourceUrl ?? (liveUrlPreview && !liveUrlPreview.ok ? liveUrlPreview.message : '')}</span>
              </p>
            )}
          </div>

          {/* Comment Draft (Unicode supported) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="field-comment" className="block text-xs font-semibold text-[var(--color-ink)]">
                Comment draft <span className="text-[var(--color-crimson)]">*</span>
              </label>
              <span className="text-xs font-mono tabular-nums text-[var(--color-ink-muted)]">
                {comment.length} / 2000
              </span>
            </div>
            <textarea
              id="field-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={5}
              dir="auto"
              maxLength={2000}
              placeholder="Paste or refine the comment draft from ChatGPT (full Unicode supported, including Urdu and technical symbols)…"
              aria-invalid={Boolean(errors.comment)}
              aria-describedby={errors.comment ? 'error-comment' : undefined}
              className="w-full p-3.5 text-sm leading-relaxed bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-teal)] resize-y"
            />
            {errors.comment && (
              <p id="error-comment" role="alert" className="text-xs text-[var(--color-crimson)] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.comment}</span>
              </p>
            )}
          </div>

          {/* Daily Date, Team Assignee Dropdown & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="field-date" className="block text-xs font-semibold text-[var(--color-ink)]">
                Queue date (PKT)
              </label>
              <input
                id="field-date"
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm font-mono bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
              />
              {errors.scheduledDate && (
                <p role="alert" className="text-xs text-[var(--color-crimson)]">
                  {errors.scheduledDate}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="field-assignee" className="block text-xs font-semibold text-[var(--color-ink)]">
                Assigned team member
              </label>
              <select
                id="field-assignee"
                value={assignee}
                onChange={(e) => setAssignee(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
              >
                {hasLegacyNonRosterAssignee && (
                  <option value={assignee}>{assignee} (legacy)</option>
                )}
                {TEAM_ROSTER.map((member) => (
                  <option key={member} value={member}>
                    {member}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="field-status" className="block text-xs font-semibold text-[var(--color-ink)]">
                Bookkeeping status
              </label>
              <select
                id="field-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as DraftStatus)}
                className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional Local Screenshot Upload */}
          <div className="space-y-2 pt-2 border-t border-[var(--color-rule)]">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="field-screenshot" className="text-xs font-semibold text-[var(--color-ink)]">
                Optional screenshot{' '}
                <span className="font-normal text-[var(--color-ink-muted)]">
                  (PNG, JPEG, or WebP · max {(MAX_SCREENSHOT_BYTES / (1024 * 1024)).toFixed(0)} MB · stored locally)
                </span>
              </label>
              {screenshotDataUrl && (
                <button
                  type="button"
                  onClick={handleClearScreenshot}
                  className="inline-flex items-center gap-1 text-xs text-[var(--color-crimson)] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Remove</span>
                </button>
              )}
            </div>

            {isEditingSampleWithoutUrl && !sourceUrl.trim() ? (
              <p className="text-xs text-[var(--color-ink-muted)]">
                Add a verified URL above before attaching a screenshot to this draft.
              </p>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <label
                  htmlFor="field-screenshot"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-medium bg-[var(--color-paper)] hover:bg-[var(--color-paper-muted)] text-[var(--color-ink)] border border-[var(--color-rule)] rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="w-4 h-4 text-[var(--color-teal)]" aria-hidden="true" />
                  <span>{screenshotDataUrl ? 'Replace screenshot' : 'Attach screenshot'}</span>
                </label>
                <input
                  ref={fileInputRef}
                  id="field-screenshot"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                {screenshotName ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-ink-secondary)] truncate">
                    <ImageIcon className="w-3.5 h-3.5 text-[var(--color-teal)] shrink-0" aria-hidden="true" />
                    <span className="truncate">{screenshotName}</span>
                  </span>
                ) : (
                  <span className="text-xs text-[var(--color-ink-muted)]">No image attached.</span>
                )}
              </div>
            )}

            {(screenshotError || errors.screenshot) && (
              <p role="alert" className="text-xs text-[var(--color-crimson)] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{screenshotError ?? errors.screenshot}</span>
              </p>
            )}

            {screenshotDataUrl && (
              <div className="mt-2 p-2 bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md max-w-xs">
                <img
                  src={screenshotDataUrl}
                  alt="Attached screenshot preview"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-40 object-contain rounded"
                />
              </div>
            )}
          </div>

          {/* Form Actions */}
          <div className="pt-4 border-t border-[var(--color-rule)] flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded-md cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[var(--color-teal)] hover:bg-[var(--color-teal-hover)] rounded-md cursor-pointer transition-colors"
            >
              {editingItem ? 'Save changes' : 'Add to queue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
