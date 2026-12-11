import {
  DraftItem,
  ProfileId,
  SocialAccount,
  SocialAccountStatus,
  SocialPlatform,
  TargetType,
  UrlValidationResult,
} from '../types/desk';
import { validateLinkedInUrl } from './validators';

const SOCIAL_ACCOUNTS_STORAGE_KEY = 'omnirank_social_accounts_v1';

export const SOCIAL_PLATFORMS: readonly {
  id: SocialPlatform;
  label: string;
  supportsAutoFeed: boolean;
  exampleTargetUrl: string;
}[] = [
  {
    id: 'linkedin',
    label: 'LinkedIn',
    supportsAutoFeed: true,
    exampleTargetUrl: 'https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    supportsAutoFeed: false,
    exampleTargetUrl: 'https://www.facebook.com/page/posts/123456789012345',
  },
  {
    id: 'youtube',
    label: 'YouTube',
    supportsAutoFeed: false,
    exampleTargetUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    supportsAutoFeed: false,
    exampleTargetUrl: 'https://www.instagram.com/p/CxYz123AbCd/',
  },
  {
    id: 'x',
    label: 'X / Twitter',
    supportsAutoFeed: false,
    exampleTargetUrl: 'https://x.com/handle/status/1800000000000000000',
  },
] as const;

const VALID_PLATFORMS = new Set<SocialPlatform>([
  'linkedin',
  'facebook',
  'youtube',
  'instagram',
  'x',
]);

const VALID_ACCOUNT_STATUSES = new Set<SocialAccountStatus>(['active', 'inactive']);
const VALID_PROFILE_IDS = new Set<ProfileId>(['moneeb-akhtar', 'farwa-jafar', 'pycodeai']);

export const DEFAULT_LINKEDIN_ACCOUNT_IDS: Record<ProfileId, string> = {
  'moneeb-akhtar': 'acct-linkedin-moneeb-akhtar',
  'farwa-jafar': 'acct-linkedin-farwa-jafar',
  pycodeai: 'acct-linkedin-pycodeai',
};

export function getPlatformMeta(platform: SocialPlatform) {
  return SOCIAL_PLATFORMS.find((p) => p.id === platform) ?? SOCIAL_PLATFORMS[0];
}

