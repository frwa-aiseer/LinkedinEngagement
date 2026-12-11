import {
  DraftFormValues,
  DraftItem,
  FormValidationErrors,
  ProfileId,
  TargetType,
  UrlValidationResult,
} from '../types/desk';
import { getProfileMeta } from './starterData';

export const MAX_SCREENSHOT_BYTES = 1024 * 1024; // 1 MB strict limit
export const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const VALID_DATA_URL_PREFIX = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

const HOSTNAME_PATTERN = /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*linkedin\.com$/;
const FEED_ACTIVITY_PATTERN = /^\/feed\/update\/urn:li:activity:(\d+)\/?$/;
const POSTS_ACTIVITY_PATTERN = /^\/posts\/([A-Za-z0-9][A-Za-z0-9%._-]*?)[_-]activity-(\d+)(?:-[A-Za-z0-9._~%-]+)?\/?$/;
const PULSE_PATTERN = /^\/pulse\/([A-Za-z0-9][A-Za-z0-9._%-]*)\/?$/;
const URN_PARAM_PATTERN = /^[A-Za-z0-9:(),._%-]{4,240}$/;

const DISALLOWED_SECTIONS: Array<{ pattern: RegExp; message: string }> = [
  {
    pattern: /^\/(company|school|showcase)(\/|$)/i,
    message:
      'Company, school, and showcase pages are not allowed. Paste the exact post, reply, or Pulse article URL.',
  },
  {
    pattern: /^\/(in|pub)(\/|$)/i,
    message:
      'Profile pages are not allowed. Paste the exact LinkedIn post, reply, or Pulse article URL.',
  },
  {
    pattern: /^\/(jobs|messaging|notifications|mynetwork|learning|groups|events|search)(\/|$)/i,
    message:
      'General LinkedIn sections cannot be added. Paste a direct discussion post, reply, or Pulse article URL.',
  },
];

/**
 * Strictly validates and canonicalizes a LinkedIn discussion URL using the URL parser.
 * - Requires https: scheme
 * - Forbids embedded credentials and nonstandard ports
 * - Requires linkedin.com or a proper subdomain (rejects lookalike/punycode domains)
 * - Rejects company and profile pages
 * - Requires /feed/update/urn:li:activity:<digits>/, /posts/<slug>_activity-<digits>..., or /pulse/<slug>
 * - Requires commentUrn or replyUrn query parameter when targetType is "reply"
 * - Strips all tracking parameters and fragments to produce a clean canonical URL & deduplication key
 */
