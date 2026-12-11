import {
  DailyFeedSyncSummary,
  DraftItem,
  ProfileId,
  SheetRowDiagnostic,
  TargetType,
} from '../types/desk';
import { DEFAULT_LINKEDIN_ACCOUNT_IDS } from './accounts';
import { getProfileMeta, isValidCalendarDate } from './starterData';
import {
  GUARDED_DUPLICATE_MONEEB_ACTIVITY_ID,
  GUARDED_DUPLICATE_MONEEB_STABLE_ID,
} from './storage';
import { DEFAULT_ASSIGNEE, resolveAssigneeOrDefault } from './team';
import { MAX_SCREENSHOT_BYTES, validateLinkedInUrl } from './validators';

export const QUEUE_TAB_RANGE = 'Queue!A:O';

export const EXPECTED_QUEUE_HEADERS = [
  'id',
  'date_pkt',
  'profile',
  'target_type',
  'title',
  'exact_url',
  'comment',
  'screenshot_mime',
  'screenshot_1',
  'screenshot_2',
  'screenshot_3',
  'screenshot_4',
  'screenshot_5',
  'screenshot_6',
  'screenshot_7',
] as const;

const COLUMN_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'] as const;
const ALLOWED_SHEET_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const SPREADSHEET_ID_PATTERN = /^[A-Za-z0-9-_]{15,120}$/;

const EXACT_PROFILE_NAMES: Record<string, ProfileId> = {
  'moneeb akhtar': 'moneeb-akhtar',
  'farwa jafar': 'farwa-jafar',
  pycodeai: 'pycodeai',
};

export type SpreadsheetIdParseResult =
  | { ok: true; spreadsheetId: string }
  | { ok: false; error: string };

/**
 * Accepts either a private Google Sheets URL (https://docs.google.com/spreadsheets/d/<ID>/...)
 * or a raw Spreadsheet ID, and validates its format strictly.
 */
export function extractSpreadsheetId(rawInput: string): SpreadsheetIdParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste your private Google Sheet URL or Spreadsheet ID.' };
  }

  if (SPREADSHEET_ID_PATTERN.test(trimmed)) {
    return { ok: true, spreadsheetId: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'docs.google.com') {
      return {
        ok: false,
        error: 'URL must be an https://docs.google.com/spreadsheets/d/<ID>/ link or a raw Sheet ID.',
      };
    }
    const match = /^\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9-_]{15,120})(?:\/|$)/.exec(
      parsed.pathname,
    );
    if (!match) {
      return {
        ok: false,
        error: 'Could not find a valid Spreadsheet ID in that Google Sheets URL.',
      };
    }
    return { ok: true, spreadsheetId: match[1] };
  } catch {
    return {
      ok: false,
      error: 'Enter a valid Google Sheets URL (https://docs.google.com/spreadsheets/d/...) or Sheet ID.',
    };
  }
}

export type HeaderValidationResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Strictly validates that Row 1 of Queue!A:O matches all 15 expected headers in exact order.
 */
export function validateQueueHeaders(headerRow: unknown[] | undefined): HeaderValidationResult {
  if (!headerRow || headerRow.length === 0) {
    return {
      ok: false,
      error: `Tab "Queue" row 1 is empty. Expected headers in A1:O1: ${EXPECTED_QUEUE_HEADERS.join(', ')}.`,
    };
  }

  const mismatches: string[] = [];
  for (let i = 0; i < EXPECTED_QUEUE_HEADERS.length; i += 1) {
    const expected = EXPECTED_QUEUE_HEADERS[i];
    const actualRaw = headerRow[i];
    const actual = actualRaw === undefined || actualRaw === null ? '' : String(actualRaw).trim().toLowerCase();
    if (actual !== expected) {
      const col = COLUMN_LETTERS[i];
      mismatches.push(`${col}1 expected "${expected}" (found ${actual ? `"${actual}"` : 'blank'})`);
    }
  }

  if (mismatches.length > 0) {
    const summaryList = mismatches.slice(0, 4).join('; ');
    const extraCount = mismatches.length > 4 ? ` (+${mismatches.length - 4} more)` : '';
    return {
      ok: false,
      error: `Invalid Queue!A:O header row: ${summaryList}${extraCount}. Required order: ${EXPECTED_QUEUE_HEADERS.join(', ')}.`,
    };
  }

  return { ok: true };
}