export function createDefaultSocialAccounts(): SocialAccount[] {
  const baseTs = '2026-12-10T00:00:00.000Z';
  return [
    {
      id: DEFAULT_LINKEDIN_ACCOUNT_IDS['moneeb-akhtar'],
      ownerBrand: 'Moneeb Akhtar',
      platform: 'linkedin',
      handleOrProfileUrl: 'Moneeb Akhtar (LinkedIn)',
      keywords: 'electrical engineering, switchgear, power systems, substations, protection relays',
      preferredTopics: 'Arc-flash coordination, 11 kV / 33 kV retrofits, grid reliability',
      status: 'active',
      linkedProfileId: 'moneeb-akhtar',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
    {
      id: DEFAULT_LINKEDIN_ACCOUNT_IDS['farwa-jafar'],
      ownerBrand: 'Farwa Jafar',
      platform: 'linkedin',
      handleOrProfileUrl: 'Farwa Jafar (LinkedIn)',
      keywords: 'AI engineering, LLM evaluation, RAG, structured outputs, production ML',
      preferredTopics: 'Eval harnesses, regression testing, reliable LLM extraction',
      status: 'active',
      linkedProfileId: 'farwa-jafar',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
    {
      id: DEFAULT_LINKEDIN_ACCOUNT_IDS.pycodeai,
      ownerBrand: 'PycodeAI',
      platform: 'linkedin',
      handleOrProfileUrl: 'PycodeAI (LinkedIn)',
      keywords: 'AI services, enterprise automation, human-in-the-loop, AI pilots',
      preferredTopics: 'Fixed-milestone pilots, operational AI handoffs, delivery ROI',
      status: 'active',
      linkedProfileId: 'pycodeai',
      createdAt: baseTs,
      updatedAt: baseTs,
    },
  ];
}

export function loadSocialAccountsFromStorage(): SocialAccount[] {
  const defaults = createDefaultSocialAccounts();
  try {
    const raw = window.localStorage.getItem(SOCIAL_ACCOUNTS_STORAGE_KEY);
    if (!raw) {
      saveSocialAccountsToStorage(defaults);
      return defaults;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      saveSocialAccountsToStorage(defaults);
      return defaults;
    }

    const cleanList: SocialAccount[] = [];
    const seenIds = new Set<string>();

    for (const entry of parsed) {
      const clean = sanitizeSocialAccount(entry);
      if (clean && !seenIds.has(clean.id)) {
        seenIds.add(clean.id);
        cleanList.push(clean);
      }
    }

    // Ensure the three built-in LinkedIn registry records are always present
    let addedMissingDefault = false;
    for (const def of defaults) {
      if (!seenIds.has(def.id)) {
        cleanList.unshift(def);
        seenIds.add(def.id);
        addedMissingDefault = true;
      }
    }

    if (addedMissingDefault) {
      saveSocialAccountsToStorage(cleanList);
    }

    return cleanList;
  } catch {
    return defaults;
  }
}

export function saveSocialAccountsToStorage(
  accounts: SocialAccount[],
): { ok: boolean; error?: string } {
  try {
    window.localStorage.setItem(SOCIAL_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Could not save Social Accounts registry to browser localStorage.',
    };
  }
}

function sanitizeSocialAccount(raw: unknown): SocialAccount | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim().slice(0, 100) : null;
  const ownerBrand =
    typeof rec.ownerBrand === 'string' && rec.ownerBrand.trim()
      ? rec.ownerBrand.trim().slice(0, 100)
      : null;
  const platform =
    typeof rec.platform === 'string' && VALID_PLATFORMS.has(rec.platform as SocialPlatform)
      ? (rec.platform as SocialPlatform)
      : null;
  const handleOrProfileUrl =
    typeof rec.handleOrProfileUrl === 'string' && rec.handleOrProfileUrl.trim()
      ? rec.handleOrProfileUrl.trim().slice(0, 240)
      : null;

  if (!id || !ownerBrand || !platform || !handleOrProfileUrl) {
    return null;
  }

  const status: SocialAccountStatus =
    typeof rec.status === 'string' && VALID_ACCOUNT_STATUSES.has(rec.status as SocialAccountStatus)
      ? (rec.status as SocialAccountStatus)
      : 'active';

  const linkedProfileId =
    typeof rec.linkedProfileId === 'string' && VALID_PROFILE_IDS.has(rec.linkedProfileId as ProfileId)
      ? (rec.linkedProfileId as ProfileId)
      : null;

  const keywords = typeof rec.keywords === 'string' ? rec.keywords.trim().slice(0, 400) : '';
  const preferredTopics =
    typeof rec.preferredTopics === 'string' ? rec.preferredTopics.trim().slice(0, 400) : '';
  const createdAt =
    typeof rec.createdAt === 'string' && rec.createdAt ? rec.createdAt : new Date().toISOString();
  const updatedAt =
    typeof rec.updatedAt === 'string' && rec.updatedAt ? rec.updatedAt : createdAt;

  return {
    id,
    ownerBrand,
    platform,
    handleOrProfileUrl,
    keywords,
    preferredTopics,
    status,
    linkedProfileId,
    createdAt,
    updatedAt,
  };
}

export function resolveDraftAccountId(
  item: Pick<DraftItem, 'profileId' | 'accountId'>,
  accounts: SocialAccount[],
): string {
  if (item.accountId && accounts.some((a) => a.id === item.accountId)) {
    return item.accountId;
  }
  return DEFAULT_LINKEDIN_ACCOUNT_IDS[item.profileId];
}

export function resolveDraftPlatform(
  item: Pick<DraftItem, 'profileId' | 'accountId' | 'platform'>,
  accounts: SocialAccount[],
): SocialPlatform {
  if (item.platform && VALID_PLATFORMS.has(item.platform)) {
    return item.platform;
  }
  if (item.accountId) {
    const matched = accounts.find((a) => a.id === item.accountId);
    if (matched) return matched.platform;
  }
  return 'linkedin';
}

const APPROVED_HOSTS_BY_PLATFORM: Record<SocialPlatform, readonly string[]> = {
  linkedin: ['linkedin.com'],
  facebook: ['facebook.com'],
  youtube: ['youtube.com', 'youtu.be'],
  instagram: ['instagram.com'],
  x: ['x.com', 'twitter.com'],
};

function isApprovedHost(platform: SocialPlatform, hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower.endsWith('.') || lower.split('.').some((part) => part.startsWith('xn--'))) {
    return false;
  }
  return APPROVED_HOSTS_BY_PLATFORM[platform].some((base) => {
    const pattern = new RegExp(
      `^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)*${base.replace('.', '\\.')}$`,
    );
    return pattern.test(lower);
  });
}

