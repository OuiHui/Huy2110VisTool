export interface FeedbackPayload {
  category: string;
  message: string;
  targetModule?: string;
  rating?: number | null;
  name?: string;
  email?: string;
}

export interface GoogleFormConfig {
  /** Google Form ID or full viewform / formResponse URL */
  formId: string;
  /** Normalized formResponse action URL (derived from formId when saving) */
  actionUrl: string;
  /** Google Form field entry mappings (e.g. 'entry.123456789') */
  entries: {
    category: string;
    message: string;
    targetModule?: string;
    rating?: string;
    name?: string;
    email?: string;
  };
}

export interface ResolvedFormUrl {
  url: string | null;
  error?: string;
  extractedEntries: string[];
}

export interface SubmitFeedbackResult {
  success: boolean;
  mode: 'google_form' | 'local_backup';
  reason?: 'not_configured' | 'invalid_config' | 'network_error';
  error?: string;
}

const LOCAL_STORAGE_CONFIG_KEY = 'vistool_google_form_config';
const LOCAL_STORAGE_HISTORY_KEY = 'vistool_feedback_history';

const LEGACY_PLACEHOLDER_ENTRIES = new Set([
  'entry.1000001',
  'entry.1000002',
  'entry.1000003',
  'entry.1000004',
  'entry.1000005',
  'entry.1000006',
]);

const FORM_ID_PATTERN = /^[A-Za-z0-9_-]{10,}$/;
const ENTRY_ID_PATTERN = /^entry\.\d+$/;
const DIGITS_ONLY_PATTERN = /^\d+$/;

function readEnv(key: string): string {
  const env = import.meta.env as Record<string, string | undefined>;
  return (env[key] ?? '').trim();
}

export function getDefaultConfig(): GoogleFormConfig {
  const envFormId = readEnv('VITE_GOOGLE_FORM_ID');
  const envActionUrl = readEnv('VITE_GOOGLE_FORM_ACTION_URL');
  const resolved = resolveGoogleFormUrl(envActionUrl || envFormId);

  return {
    formId: envFormId,
    actionUrl: resolved.url ?? '',
    entries: {
      category: normalizeEntryId(readEnv('VITE_GOOGLE_FORM_ENTRY_CATEGORY')),
      message: normalizeEntryId(readEnv('VITE_GOOGLE_FORM_ENTRY_MESSAGE')),
      targetModule: normalizeEntryId(readEnv('VITE_GOOGLE_FORM_ENTRY_MODULE')),
      rating: normalizeEntryId(readEnv('VITE_GOOGLE_FORM_ENTRY_RATING')),
      name: normalizeEntryId(readEnv('VITE_GOOGLE_FORM_ENTRY_NAME')),
      email: normalizeEntryId(readEnv('VITE_GOOGLE_FORM_ENTRY_EMAIL')),
    },
  };
}

export const defaultConfig: GoogleFormConfig = getDefaultConfig();

export function normalizeEntryId(raw?: string | null): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '';
  if (DIGITS_ONLY_PATTERN.test(trimmed)) return `entry.${trimmed}`;
  return trimmed;
}

export function isValidEntryId(raw?: string | null): boolean {
  const normalized = normalizeEntryId(raw);
  return normalized === '' || ENTRY_ID_PATTERN.test(normalized);
}

function stripLegacyPlaceholder(raw?: string | null): string {
  const normalized = normalizeEntryId(raw);
  return LEGACY_PLACEHOLDER_ENTRIES.has(normalized) ? '' : normalized;
}

/**
 * Accepts a bare Google Form responder ID (1FAIpQL...) or a published
 * docs.google.com/forms/d/e/... URL (/viewform, /formResponse, or pre-filled).
 * Rejects edit links, short forms.gle links, and non-Google-Form URLs.
 */
