/**
 * Minimum-evidence thresholds, matching Spotify Wrapped's own pattern
 * (e.g. Top Songs needs >=30 tracks): below these counts a stat is
 * technically true but not meaningful, so the card is omitted entirely
 * rather than shown with a low-confidence label.
 */
export const MIN_TOPICS = 3;
export const MIN_LANGUAGES = 2;
export const MIN_TOTAL_CONVERSATIONS = 3;
export const MIN_ACTIVE_MONTHS = 2;