/**
 * Validates either a clean social handle (e.g. @pycodeai, PycodeAI) OR an HTTPS profile URL
 * on an approved host for the selected platform.
 */
export function validateSocialAccountHandleOrUrl(
  platform: SocialPlatform,
  rawInput: string,
): { ok: true; normalized: string } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Handle or profile URL is required.' };
  }

  if (trimmed.length > 240) {
    return { ok: false, error: 'Handle or profile URL must be 240 characters or fewer.' };
  }

  if (/^(javascript:|data:|file:|vbscript:|http:\/\/)/i.test(trimmed)) {
    return {
      ok: false,
      error: 'Profile URLs must use https:// strictly (never http:// or unsafe schemes).',
    };
  }

  if (/^https:\/\//i.test(trimmed)) {
    if (/[\s\u0000-\u001F\u007F]/.test(trimmed)) {
      return { ok: false, error: 'Profile URL cannot contain spaces or control characters.' };
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return { ok: false, error: 'Enter a valid https:// profile URL or a plain @handle.' };
    }

    const afterScheme = trimmed.slice('https://'.length);
    const authorityEnd = afterScheme.search(/[/?#]/);
    const rawAuthority = authorityEnd === -1 ? afterScheme : afterScheme.slice(0, authorityEnd);
    if (parsed.username !== '' || parsed.password !== '' || rawAuthority.includes('@')) {
      return { ok: false, error: 'Credentials are forbidden in profile URLs.' };
    }
    if (parsed.port !== '') {
      return { ok: false, error: 'Nonstandard ports are forbidden in profile URLs.' };
    }
    if (!isApprovedHost(platform, parsed.hostname)) {
      return {
        ok: false,
        error: `Profile URL must be on an approved ${getPlatformMeta(platform).label} host.`,
      };
    }
    if (!parsed.pathname || parsed.pathname === '/') {
      return {
        ok: false,
        error: `Provide a specific ${getPlatformMeta(platform).label} profile path, not the root homepage.`,
      };
    }
    return { ok: true, normalized: `https://${parsed.hostname.toLowerCase()}${parsed.pathname}` };
  }

  // Plain handle / display handle validation (no URL schemes or angle brackets)
  if (/[<>]/.test(trimmed) || trimmed.includes('://')) {
    return { ok: false, error: 'Enter a clean @handle or a full https:// profile URL.' };
  }

  return { ok: true, normalized: trimmed };
}

/**
 * Validates an exact content target URL for any supported platform:
 * - LinkedIn delegates directly to the strict existing validateLinkedInUrl (never weakened).
 * - Non-LinkedIn manual targets require HTTPS, approved platform host, no credentials/nonstandard port,
 *   and an actual content permalink (rejecting bare homepages/profile pages).
 */
export function validateTargetUrlForPlatform(
  platform: SocialPlatform,
  rawInput: string,
  targetType: TargetType,
): UrlValidationResult {
  if (platform === 'linkedin') {
    return validateLinkedInUrl(rawInput, targetType);
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: `Exact ${getPlatformMeta(platform).label} content URL is required.` };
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

  const afterScheme = trimmed.slice('https://'.length);
  const authorityEnd = afterScheme.search(/[/?#]/);
  const rawAuthority = authorityEnd === -1 ? afterScheme : afterScheme.slice(0, authorityEnd);
  if (parsed.username !== '' || parsed.password !== '' || rawAuthority.includes('@')) {
    return { valid: false, error: 'URLs containing credentials or "@" in the host are forbidden.' };
  }

  if (parsed.port !== '') {
    return { valid: false, error: 'Nonstandard ports are forbidden.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!isApprovedHost(platform, hostname)) {
    return {
      valid: false,
      error: `Host must be an approved ${getPlatformMeta(platform).label} domain.`,
    };
  }

  const rawPath = parsed.pathname;
  if (rawPath.includes('..') || /%2f|%5c/i.test(rawPath)) {
    return { valid: false, error: 'URL path contains disallowed traversal sequences.' };
  }

  const keptParams = new URLSearchParams();
  let targetBase: string | null = null;
  let targetReference: string | null = null;
  let cleanPathname: string | null = null;
  let parentUrn: string | null = null;

  if (platform === 'x') {
    const match = /^\/(?:i\/web|[A-Za-z0-9_]{1,30})\/status\/(\d+)\/?$/.exec(rawPath);
    if (!match) {
      return {
        valid: false,
        error: 'X / Twitter URL must be an actual post permalink (https://x.com/<handle>/status/<digits>).',
      };
    }
    const statusId = match[1];
    targetBase = `x:status:${statusId}`;
    targetReference = `X Post ${statusId}`;
    cleanPathname = rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;
  } else if (platform === 'instagram') {
    const match = /^\/(p|reel|tv)\/([A-Za-z0-9_-]{5,60})\/?$/.exec(rawPath);
    if (!match) {
      return {
        valid: false,
        error: 'Instagram URL must be an actual content permalink (/p/<id>, /reel/<id>, or /tv/<id>).',
      };
    }
    const kind = match[1];
    const code = match[2];
    targetBase = `instagram:${kind}:${code}`;
    targetReference = `Instagram ${kind} ${code}`;
    cleanPathname = `/${kind}/${code}/`;
  } else if (platform === 'youtube') {
    if (hostname === 'youtu.be' || hostname.endsWith('.youtu.be')) {
      const shortMatch = /^\/([A-Za-z0-9_-]{6,20})\/?$/.exec(rawPath);
      if (!shortMatch) {
        return {
          valid: false,
          error: 'YouTube short URL must point to a specific video (https://youtu.be/<videoId>).',
        };
      }
      const videoId = shortMatch[1];
      targetBase = `youtube:video:${videoId}`;
      targetReference = `YouTube Video ${videoId}`;
      cleanPathname = `/${videoId}`;
    } else if (rawPath === '/watch') {
      const videoId = parsed.searchParams.get('v')?.trim() ?? '';
      if (!/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
        return {
          valid: false,
          error: 'YouTube watch URL must include a valid v=<videoId> parameter.',
        };
      }
      keptParams.set('v', videoId);
      const commentId = parsed.searchParams.get('lc')?.trim() ?? '';
      if (commentId && /^[A-Za-z0-9._-]{4,120}$/.test(commentId)) {
        keptParams.set('lc', commentId);
        parentUrn = commentId;
      }
      targetBase = `youtube:video:${videoId}`;
      targetReference = `YouTube Video ${videoId}`;
      cleanPathname = '/watch';
    } else {
      const altMatch = /^\/(shorts|live|post)\/([A-Za-z0-9_-]{6,40})\/?$/.exec(rawPath);
      if (!altMatch) {
        return {
          valid: false,
          error: 'YouTube URL must be a content permalink (/watch?v=<id>, /shorts/<id>, /live/<id>, or /post/<id>).',
        };
      }
      targetBase = `youtube:${altMatch[1]}:${altMatch[2]}`;
      targetReference = `YouTube ${altMatch[1]} ${altMatch[2]}`;
      cleanPathname = `/${altMatch[1]}/${altMatch[2]}`;
    }
  } else if (platform === 'facebook') {
    if (rawPath === '/permalink.php' || rawPath === '/story.php') {
      const storyFbid = parsed.searchParams.get('story_fbid')?.trim() ?? '';
      const idParam = parsed.searchParams.get('id')?.trim() ?? '';
      if (!storyFbid || !idParam) {
        return {
          valid: false,
          error: 'Facebook permalink.php URL must include story_fbid and id parameters.',
        };
      }
      keptParams.set('story_fbid', storyFbid);
      keptParams.set('id', idParam);
      targetBase = `facebook:story:${idParam}:${storyFbid}`;
      targetReference = `Facebook Post ${storyFbid.slice(0, 20)}`;
      cleanPathname = rawPath;
    } else if (rawPath === '/watch' || rawPath === '/watch/') {
      const vid = parsed.searchParams.get('v')?.trim() ?? '';
      if (!/^\d{5,30}$/.test(vid)) {
        return {
          valid: false,
          error: 'Facebook Watch URL must include a numeric v=<videoId> parameter.',
        };
      }
      keptParams.set('v', vid);
      targetBase = `facebook:watch:${vid}`;
      targetReference = `Facebook Video ${vid}`;
      cleanPathname = '/watch/';
    } else {
      const fbMatch =
        /^\/(?:(?:groups\/[A-Za-z0-9._-]+\/(?:posts|permalink)|[A-Za-z0-9._-]+\/(?:posts|videos)|reel|share\/p|share\/v)\/([A-Za-z0-9._-]+))\/?$/.exec(
          rawPath,
        );
      if (!fbMatch) {
        return {
          valid: false,
          error:
            'Facebook URL must be a specific post, reel, group post, or video permalink (not a profile or page homepage).',
        };
      }
      const contentId = fbMatch[1];
      targetBase = `facebook:content:${contentId}`;
      targetReference = `Facebook Content ${contentId.slice(0, 24)}`;
      cleanPathname = rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;
    }

    const commentId = parsed.searchParams.get('comment_id')?.trim() ?? '';
    if (commentId && /^[A-Za-z0-9._-]{3,120}$/.test(commentId)) {
      keptParams.set('comment_id', commentId);
      parentUrn = commentId;
    }
  }

  if (!targetBase || !cleanPathname || !targetReference) {
    return {
      valid: false,
      error: `Enter an exact ${getPlatformMeta(platform).label} content permalink.`,
    };
  }

  const originalParamCount = Array.from(parsed.searchParams.keys()).length;
  const keptParamCount = Array.from(keptParams.keys()).length;
  const strippedTrackingCount = Math.max(0, originalParamCount - keptParamCount);

  const canonicalUrl = new URL(`https://${hostname}${cleanPathname}`);
  keptParams.forEach((value, key) => {
    canonicalUrl.searchParams.set(key, value);
  });

  const canonicalTargetKey =
    targetType === 'reply' && parentUrn
      ? `${targetBase}|reply|parent=${parentUrn}`
      : `${targetBase}|${targetType}`;

  return {
    valid: true,
    cleanUrl: canonicalUrl.toString(),
    canonicalTargetKey,
    targetReference,
    parentUrn,
    strippedTrackingCount,
    hasReplyParamsOnPost: false,
  };
}

/**
 * Runtime safety guard before placing any stored draft URL into an <a href> attribute.
 * LinkedIn items always pass strict validateLinkedInUrl; manual non-LinkedIn items pass
 * strict platform permalink validation.
 */
export function getSafeVerifiedTargetUrl(
  item: DraftItem,
  accounts: SocialAccount[],
): string | null {
  if (item.isSample || !item.sourceUrl) {
    return null;
  }
  const platform = resolveDraftPlatform(item, accounts);
  const check = validateTargetUrlForPlatform(platform, item.sourceUrl, item.targetType);
  return check.valid ? check.cleanUrl : null;
}