export function resolveGoogleFormUrl(rawInput?: string | null): ResolvedFormUrl {
  const input = (rawInput ?? '').trim();
  if (!input) {
    return { url: null, extractedEntries: [] };
  }

  if (FORM_ID_PATTERN.test(input)) {
    return {
      url: `https://docs.google.com/forms/d/e/${input}/formResponse`,
      extractedEntries: [],
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return {
      url: null,
      error: 'Enter a valid Google Form URL or responder ID (1FAIpQL...).',
      extractedEntries: [],
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      url: null,
      error: 'Form URL must use https://.',
      extractedEntries: [],
    };
  }

  if (parsed.hostname === 'forms.gle') {
    return {
      url: null,
      error: 'Short forms.gle links cannot be submitted directly. Open the link and paste the full docs.google.com/forms URL.',
      extractedEntries: [],
    };
  }

  if (parsed.hostname !== 'docs.google.com' || !parsed.pathname.includes('/forms/')) {
    return {
      url: null,
      error: 'URL must be a Google Form link on docs.google.com/forms.',
      extractedEntries: [],
    };
  }

  if (/\/edit\/?$/i.test(parsed.pathname)) {
    return {
      url: null,
      error: 'This is the editor link. Paste the published responder link (/d/e/.../viewform).',
      extractedEntries: [],
    };
  }

  const publishedMatch = parsed.pathname.match(/\/forms\/d\/e\/([A-Za-z0-9_-]+)/);
  if (!publishedMatch) {
    return {
      url: null,
      error: 'Could not find a published form ID (/d/e/...). Copy the link from Send / Share.',
      extractedEntries: [],
    };
  }

  const extractedEntries: string[] = [];
  parsed.searchParams.forEach((_value, key) => {
    if (ENTRY_ID_PATTERN.test(key) && !extractedEntries.includes(key)) {
      extractedEntries.push(key);
    }
  });

  return {
    url: `https://docs.google.com/forms/d/e/${publishedMatch[1]}/formResponse`,
    extractedEntries,
  };
}

export function cloneConfig(config: GoogleFormConfig): GoogleFormConfig {
  return {
    formId: config.formId,
    actionUrl: config.actionUrl,
    entries: {
      category: config.entries.category ?? '',
      message: config.entries.message ?? '',
      targetModule: config.entries.targetModule ?? '',
      rating: config.entries.rating ?? '',
      name: config.entries.name ?? '',
      email: config.entries.email ?? '',
    },
  };
}

export function getStoredConfig(): GoogleFormConfig {
  const base = getDefaultConfig();
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_CONFIG_KEY);
    if (!raw) return base;

    const parsed = JSON.parse(raw) as Partial<GoogleFormConfig>;
    const parsedEntries = parsed.entries ?? ({} as Partial<GoogleFormConfig['entries']>);
    const formId = typeof parsed.formId === 'string' ? parsed.formId.trim() : base.formId;
    const rawAction = typeof parsed.actionUrl === 'string' ? parsed.actionUrl.trim() : base.actionUrl;
    const resolved = resolveGoogleFormUrl(formId || rawAction);

    return {
      formId: formId || rawAction,
      actionUrl: resolved.url ?? '',
      entries: {
        category: stripLegacyPlaceholder(parsedEntries.category ?? base.entries.category),
        message: stripLegacyPlaceholder(parsedEntries.message ?? base.entries.message),
        targetModule: stripLegacyPlaceholder(parsedEntries.targetModule ?? base.entries.targetModule),
        rating: stripLegacyPlaceholder(parsedEntries.rating ?? base.entries.rating),
        name: stripLegacyPlaceholder(parsedEntries.name ?? base.entries.name),
        email: stripLegacyPlaceholder(parsedEntries.email ?? base.entries.email),
      },
    };
  } catch (e) {
    console.warn('Could not read Google Form config from localStorage:', e);
    return base;
  }
}

