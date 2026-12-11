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

/** Longest car name, make and model (checks `vehicles_name_length`, `_make_length`, `_model_length`). */
export const VEHICLE_TEXT_MAX_LENGTH = 50;

/** Longest number plate (check `vehicles_plate_length`). */
export const VEHICLE_PLATE_MAX_LENGTH = 20;

/** Earliest year of manufacture (check `vehicles_year_range`); the latest is next year. */
export const VEHICLE_YEAR_MIN = 1900;

/** Highest odometer reading the forms accept, in km (7 digits, like a real odometer). */
export const ODOMETER_MAX_KM = 9_999_999;