function decodeBase64PrefixBytes(base64: string, byteCount = 16): Uint8Array | null {
  try {
    // 24 base64 chars decode to 18 bytes — sufficient for PNG/JPEG/WebP signatures
    const sliceLen = Math.min(base64.length, Math.ceil((byteCount * 4) / 3 / 4) * 4 + 4);
    const prefix = base64.slice(0, sliceLen);
    if (typeof atob === 'function') {
      const binary = atob(prefix);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        out[i] = binary.charCodeAt(i);
      }
      return out;
    }
    // Node.js fallback for test runner
    const buf = Buffer.from(prefix, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  } catch {
    return null;
  }
}

function detectMimeFromSignature(bytes: Uint8Array): string | null {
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

export type SheetScreenshotResult =
  | { ok: true; dataUrl: string | null }
  | { ok: false; error: string };

/**
 * Joins screenshot_1..screenshot_7 base64 chunks, rejects external URLs, checks bounded size (<= 1 MB),
 * and validates that the binary magic header matches the declared PNG/JPEG/WebP MIME type.
 */
export function assembleAndValidateSheetScreenshot(
  mimeCell: string,
  chunkCells: string[],
): SheetScreenshotResult {
  const mime = mimeCell.trim().toLowerCase();
  const rawJoined = chunkCells.map((c) => c.trim()).join('');

  if (!mime && !rawJoined) {
    return { ok: true, dataUrl: null };
  }

  // Explicitly forbid external image links or arbitrary URLs in screenshot cells
  if (/^(https?:|\/\/|ftp:|javascript:|file:)/i.test(rawJoined) || /https?:\/\//i.test(rawJoined)) {
    return {
      ok: false,
      error: 'External image links are forbidden in screenshot cells; provide raw base64 chunks only.',
    };
  }

  if (!mime) {
    return { ok: false, error: 'screenshot_mime is required when screenshot chunks are provided.' };
  }

  if (!ALLOWED_SHEET_MIMES.has(mime)) {
    return {
      ok: false,
      error: `Unsupported screenshot_mime "${mime}". Only image/png, image/jpeg, or image/webp are allowed.`,
    };
  }

  if (!rawJoined) {
    return { ok: false, error: 'screenshot_mime was set, but screenshot_1..screenshot_7 are empty.' };
  }

  // Remove benign whitespace/newlines inside base64 chunks
  const cleanedBase64 = rawJoined.replace(/\s+/g, '');

  if (cleanedBase64.startsWith('data:')) {
    return {
      ok: false,
      error: 'Screenshot cells must contain raw base64 chunks (without a data: URI prefix).',
    };
  }

  if (cleanedBase64.length % 4 !== 0 || !BASE64_PATTERN.test(cleanedBase64)) {
    return { ok: false, error: 'Screenshot chunks do not form valid base64 data.' };
  }

  const padding = cleanedBase64.endsWith('==') ? 2 : cleanedBase64.endsWith('=') ? 1 : 0;
  const decodedBytes = Math.floor((cleanedBase64.length * 3) / 4) - padding;

  if (decodedBytes < 12) {
    return { ok: false, error: 'Screenshot payload is too small to be a valid image.' };
  }

  if (decodedBytes > MAX_SCREENSHOT_BYTES) {
    const mb = (decodedBytes / (1024 * 1024)).toFixed(2);
    return {
      ok: false,
      error: `Decoded screenshot is ${mb} MB, exceeding the 1.00 MB safety limit.`,
    };
  }

  const headerBytes = decodeBase64PrefixBytes(cleanedBase64, 16);
  if (!headerBytes) {
    return { ok: false, error: 'Failed to decode screenshot base64 bytes.' };
  }

  const detectedMime = detectMimeFromSignature(headerBytes);
  if (!detectedMime) {
    return {
      ok: false,
      error: 'Screenshot binary signature is not a genuine PNG, JPEG, or WebP image.',
    };
  }

  if (detectedMime !== mime) {
    return {
      ok: false,
      error: `Screenshot signature (${detectedMime}) does not match screenshot_mime (${mime}).`,
    };
  }

  return {
    ok: true,
    dataUrl: `data:${mime};base64,${cleanedBase64}`,
  };
}

function cellToString(row: unknown[], index: number): string {
  const value = row[index];
  if (value === undefined || value === null) return '';
  return String(value);
}

export type SheetMergeResult =
  | {
      ok: true;
      mergedDrafts: DraftItem[];
      summary: DailyFeedSyncSummary;
    }
  | {
      ok: false;
      kind: 'header-error';
      error: string;
    };

/**
 * Pure parser and non-destructive merger for Google Sheet Queue!A:O rows.
 * - Strictly validates A1:O1 headers
 * - Accepts only current and past dates in Asia/Karachi (date_pkt <= todayPkt)
 * - Accepts profiles Moneeb Akhtar / Farwa Jafar / PycodeAI and target_type post / reply
 * - Validates LinkedIn URLs via existing validateLinkedInUrl
 * - Deduplicates per profile and canonical exact target
 * - Merges by stable row id WITHOUT overwriting local edits, local assignee, or local status
 */
export function parseAndMergeSheetValues(
  rawValues: unknown[][],
  existingDrafts: DraftItem[],
  options: { todayPkt: string; nowIso: string },
): SheetMergeResult {
  const headerCheck = validateQueueHeaders(rawValues[0]);
  if (!headerCheck.ok) {
    return { ok: false, kind: 'header-error', error: headerCheck.error };
  }

  const dataRows = rawValues.slice(1);
  const diagnostics: SheetRowDiagnostic[] = [];

  // Index existing drafts by stable feedRowId and by profile::canonicalTargetKey
  const nextDrafts = existingDrafts.map((item) => ({ ...item }));
  const indexByFeedRowId = new Map<string, number>();
  const targetOwnerMap = new Map<string, { index: number; feedRowId: string | null; title: string }>();

  nextDrafts.forEach((item, idx) => {
    if (item.feedRowId) {
      indexByFeedRowId.set(item.feedRowId, idx);
    }
    if (!item.isSample && item.canonicalTargetKey) {
      targetOwnerMap.set(`${item.profileId}::${item.canonicalTargetKey}`, {
        index: idx,
        feedRowId: item.feedRowId ?? null,
        title: item.title,
      });
    }
  });

  const seenFeedIdsInSheet = new Set<string>();
  const newlyAddedDrafts: DraftItem[] = [];

  let totalDataRows = 0;
  let qualifyingRows = 0;
  let addedCount = 0;
  let updatedCount = 0;
  let preservedLocalEditsCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i];
    const sheetRowNumber = i + 2;

    // Ignore completely blank trailing rows
    if (!Array.isArray(row) || row.every((cell) => cell === undefined || cell === null || String(cell).trim() === '')) {
      continue;
    }

    totalDataRows += 1;

    const rowId = cellToString(row, 0).trim();
    const datePkt = cellToString(row, 1).trim();
    const rawProfile = cellToString(row, 2).trim();
    const rawTargetType = cellToString(row, 3).trim().toLowerCase();
    const title = cellToString(row, 4).trim();
    const exactUrl = cellToString(row, 5).trim();
    const comment = cellToString(row, 6).trim();
    const screenshotMime = cellToString(row, 7);
    const screenshotChunks = [
      cellToString(row, 8),
      cellToString(row, 9),
      cellToString(row, 10),
      cellToString(row, 11),
      cellToString(row, 12),
      cellToString(row, 13),
      cellToString(row, 14),
    ];

    const diagId = rowId || `Row ${sheetRowNumber}`;

    if (!rowId || rowId.length > 120) {
      skippedCount += 1;
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId: diagId,
        level: 'rejected',
        reason: 'Missing or oversized stable id (column A).',
      });
      continue;
    }

    if (seenFeedIdsInSheet.has(rowId)) {
      skippedCount += 1;
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId,
        level: 'rejected',
        reason: `Duplicate id "${rowId}" inside the sheet.`,
      });
      continue;
    }
    seenFeedIdsInSheet.add(rowId);

    if (!isValidCalendarDate(datePkt)) {
      skippedCount += 1;
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId,
        level: 'rejected',
        reason: `Invalid date_pkt "${datePkt || 'blank'}". Expected YYYY-MM-DD.`,
      });
      continue;
    }

    // Strictly support current and past dates in Asia/Karachi only
    if (datePkt > options.todayPkt) {
      skippedCount += 1;
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId,
        level: 'rejected',
        reason: `Future date ${datePkt} is after today (${options.todayPkt} Asia/Karachi).`,
      });
      continue;
    }

    const profileId = EXACT_PROFILE_NAMES[rawProfile.toLowerCase()];
    if (!profileId) {
      skippedCount += 1;
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId,
        level: 'rejected',
        reason: `Unsupported profile "${rawProfile || 'blank'}". Must be Moneeb Akhtar, Farwa Jafar, or PycodeAI.`,
      });
      continue;
    }

    if (rawTargetType !== 'post' && rawTargetType !== 'reply') {
      skippedCount += 1;
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId,
        level: 'rejected',
        reason: `Invalid target_type "${rawTargetType || 'blank'}". Must be post or reply.`,
      });
      continue;
    }
    const targetType: TargetType = rawTargetType;

    if (!title) {
      skippedCount += 1;
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId,
        level: 'rejected',
        reason: 'Missing discussion title (column E).',
      });
      continue;
    }

    if (!comment) {
      skippedCount += 1;
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId,
        level: 'rejected',
        reason: 'Missing comment draft (column G).',
      });
      continue;
    }

    const urlValidation = validateLinkedInUrl(exactUrl, targetType);
    if (!urlValidation.valid) {
      skippedCount += 1;
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId,
        level: 'rejected',
        reason: `Invalid exact_url: ${urlValidation.error}`,
      });
      continue;
    }

    // Targeted guard: never re-import the exact top-level Moneeb duplicate (never affects reply targets or other rows)
    const isGuardedMoneebTopLevelDuplicate =
      targetType === 'post' &&
      profileId === 'moneeb-akhtar' &&
      (rowId === GUARDED_DUPLICATE_MONEEB_STABLE_ID ||
        urlValidation.canonicalTargetKey === `activity:${GUARDED_DUPLICATE_MONEEB_ACTIVITY_ID}|post`);

    if (isGuardedMoneebTopLevelDuplicate) {
      skippedCount += 1;
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId,
        level: 'rejected',
        reason:
          'Guarded duplicate top-level Moneeb Akhtar post (activity 7533123112112922624) blocked from re-import.',
      });
      continue;
    }

    // Validate optional screenshot chunks (never external URLs)
    let screenshotDataUrl: string | null = null;
    let screenshotName: string | null = null;
    const screenshotResult = assembleAndValidateSheetScreenshot(screenshotMime, screenshotChunks);
    if (!screenshotResult.ok) {
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId,
        level: 'warning',
        reason: `Screenshot ignored: ${screenshotResult.error}`,
      });
    } else if (screenshotResult.dataUrl) {
      screenshotDataUrl = screenshotResult.dataUrl;
      screenshotName = `sheet-${rowId}.${screenshotMime.trim().toLowerCase().split('/')[1] || 'img'}`.slice(0, 80);
    }

    const dedupeKey = `${profileId}::${urlValidation.canonicalTargetKey}`;
    const existingIndex = indexByFeedRowId.get(rowId);

    if (existingIndex !== undefined) {
      // Stable ID merge: NEVER overwrite local status, completion attribution, valid prior assignment, or local edits
      const current = nextDrafts[existingIndex];
      const existingOwner = targetOwnerMap.get(dedupeKey);
      if (existingOwner && existingOwner.index !== existingIndex) {
        skippedCount += 1;
        diagnostics.push({
          rowNumber: sheetRowNumber,
          rowId,
          level: 'rejected',
          reason: `Target conflicts with another queued draft ("${existingOwner.title}") for ${getProfileMeta(profileId).name}.`,
        });
        continue;
      }

      qualifyingRows += 1;
      const preservedAssignee = resolveAssigneeOrDefault(current.assignee);

      if (current.locallyEdited) {
        nextDrafts[existingIndex] = {
          ...current,
          assignee: preservedAssignee,
          accountId: current.accountId ?? DEFAULT_LINKEDIN_ACCOUNT_IDS[current.profileId],
          platform: current.platform ?? 'linkedin',
          lastSyncedAt: options.nowIso,
        };
        preservedLocalEditsCount += 1;
      } else {
        const oldKey =
          current.canonicalTargetKey && !current.isSample
            ? `${current.profileId}::${current.canonicalTargetKey}`
            : null;
        if (oldKey && oldKey !== dedupeKey) {
          targetOwnerMap.delete(oldKey);
        }
        nextDrafts[existingIndex] = {
          ...current,
          profileId,
          accountId: DEFAULT_LINKEDIN_ACCOUNT_IDS[profileId],
          platform: 'linkedin',
          title: title.slice(0, 180),
          targetType,
          sourceUrl: urlValidation.cleanUrl,
          canonicalTargetKey: urlValidation.canonicalTargetKey,
          targetReference: urlValidation.targetReference,
          parentUrn: urlValidation.parentUrn,
          comment: comment.slice(0, 2000),
          screenshotDataUrl: screenshotDataUrl ?? current.screenshotDataUrl,
          screenshotName: screenshotDataUrl ? screenshotName : current.screenshotName,
          assignee: preservedAssignee,
          scheduledDate: datePkt,
          isSample: false,
          sourceKind: 'sheet-feed',
          feedRowId: rowId,
          lastSyncedAt: options.nowIso,
        };
        targetOwnerMap.set(dedupeKey, {
          index: existingIndex,
          feedRowId: rowId,
          title: title.slice(0, 180),
        });
        updatedCount += 1;
      }
      continue;
    }

    // New sheet row: check per-profile + canonical exact target deduplication
    const duplicateOwner = targetOwnerMap.get(dedupeKey);
    if (duplicateOwner) {
      skippedCount += 1;
      diagnostics.push({
        rowNumber: sheetRowNumber,
        rowId,
        level: 'rejected',
        reason: `Duplicate target for ${getProfileMeta(profileId).name}: already queued under "${duplicateOwner.title}".`,
      });
      continue;
    }

    qualifyingRows += 1;
    addedCount += 1;

    const newItem: DraftItem = {
      id: `sheet-${rowId}`,
      profileId,
      accountId: DEFAULT_LINKEDIN_ACCOUNT_IDS[profileId],
      platform: 'linkedin',
      title: title.slice(0, 180),
      targetType,
      sourceUrl: urlValidation.cleanUrl,
      canonicalTargetKey: urlValidation.canonicalTargetKey,
      targetReference: urlValidation.targetReference,
      parentUrn: urlValidation.parentUrn,
      comment: comment.slice(0, 2000),
      screenshotDataUrl,
      screenshotName,
      assignee: DEFAULT_ASSIGNEE,
      status: 'new',
      completedBy: null,
      completedAt: null,
      completedDatePkt: null,
      scheduledDate: datePkt,
      postedDate: null,
      isSample: false,
      sourceKind: 'sheet-feed',
      feedRowId: rowId,
      locallyEdited: false,
      lastSyncedAt: options.nowIso,
      createdAt: options.nowIso,
      updatedAt: options.nowIso,
    };

    newlyAddedDrafts.push(newItem);
    targetOwnerMap.set(dedupeKey, {
      index: -1,
      feedRowId: rowId,
      title: newItem.title,
    });
  }

  return {
    ok: true,
    mergedDrafts: [...newlyAddedDrafts, ...nextDrafts],
    summary: {
      totalDataRows,
      qualifyingRows,
      addedCount,
      updatedCount,
      preservedLocalEditsCount,
      skippedCount,
      diagnostics,
      syncedAt: options.nowIso,
    },
  };
}