export function validateLinkedInUrl(
  rawInput: string,
  targetType: TargetType,
): UrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Exact LinkedIn URL is required.' };
  }

  if (/[\s\u0000-\u001F\u007F]/.test(trimmed)) {
    return { valid: false, error: 'URL cannot contain spaces or control characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Enter a valid full URL starting with https://.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'URL must use https:// strictly.' };
  }

  // Explicitly forbid embedded credentials (username/password or '@' inside authority)
  const afterScheme = trimmed.slice('https://'.length);
  const authorityEnd = afterScheme.search(/[/?#]/);
  const rawAuthority = authorityEnd === -1 ? afterScheme : afterScheme.slice(0, authorityEnd);
  if (parsed.username !== '' || parsed.password !== '' || rawAuthority.includes('@')) {
    return { valid: false, error: 'URLs containing credentials or "@" in the host are forbidden.' };
  }

  // Forbid any nonstandard port
  if (parsed.port !== '') {
    return { valid: false, error: 'Nonstandard ports are forbidden in LinkedIn URLs.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname.endsWith('.')) {
    return { valid: false, error: 'Malformed domain name.' };
  }

  if (hostname.split('.').some((label) => label.startsWith('xn--'))) {
    return { valid: false, error: 'Lookalike or punycode domains are rejected.' };
  }

  if (!HOSTNAME_PATTERN.test(hostname)) {
    return {
      valid: false,
      error: 'Host must be linkedin.com or a valid subdomain of linkedin.com (lookalike domains are rejected).',
    };
  }

  // Reject path traversal or encoded slash tricks
  const rawPath = parsed.pathname;
  if (rawPath.includes('..') || /%2f|%5c/i.test(rawPath)) {
    return { valid: false, error: 'URL path contains disallowed traversal sequences.' };
  }

  for (const rule of DISALLOWED_SECTIONS) {
    if (rule.pattern.test(rawPath)) {
      return { valid: false, error: rule.message };
    }
  }

  let targetBase: string | null = null;
  let targetReference: string | null = null;
  let cleanPathname: string | null = null;

  const feedMatch = FEED_ACTIVITY_PATTERN.exec(rawPath);
  if (feedMatch) {
    const activityId = feedMatch[1];
    targetBase = `activity:${activityId}`;
    targetReference = `Activity ${activityId}`;
    cleanPathname = `/feed/update/urn:li:activity:${activityId}/`;
  }

  if (!targetBase) {
    const postsMatch = POSTS_ACTIVITY_PATTERN.exec(rawPath);
    if (postsMatch) {
      const activityId = postsMatch[2];
      targetBase = `activity:${activityId}`;
      targetReference = `Activity ${activityId}`;
      cleanPathname = rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;
    }
  }

  if (!targetBase) {
    const pulseMatch = PULSE_PATTERN.exec(rawPath);
    if (pulseMatch) {
      const slug = pulseMatch[1];
      targetBase = `pulse:${slug.toLowerCase()}`;
      targetReference = `Pulse · ${slug.slice(0, 42)}${slug.length > 42 ? '…' : ''}`;
      cleanPathname = `/pulse/${slug}`;
    }
  }

  if (!targetBase || !cleanPathname || !targetReference) {
    return {
      valid: false,
      error:
        'URL path must match /feed/update/urn:li:activity:<digits>/, /posts/<slug>_activity-<digits>..., or /pulse/<slug>.',
    };
  }

  const rawCommentUrn = parsed.searchParams.get('commentUrn')?.trim() ?? '';
  const rawReplyUrn = parsed.searchParams.get('replyUrn')?.trim() ?? '';
  const hasCommentParam = rawCommentUrn.length > 0;
  const hasReplyParam = rawReplyUrn.length > 0;

  let parentUrn: string | null = null;
  const keptParams = new URLSearchParams();

  if (targetType === 'reply') {
    if (!hasCommentParam && !hasReplyParam) {
      return {
        valid: false,
        error:
          'Reply targets require a commentUrn or replyUrn query parameter identifying the exact parent comment or reply.',
      };
    }

    if (hasCommentParam) {
      if (!URN_PARAM_PATTERN.test(rawCommentUrn)) {
        return { valid: false, error: 'The commentUrn query parameter format is invalid.' };
      }
      keptParams.set('commentUrn', rawCommentUrn);
    }

    if (hasReplyParam) {
      if (!URN_PARAM_PATTERN.test(rawReplyUrn)) {
        return { valid: false, error: 'The replyUrn query parameter format is invalid.' };
      }
      keptParams.set('replyUrn', rawReplyUrn);
    }

    parentUrn = hasReplyParam ? rawReplyUrn : rawCommentUrn;
  }

  const originalParamCount = Array.from(parsed.searchParams.keys()).length;
  const keptParamCount = Array.from(keptParams.keys()).length;
  const strippedTrackingCount = Math.max(0, originalParamCount - keptParamCount);

  const canonicalUrl = new URL(`https://${hostname}${cleanPathname}`);
  keptParams.forEach((value, key) => {
    canonicalUrl.searchParams.set(key, value);
  });

  const canonicalTargetKey =
    targetType === 'reply'
      ? `${targetBase}|reply|comment=${keptParams.get('commentUrn') ?? ''}|reply=${keptParams.get('replyUrn') ?? ''}`
      : `${targetBase}|post`;

  return {
    valid: true,
    cleanUrl: canonicalUrl.toString(),
    canonicalTargetKey,
    targetReference,
    parentUrn,
    strippedTrackingCount,
    hasReplyParamsOnPost: targetType === 'post' && (hasCommentParam || hasReplyParam),
  };
}

/**
 * Runtime safety guard before placing any stored URL into an <a href> attribute.
 * Guarantees only strictly validated https:// linkedin.com links can be rendered.
 */
export function getSafeVerifiedLinkedInUrl(item: DraftItem): string | null {
  if (item.isSample || !item.sourceUrl) {
    return null;
  }
  const check = validateLinkedInUrl(item.sourceUrl, item.targetType);
  return check.valid ? check.cleanUrl : null;
}

/**
 * Checks for duplicate entries per profile + exact canonical target.
 */
export function findDuplicateDraft(
  drafts: DraftItem[],
  profileId: ProfileId,
  canonicalTargetKey: string,
  excludeId?: string,
): DraftItem | undefined {
  return drafts.find(
    (item) =>
      item.id !== excludeId &&
      !item.isSample &&
      item.profileId === profileId &&
      item.canonicalTargetKey === canonicalTargetKey,
  );
}

/**
 * Validates the add/edit form fields, including LinkedIn URL rules and duplicate check.
 */
export function validateDraftForm(
  values: DraftFormValues,
  existingDrafts: DraftItem[],
  options: {
    editingId?: string;
    isEditingSampleWithoutUrl?: boolean;
    urlValidator?: (rawUrl: string, targetType: TargetType) => UrlValidationResult;
  } = {},
): {
  valid: boolean;
  errors: FormValidationErrors;
  urlResult: UrlValidationResult | null;
} {
  const errors: FormValidationErrors = {};

  if (!values.title.trim()) {
    errors.title = 'Discussion title is required.';
  } else if (values.title.trim().length > 180) {
    errors.title = 'Title must be 180 characters or fewer.';
  }

  if (!values.comment.trim()) {
    errors.comment = 'Comment draft text is required.';
  } else if (values.comment.trim().length > 2000) {
    errors.comment = 'Keep comment drafts concise (2,000 characters max).';
  }

  let urlResult: UrlValidationResult | null = null;
  const trimmedUrl = values.sourceUrl.trim();
  const validateUrl = options.urlValidator ?? validateLinkedInUrl;

  if (options.isEditingSampleWithoutUrl && !trimmedUrl) {
    // Allow editing text/assignee/status on a starter sample without forcing a link yet
    urlResult = null;
  } else {
    urlResult = validateUrl(trimmedUrl, values.targetType);
    if (!urlResult.valid) {
      errors.sourceUrl = urlResult.error;
    } else {
      const duplicate = findDuplicateDraft(
        existingDrafts,
        values.profileId,
        urlResult.canonicalTargetKey,
        options.editingId,
      );
      if (duplicate) {
        errors.sourceUrl = `Duplicate target for this profile: already queued under "${duplicate.title}".`;
      }
    }
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.scheduledDate)) {
    errors.scheduledDate = 'Select a valid calendar date (YYYY-MM-DD).';
  }

  if (values.screenshotDataUrl && !isSafeImageDataUrl(values.screenshotDataUrl)) {
    errors.screenshot = 'Screenshot must be a valid local PNG, JPEG, or WebP image.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    urlResult,
  };
}

/**
 * Validates that a data URL strictly matches allowed raster image formats (never SVG/HTML).
 */
export function isSafeImageDataUrl(value: string): boolean {
  if (!VALID_DATA_URL_PREFIX.test(value)) {
    return false;
  }
  // Rough upper bound for base64 encoding of 1 MB (~1.37 MB text)
  return value.length <= 1_480_000;
}

/**
 * Verifies file MIME type, size <= 1 MB, and actual binary magic bytes for PNG, JPEG, or WebP.
 */
export async function validateAndReadScreenshotFile(
  file: File,
): Promise<{ ok: true; dataUrl: string; fileName: string } | { ok: false; error: string }> {
  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    return {
      ok: false,
      error: 'Only PNG, JPEG, or WebP screenshots are accepted.',
    };
  }

  if (file.size <= 0) {
    return { ok: false, error: 'Selected image file is empty.' };
  }

  if (file.size > MAX_SCREENSHOT_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      ok: false,
      error: `Image is ${mb} MB. Maximum allowed size is 1.00 MB.`,
    };
  }

  const headerBytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const detectedMime = detectImageMimeFromMagicBytes(headerBytes);
  if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
    return {
      ok: false,
      error: 'File content does not match a valid PNG, JPEG, or WebP image.',
    };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode screenshot.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.readAsDataURL(file);
  });

  if (!isSafeImageDataUrl(dataUrl)) {
    return {
      ok: false,
      error: 'Encoded screenshot failed local safety validation.',
    };
  }

  return {
    ok: true,
    dataUrl,
    fileName: file.name.slice(0, 80),
  };
}

function detectImageMimeFromMagicBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: RIFF .... WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Builds the WhatsApp prefill text with Urdu manual-posting instructions, exact verified link, and draft comment.
 * Returns null if the draft has no verified LinkedIn URL (e.g., illustrative starter samples).
 */
export function buildWhatsAppPrefillText(
  item: DraftItem,
  verifiedUrlOverride?: string | null,
): string | null {
  const safeUrl =
    verifiedUrlOverride !== undefined ? verifiedUrlOverride : getSafeVerifiedLinkedInUrl(item);
  if (!safeUrl) {
    return null;
  }

  const profile = getProfileMeta(item.profileId);
  const targetLabelUrdu = item.targetType === 'reply' ? 'مخصوص کمنٹ پر ریپلائی (Reply)' : 'مین پوسٹ پر کمنٹ (Post)';
  const assigneeLine = item.assignee.trim() ? `ذمہ دار: ${item.assignee.trim()}\n` : '';

  return [
    'اومنی رینک انگیجمنٹ ڈیسک — دستی پوسٹنگ',
    `پروفائل: ${profile.name} (${profile.niche})`,
    `ہدف کی قسم: ${targetLabelUrdu}`,
    `موضوع: ${item.title}`,
    assigneeLine ? assigneeLine.trimEnd() : null,
    '',
    'تصدیق شدہ لنک (یہاں کمنٹ کریں):',
    safeUrl,
    '',
    'ڈرافٹ تبصرہ (کاپی کریں):',
    item.comment,
    '',
    'ہدایات (دستی عمل):',
    '1. اوپر دیا گیا تصدیق شدہ لنک کھولیں۔',
    '2. ڈرافٹ پڑھ کر ضروری ترمیم کریں اور دستی طور پر پوسٹ یا ریپلائی کریں۔',
    '3. پوسٹ مکمل ہونے پر ڈیسک میں اسٹیٹس "Posted" کر دیں۔',
  ]
    .filter((line) => line !== null)
    .join('\n');
}

/**
 * Returns a verified https://api.whatsapp.com/send?text=... URL strictly for drafts with a valid verified URL.
 * Note: Browsers cannot auto-send WhatsApp messages; opening this URL prefills the draft for manual sending.
 */
export function buildWhatsAppShareUrl(
  item: DraftItem,
  verifiedUrlOverride?: string | null,
): string | null {
  const text = buildWhatsAppPrefillText(item, verifiedUrlOverride);
  if (!text) {
    return null;
  }
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}
