export const CIN_REGEX = /^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$/;
export const LLPIN_REGEX = /^[A-Z]{3}-[0-9]{4}$/;
export const LISTING_STATUS = { L: 'Listed', U: 'Unlisted' } as const;
export const DEFAULT_MAX_IDENTIFIERS = 5_000;
export const DEFAULT_MAX_CHARACTERS = 1_000_000;