export type FetchSheetResult =
  | {
      ok: true;
      sheetTitle: string | null;
      values: unknown[][];
    }
  | {
      ok: false;
      kind: 'lost-auth' | 'api-error';
      error: string;
    };

/**
 * Performs an authenticated read-only GET to Google Sheets API v4 for Queue!A:O.
 * Never mutates the sheet and never stores tokens.
 */
export async function fetchPrivateSheetQueue(
  spreadsheetId: string,
  accessToken: string,
): Promise<FetchSheetResult> {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
  };

  try {
    // 1. Read Queue!A:O values (read-only)
    const valuesUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId,
    )}/values/${encodeURIComponent(QUEUE_TAB_RANGE)}?valueRenderOption=UNFORMATTED_VALUE`;

    const valuesRes = await fetch(valuesUrl, { method: 'GET', headers });

    if (valuesRes.status === 401) {
      return {
        ok: false,
        kind: 'lost-auth',
        error: 'Google authorization expired or was revoked. Sign in again to refresh the 10 a.m. Daily Feed.',
      };
    }

    if (!valuesRes.ok) {
      const errorPayload = (await valuesRes.json().catch(() => null)) as {
        error?: { message?: string; status?: string };
      } | null;
      const apiMsg = errorPayload?.error?.message ?? `HTTP ${valuesRes.status}`;

      if (valuesRes.status === 403) {
        if (/insufficient authentication scopes|invalid credentials|token/i.test(apiMsg)) {
          return {
            ok: false,
            kind: 'lost-auth',
            error: 'Google Sheets read-only permission is missing or expired. Please sign in again.',
          };
        }
        return {
          ok: false,
          kind: 'api-error',
          error: `Permission denied for this private sheet (${apiMsg}). Confirm you signed in with the sheet owner account.`,
        };
      }

      if (valuesRes.status === 404) {
        return {
          ok: false,
          kind: 'api-error',
          error: 'Private Google Sheet not found. Verify the Spreadsheet ID and owner account.',
        };
      }

      if (valuesRes.status === 400 && /unable to parse range/i.test(apiMsg)) {
        return {
          ok: false,
          kind: 'api-error',
          error: 'Tab "Queue" was not found in this spreadsheet. Add a tab named exactly "Queue" with headers in A1:O1.',
        };
      }

      return {
        ok: false,
        kind: 'api-error',
        error: `Google Sheets API error: ${apiMsg}`,
      };
    }

    const valuesJson = (await valuesRes.json()) as { values?: unknown[][] };
    const values = Array.isArray(valuesJson.values) ? valuesJson.values : [];

    // 2. Fetch spreadsheet title cleanly (optional display metadata)
    let sheetTitle: string | null = null;
    try {
      const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId,
      )}?fields=properties.title`;
      const metaRes = await fetch(metaUrl, { method: 'GET', headers });
      if (metaRes.ok) {
        const metaJson = (await metaRes.json()) as { properties?: { title?: string } };
        if (typeof metaJson.properties?.title === 'string' && metaJson.properties.title.trim()) {
          sheetTitle = metaJson.properties.title.trim().slice(0, 140);
        }
      }
    } catch {
      // Non-fatal metadata fetch
    }

    return {
      ok: true,
      sheetTitle,
      values,
    };
  } catch (err) {
    return {
      ok: false,
      kind: 'api-error',
      error:
        err instanceof Error
          ? `Network error contacting Google Sheets: ${err.message}`
          : 'Network error contacting Google Sheets.',
    };
  }
}
