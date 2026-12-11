/** Business numbers and limits. Database limits are repeated here so forms can check them early. */

/** Digits in the emailed sign-in code (Supabase `otp_length`). */
export const SIGN_IN_CODE_LENGTH = 6;

/** Seconds before another code can be sent (Supabase allows one email per address per minute). */
export const SIGN_IN_CODE_RESEND_SECONDS = 60;

/** Longest family name (check `families_name_length`). */
export const FAMILY_NAME_MAX_LENGTH = 100;

/** Longest member name (check `family_members_display_name_length`). */
export const DISPLAY_NAME_MAX_LENGTH = 50;

/** Hours an invite link works (`create_invite()`, check `invites_expires_within_1_day`). */
export const INVITE_LIFETIME_HOURS = 24;
