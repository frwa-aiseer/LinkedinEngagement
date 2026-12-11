import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Globe, Pencil, Plus, Power, X } from 'lucide-react';
import {
  DEFAULT_LINKEDIN_ACCOUNT_IDS,
  getPlatformMeta,
  SOCIAL_PLATFORMS,
  validateSocialAccountHandleOrUrl,
} from '../lib/accounts';
import { SocialAccount, SocialAccountStatus, SocialPlatform } from '../types/desk';

interface SocialAccountsModalProps {
  isOpen: boolean;
  accounts: SocialAccount[];
  onClose: () => void;
  onSaveAccount: (account: SocialAccount) => void;
  onToggleStatus: (accountId: string) => void;
}

function generateAccountId(platform: SocialPlatform): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `acct-${platform}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `acct-${platform}-${Date.now().toString(36)}`;
}

export function SocialAccountsModal({
  isOpen,
  accounts,
  onClose,
  onSaveAccount,
  onToggleStatus,
}: SocialAccountsModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [ownerBrand, setOwnerBrand] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform>('linkedin');
  const [handleOrProfileUrl, setHandleOrProfileUrl] = useState('');
  const [keywords, setKeywords] = useState('');
  const [preferredTopics, setPreferredTopics] = useState('');
  const [status, setStatus] = useState<SocialAccountStatus>('active');
  const [formError, setFormError] = useState<string | null>(null);

  const brandInputRef = useRef<HTMLInputElement | null>(null);

  const builtInIds = new Set(Object.values(DEFAULT_LINKEDIN_ACCOUNT_IDS));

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

  if (!isOpen) return null;

  const startCreate = () => {
    setEditingId(null);
    setOwnerBrand('');
    setPlatform('linkedin');
    setHandleOrProfileUrl('');
    setKeywords('');
    setPreferredTopics('');
    setStatus('active');
    setFormError(null);
    setShowForm(true);
    window.setTimeout(() => brandInputRef.current?.focus(), 20);
  };

  const startEdit = (acct: SocialAccount) => {
    setEditingId(acct.id);
    setOwnerBrand(acct.ownerBrand);
    setPlatform(acct.platform);
    setHandleOrProfileUrl(acct.handleOrProfileUrl);
    setKeywords(acct.keywords);
    setPreferredTopics(acct.preferredTopics);
    setStatus(acct.status);
    setFormError(null);
    setShowForm(true);
    window.setTimeout(() => brandInputRef.current?.focus(), 20);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanBrand = ownerBrand.trim();
    if (!cleanBrand) {
      setFormError('Owner brand or posting profile name is required.');
      return;
    }

    const handleCheck = validateSocialAccountHandleOrUrl(platform, handleOrProfileUrl);
    if (!handleCheck.ok) {
      setFormError(handleCheck.error);
      return;
    }

    const now = new Date().toISOString();
    const existing = editingId ? accounts.find((a) => a.id === editingId) : null;

    const saved: SocialAccount = {
      id: existing ? existing.id : generateAccountId(platform),
      ownerBrand: cleanBrand.slice(0, 100),
      platform: existing && builtInIds.has(existing.id) ? 'linkedin' : platform,
      handleOrProfileUrl: handleCheck.normalized,
      keywords: keywords.trim().slice(0, 400),
      preferredTopics: preferredTopics.trim().slice(0, 400),
      status,
      linkedProfileId: existing?.linkedProfileId ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    onSaveAccount(saved);
    setShowForm(false);
    setEditingId(null);
    setFormError(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="social-accounts-heading"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[var(--color-ink)]/50"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-lg shadow-xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 sm:px-6 py-4 bg-[var(--color-surface)] border-b border-[var(--color-rule)]">
          <div>
            <h2
              id="social-accounts-heading"
              className="font-serif text-lg sm:text-xl font-semibold text-[var(--color-ink)]"
            >
              Social Accounts Registry
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] mt-0.5">
              Local registry of social posting profiles (distinct from internal team operators). Stored in this browser only.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Social Accounts settings"
            className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Honest Future-Platform & Scope Note */}
          <div className="p-3.5 rounded-md bg-[var(--color-paper)] border border-[var(--color-rule)] text-xs text-[var(--color-ink-secondary)] space-y-1">
            <p className="font-semibold text-[var(--color-ink)]">
              This browser only — not shared across devices
            </p>
            <p>
              Existing 10 a.m. Sheet feed rows map by profile to the three built-in LinkedIn accounts. Future platforms (Facebook, YouTube, Instagram, X / Twitter) are <strong>configured only</strong> for manual drafts with validated content permalinks — no automatic discovery, scraping, or posting.
            </p>
          </div>

          {/* Add / Edit Account Form */}
          {showForm ? (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="p-4 sm:p-5 rounded-md bg-[var(--color-paper)] border border-[var(--color-rule)] space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                  {editingId ? 'Edit Social Account' : 'Add Social Account'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                    setFormError(null);
                  }}
                  className="text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-3 text-xs bg-[var(--color-crimson-soft)] border border-[var(--color-crimson)]/25 text-[var(--color-crimson)] rounded-md"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="acct-brand" className="block text-xs font-semibold text-[var(--color-ink)]">
                    Owner brand / posting profile <span className="text-[var(--color-crimson)]">*</span>
                  </label>
                  <input
                    ref={brandInputRef}
                    id="acct-brand"
                    type="text"
                    value={ownerBrand}
                    onChange={(e) => setOwnerBrand(e.target.value)}
                    maxLength={100}
                    placeholder="e.g., PycodeAI, Moneeb Akhtar"
                    className="w-full px-3 py-2 min-h-[42px] text-sm bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="acct-platform" className="block text-xs font-semibold text-[var(--color-ink)]">
                    Platform <span className="text-[var(--color-crimson)]">*</span>
                  </label>
                  <select
                    id="acct-platform"
                    value={platform}
                    disabled={Boolean(editingId && builtInIds.has(editingId))}
                    onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                    className="w-full px-3 py-2 min-h-[42px] text-sm bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] disabled:opacity-60 focus:border-[var(--color-teal)]"
                  >
                    {SOCIAL_PLATFORMS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                        {!p.supportsAutoFeed ? ' (Configured only · Manual)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="acct-handle" className="block text-xs font-semibold text-[var(--color-ink)]">
                    Handle or validated profile URL <span className="text-[var(--color-crimson)]">*</span>
                  </label>
                  <input
                    id="acct-handle"
                    type="text"
                    value={handleOrProfileUrl}
                    onChange={(e) => setHandleOrProfileUrl(e.target.value)}
                    maxLength={240}
                    placeholder="@handle or https://..."
                    className="w-full px-3 py-2 min-h-[42px] text-sm font-mono bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] placeholder:font-sans focus:border-[var(--color-teal)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="acct-status" className="block text-xs font-semibold text-[var(--color-ink)]">
                    Status
                  </label>
                  <select
                    id="acct-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as SocialAccountStatus)}
                    className="w-full px-3 py-2 min-h-[42px] text-sm bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="acct-keywords" className="block text-xs font-semibold text-[var(--color-ink)]">
                  Goal &amp; relevance keywords
                </label>
                <input
                  id="acct-keywords"
                  type="text"
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  maxLength={400}
                  placeholder="e.g., AI engineering, LLM evals, switchgear, automation"
                  className="w-full px-3 py-2 min-h-[42px] text-sm bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="acct-topics" className="block text-xs font-semibold text-[var(--color-ink)]">
                  Preferred discussion topics
                </label>
                <input
                  id="acct-topics"
                  type="text"
                  value={preferredTopics}
                  onChange={(e) => setPreferredTopics(e.target.value)}
                  maxLength={400}
                  placeholder="e.g., production reliability, scoped pilots, industrial retrofits"
                  className="w-full px-3 py-2 min-h-[42px] text-sm bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md text-[var(--color-ink)] focus:border-[var(--color-teal)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                    setFormError(null);
                  }}
                  className="px-4 py-2 min-h-[40px] text-xs font-medium text-[var(--color-ink-secondary)] bg-[var(--color-surface)] border border-[var(--color-rule)] rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 min-h-[40px] text-xs font-medium text-white bg-[var(--color-teal)] hover:bg-[var(--color-teal-hover)] rounded-md cursor-pointer"
                >
                  {editingId ? 'Save account' : 'Add account'}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex justify-between items-center gap-3">
              <p className="text-xs text-[var(--color-ink-muted)] font-mono tabular-nums">
                {accounts.length} configured {accounts.length === 1 ? 'account' : 'accounts'}
              </p>
              <button
                type="button"
                onClick={startCreate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium bg-[var(--color-teal)] text-white hover:bg-[var(--color-teal-hover)] rounded-md cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add social account</span>
              </button>
            </div>
          )}

          {/* Configured Accounts List */}
          <ul className="space-y-3">
            {accounts.map((acct) => {
              const pMeta = getPlatformMeta(acct.platform);
              const isInactive = acct.status === 'inactive';
              return (
                <li
                  key={acct.id}
                  className={`p-4 rounded-md border space-y-2 ${
                    isInactive
                      ? 'bg-[var(--color-paper-muted)]/60 border-[var(--color-rule)] opacity-80'
                      : 'bg-[var(--color-surface)] border-[var(--color-rule)]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span className="text-sm font-semibold text-[var(--color-ink)]">
                          {acct.ownerBrand}
                        </span>
                        <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-[var(--color-teal)]">
                          <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{pMeta.label}</span>
                        </span>
                        <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
                        <span
                          className={
                            isInactive
                              ? 'text-[var(--color-ink-muted)] font-medium'
                              : 'text-[var(--color-ink-secondary)] font-medium'
                          }
                        >
                          {isInactive ? 'Inactive' : 'Active'}
                        </span>
                        {!pMeta.supportsAutoFeed && (
                          <>
                            <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
                            <span className="text-[var(--color-amber-ink)] font-medium">
                              Configured only · Manual (no automatic activity)
                            </span>
                          </>
                        )}
                        {acct.linkedProfileId && (
                          <>
                            <span aria-hidden="true" className="text-[var(--color-ink-muted)]">·</span>
                            <span className="inline-flex items-center gap-1 text-[var(--color-ink-muted)]">
                              <CheckCircle2 className="w-3 h-3 text-[var(--color-teal)]" aria-hidden="true" />
                              <span>10 a.m. Sheet mapped</span>
                            </span>
                          </>
                        )}
                      </div>

                      <p className="font-mono text-xs text-[var(--color-ink-secondary)] break-all">
                        {acct.handleOrProfileUrl}{' '}
                        <span className="text-[var(--color-ink-muted)]">({acct.id})</span>
                      </p>

                      {acct.keywords && (
                        <p className="text-xs text-[var(--color-ink-secondary)]">
                          <strong className="font-medium text-[var(--color-ink)]">Keywords:</strong>{' '}
                          {acct.keywords}
                        </p>
                      )}
                      {acct.preferredTopics && (
                        <p className="text-xs text-[var(--color-ink-secondary)]">
                          <strong className="font-medium text-[var(--color-ink)]">Topics:</strong>{' '}
                          {acct.preferredTopics}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(acct)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleStatus(acct.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-medium text-[var(--color-ink-secondary)] hover:text-[var(--color-ink)] bg-[var(--color-paper)] border border-[var(--color-rule)] rounded cursor-pointer whitespace-nowrap"
                      >
                        <Power className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isInactive ? 'Reactivate' : 'Deactivate'}</span>
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