export function saveStoredConfig(config: Partial<GoogleFormConfig>): GoogleFormConfig {
  const current = getStoredConfig();
  const nextFormId = config.formId !== undefined ? config.formId.trim() : current.formId;
  const rawActionSource =
    config.actionUrl !== undefined
      ? config.actionUrl.trim() || nextFormId
      : nextFormId || current.actionUrl;
  const resolved = resolveGoogleFormUrl(rawActionSource);

  const updated: GoogleFormConfig = {
    formId: nextFormId,
    actionUrl: resolved.url ?? '',
    entries: {
      category: normalizeEntryId(config.entries?.category ?? current.entries.category),
      message: normalizeEntryId(config.entries?.message ?? current.entries.message),
      targetModule: normalizeEntryId(config.entries?.targetModule ?? current.entries.targetModule),
      rating: normalizeEntryId(config.entries?.rating ?? current.entries.rating),
      name: normalizeEntryId(config.entries?.name ?? current.entries.name),
      email: normalizeEntryId(config.entries?.email ?? current.entries.email),
    },
  };

  try {
    localStorage.setItem(LOCAL_STORAGE_CONFIG_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error('Could not save Google Form config to localStorage:', e);
  }

  return updated;
}

export function clearStoredConfig(): GoogleFormConfig {
  try {
    localStorage.removeItem(LOCAL_STORAGE_CONFIG_KEY);
  } catch (e) {
    console.error('Could not clear Google Form config from localStorage:', e);
  }
  return getDefaultConfig();
}

export function hasCustomStoredConfig(): boolean {
  try {
    return localStorage.getItem(LOCAL_STORAGE_CONFIG_KEY) !== null;
  } catch {
    return false;
  }
}

export function isConfigReady(config: GoogleFormConfig): boolean {
  const resolved = resolveGoogleFormUrl(config.formId || config.actionUrl);
  const messageEntry = normalizeEntryId(config.entries.message);
  return Boolean(resolved.url && messageEntry && ENTRY_ID_PATTERN.test(messageEntry));
}

export function saveFeedbackToHistory(payload: FeedbackPayload): void {
  try {
    const historyRaw = localStorage.getItem(LOCAL_STORAGE_HISTORY_KEY);
    const history: Array<FeedbackPayload & { timestamp: string }> = historyRaw ? JSON.parse(historyRaw) : [];
    history.unshift({
      ...payload,
      timestamp: new Date().toISOString(),
    });
    localStorage.setItem(LOCAL_STORAGE_HISTORY_KEY, JSON.stringify(history.slice(0, 50)));
  } catch (e) {
    console.warn('Could not save feedback to local history:', e);
  }
}

export function getFeedbackHistory(): Array<FeedbackPayload & { timestamp: string }> {
  try {
    const historyRaw = localStorage.getItem(LOCAL_STORAGE_HISTORY_KEY);
    return historyRaw ? JSON.parse(historyRaw) : [];
  } catch {
    return [];
  }
}

export async function submitFeedbackToGoogleForm(payload: FeedbackPayload): Promise<SubmitFeedbackResult> {
  saveFeedbackToHistory(payload);

  const config = getStoredConfig();
  const rawSource = config.formId.trim() || config.actionUrl.trim();
  if (!rawSource) {
    return {
      success: true,
      mode: 'local_backup',
      reason: 'not_configured',
    };
  }

  const resolved = resolveGoogleFormUrl(rawSource);
  if (!resolved.url) {
    return {
      success: false,
      mode: 'local_backup',
      reason: 'invalid_config',
      error: resolved.error || 'Google Form URL is invalid.',
    };
  }

  const messageEntry = normalizeEntryId(config.entries.message);
  if (!messageEntry || !ENTRY_ID_PATTERN.test(messageEntry)) {
    return {
      success: false,
      mode: 'local_backup',
      reason: 'invalid_config',
      error: 'Set a valid message entry ID (e.g. entry.123456789) in Form setup.',
    };
  }

  const body = new URLSearchParams();
  body.append(messageEntry, payload.message);

  const categoryEntry = normalizeEntryId(config.entries.category);
  if (categoryEntry && ENTRY_ID_PATTERN.test(categoryEntry) && payload.category) {
    body.append(categoryEntry, payload.category);
  }

  const moduleEntry = normalizeEntryId(config.entries.targetModule);
  if (moduleEntry && ENTRY_ID_PATTERN.test(moduleEntry) && payload.targetModule) {
    body.append(moduleEntry, payload.targetModule);
  }

  const ratingEntry = normalizeEntryId(config.entries.rating);
  if (ratingEntry && ENTRY_ID_PATTERN.test(ratingEntry) && payload.rating !== undefined && payload.rating !== null) {
    body.append(ratingEntry, String(payload.rating));
  }

  const nameEntry = normalizeEntryId(config.entries.name);
  if (nameEntry && ENTRY_ID_PATTERN.test(nameEntry) && payload.name) {
    body.append(nameEntry, payload.name);
  }

  const emailEntry = normalizeEntryId(config.entries.email);
  if (emailEntry && ENTRY_ID_PATTERN.test(emailEntry) && payload.email) {
    body.append(emailEntry, payload.email);
  }

  try {
    // Google Forms does not return CORS headers, so no-cors submits the
    // application/x-www-form-urlencoded payload as an opaque response.
    await fetch(resolved.url, {
      method: 'POST',
      mode: 'no-cors',
      body,
    });

    return { success: true, mode: 'google_form' };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Network request failed.';
    console.error('Error submitting feedback to Google Form:', err);
    return {
      success: true,
      mode: 'local_backup',
      reason: 'network_error',
      error: message,
    };
  }
}
