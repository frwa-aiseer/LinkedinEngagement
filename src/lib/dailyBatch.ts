import { DraftItem, ProfileId, TargetType } from '../types/desk';
import { getProfileMeta } from './starterData';
import { findDuplicateDraft, validateLinkedInUrl } from './validators';

export interface ParsedBatchCandidate {
  rowIndex: number;
  profileId: ProfileId;
  targetType: TargetType;
  title: string;
  sourceUrl: string;
  comment: string;
  assignee: string;
  valid: boolean;
  error?: string;
  cleanUrl?: string;
  canonicalTargetKey?: string;
  targetReference?: string;
  parentUrn?: string | null;
}

export const CHATGPT_DAILY_PROMPT_TEMPLATE = `Format today's LinkedIn engagement research for OmniRank Engagement Desk as a JSON array.
Only include verified, exact LinkedIn post/reply URLs (never profile or company URLs).
Use exact profile values: "moneeb-akhtar", "farwa-jafar", or "pycodeai".
Use type: "post" or "reply" (reply URLs must include ?commentUrn=... or ?replyUrn=...).

[
  {
    "profile": "moneeb-akhtar",
    "type": "post",
    "title": "Short discussion topic title",
    "url": "https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/",
    "comment": "Thoughtful comment draft ready to review and post manually.",
    "assignee": "Moneeb Akhtar"
  }
]`;

function normalizeProfileInput(raw: string): ProfileId | null {
  const normalized = raw.trim().toLowerCase();
  if (
    normalized === 'moneeb-akhtar' ||
    normalized === 'moneeb akhtar' ||
    normalized === 'moneeb' ||
    normalized.includes('electrical')
  ) {
    return 'moneeb-akhtar';
  }
  if (
    normalized === 'farwa-jafar' ||
    normalized === 'farwa jafar' ||
    normalized === 'farwa' ||
    normalized.includes('ai engineering')
  ) {
    return 'farwa-jafar';
  }
  if (
    normalized === 'pycodeai' ||
    normalized === 'pycode' ||
    normalized.includes('ai services')
  ) {
    return 'pycodeai';
  }
  return null;
}

function normalizeTargetType(raw: string): TargetType | null {
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'post') return 'post';
  if (normalized === 'reply') return 'reply';
  return null;
}

/**
 * Parses either a JSON array from ChatGPT or labeled plain-text blocks separated by "---".
 * Validates every item strictly without innerHTML or external requests.
 */
export function parseDailyChatGptBrief(
  rawText: string,
  existingDrafts: DraftItem[],
): { candidates: ParsedBatchCandidate[]; formatError: string | null } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { candidates: [], formatError: null };
  }

  // Strip optional markdown code fences if pasted directly from ChatGPT
  const unfenced = trimmed
    .replace(/^```(?:json|text|txt)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let rawRecords: Array<Record<string, unknown>> = [];

  if (unfenced.startsWith('[') || unfenced.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(unfenced);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      rawRecords = list.filter(
        (entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object',
      );
      if (rawRecords.length === 0) {
        return { candidates: [], formatError: 'JSON did not contain any draft objects.' };
      }
    } catch {
      return {
        candidates: [],
        formatError: 'Could not parse JSON. Check brackets/quotes or use "---" separated blocks.',
      };
    }
  } else {
    rawRecords = parseLabeledBlocks(unfenced);
    if (rawRecords.length === 0) {
      return {
        candidates: [],
        formatError:
          'No structured entries found. Use JSON array format or "Profile: / Type: / Title: / URL: / Comment:" blocks separated by "---".',
      };
    }
  }

  const seenKeysInBatch = new Set<string>();
  const candidates: ParsedBatchCandidate[] = rawRecords.map((rec, index) => {
    const rawProfile = String(rec.profile ?? rec.profileId ?? '');
    const rawType = String(rec.type ?? rec.targetType ?? 'post');
    const title = String(rec.title ?? '').trim();
    const sourceUrl = String(rec.url ?? rec.sourceUrl ?? '').trim();
    const comment = String(rec.comment ?? rec.draft ?? '').trim();
    const assignee = String(rec.assignee ?? '').trim().slice(0, 80);

    const profileId = normalizeProfileInput(rawProfile);
    const targetType = normalizeTargetType(rawType);

    if (!profileId) {
      return {
        rowIndex: index + 1,
        profileId: 'moneeb-akhtar',
        targetType: targetType ?? 'post',
        title: title || `Entry #${index + 1}`,
        sourceUrl,
        comment,
        assignee,
        valid: false,
        error: `Unknown profile "${rawProfile || 'empty'}". Use Moneeb Akhtar, Farwa Jafar, or PycodeAI.`,
      };
    }

    if (!targetType) {
      return {
        rowIndex: index + 1,
        profileId,
        targetType: 'post',
        title: title || `Entry #${index + 1}`,
        sourceUrl,
        comment,
        assignee,
        valid: false,
        error: `Invalid target type "${rawType}". Use "post" or "reply".`,
      };
    }

    if (!title) {
      return {
        rowIndex: index + 1,
        profileId,
        targetType,
        title: `Entry #${index + 1}`,
        sourceUrl,
        comment,
        assignee,
        valid: false,
        error: 'Discussion title is required.',
      };
    }

    if (!comment) {
      return {
        rowIndex: index + 1,
        profileId,
        targetType,
        title,
        sourceUrl,
        comment,
        assignee,
        valid: false,
        error: 'Comment draft text is required.',
      };
    }

    const urlValidation = validateLinkedInUrl(sourceUrl, targetType);
    if (!urlValidation.valid) {
      return {
        rowIndex: index + 1,
        profileId,
        targetType,
        title,
        sourceUrl,
        comment,
        assignee,
        valid: false,
        error: urlValidation.error,
      };
    }

    const batchKey = `${profileId}::${urlValidation.canonicalTargetKey}`;
    if (seenKeysInBatch.has(batchKey)) {
      return {
        rowIndex: index + 1,
        profileId,
        targetType,
        title,
        sourceUrl,
        comment,
        assignee,
        valid: false,
        error: `Duplicate target within this pasted batch for ${getProfileMeta(profileId).name}.`,
      };
    }
    seenKeysInBatch.add(batchKey);

    const existingDuplicate = findDuplicateDraft(
      existingDrafts,
      profileId,
      urlValidation.canonicalTargetKey,
    );
    if (existingDuplicate) {
      return {
        rowIndex: index + 1,
        profileId,
        targetType,
        title,
        sourceUrl,
        comment,
        assignee,
        valid: false,
        error: `Already in queue under "${existingDuplicate.title}".`,
      };
    }

    return {
      rowIndex: index + 1,
      profileId,
      targetType,
      title: title.slice(0, 180),
      sourceUrl,
      comment: comment.slice(0, 2000),
      assignee,
      valid: true,
      cleanUrl: urlValidation.cleanUrl,
      canonicalTargetKey: urlValidation.canonicalTargetKey,
      targetReference: urlValidation.targetReference,
      parentUrn: urlValidation.parentUrn,
    };
  });

  return { candidates, formatError: null };
}

function parseLabeledBlocks(text: string): Array<Record<string, unknown>> {
  const blocks = text
    .split(/\n\s*---+\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  const records: Array<Record<string, unknown>> = [];

  for (const block of blocks) {
    const rec: Record<string, string> = {};
    let currentKey: string | null = null;

    for (const line of block.split('\n')) {
      const match = /^(profile|type|title|url|link|comment|draft|assignee)\s*:\s*(.*)$/i.exec(line);
      if (match) {
        const key = match[1].toLowerCase();
        const normalizedKey = key === 'link' ? 'url' : key === 'draft' ? 'comment' : key;
        currentKey = normalizedKey;
        rec[normalizedKey] = match[2].trim();
      } else if (currentKey === 'comment') {
        rec.comment = rec.comment ? `${rec.comment}\n${line}` : line;
      }
    }

    if (Object.keys(rec).length > 0) {
      records.push(rec);
    }
  }

  return records;
}
