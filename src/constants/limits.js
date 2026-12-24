/** Business numbers and limits. Database limits are repeated here so forms can check them early. */

/** Digits in the emailed sign-in code (Supabase `otp_length`). */
export const SIGN_IN_CODE_LENGTH = 6;

/** Seconds before another code can be sent (Supabase allows one email per address per minute). */
export const SIGN_IN_CODE_RESEND_SECONDS = 60;

/** Shortest family and member name (checks `families_name_length`, `family_members_display_name_length`). */
export const NAME_MIN_LENGTH = 2;

/** Longest family name (check `families_name_length`). */
export const FAMILY_NAME_MAX_LENGTH = 20;

/** Longest member name (check `family_members_display_name_length`). */
export const DISPLAY_NAME_MAX_LENGTH = 16;

/** Hours an invite link works (`create_invite()`, check `invites_expires_within_1_day`). */
export const INVITE_LIFETIME_HOURS = 24;

/**
 * Hours after adding an entry during which its author may still change it; the admin may always
 * (`can_change_expense()`, #39). The database decides; the app only hides what it would refuse.
 */
export const EXPENSE_CHANGE_HOURS = 24;

/** Longest car name, make and model (checks `vehicles_name_length`, `_make_length`, `_model_length`). */
export const VEHICLE_TEXT_MAX_LENGTH = 50;

/** Longest number plate (check `vehicles_plate_length`). */
export const VEHICLE_PLATE_MAX_LENGTH = 20;

/** Earliest year of manufacture (check `vehicles_year_range`); the latest is next year. */
export const VEHICLE_YEAR_MIN = 1900;

/** Highest odometer reading the forms accept, in km (7 digits, like a real odometer). */
export const ODOMETER_MAX_KM = 9_999_999;

/** Highest total of one expense the form accepts, in minor units (999 999.99 in major units): catches typos. */
export const EXPENSE_AMOUNT_MAX_MINOR = 99_999_999;

/** Most fuel one entry can hold, in its unit (l, m³, kWh): more than any car tank, catches typos. */
export const FUEL_QUANTITY_MAX = 999.99;

/** Digits after the point in a fuel quantity (`expenses.quantity` is numeric(7, 2)). */
export const FUEL_QUANTITY_FRACTION_DIGITS = 2;

/** Highest pump price per unit the form accepts, in minor units (999.99 in major units). */
export const FUEL_PRICE_PER_UNIT_MAX_MINOR = 99_999;

/** Longest expense description (check `expenses_description_length`). */
export const EXPENSE_DESCRIPTION_MAX_LENGTH = 500;

/** Distance since the previous entry above which saving asks "Is that right?", in km. */
export const ODOMETER_JUMP_CONFIRM_KM = 2_000;

/** Expenses the history list loads at a time ("Show more" loads the next ones). */
export const EXPENSE_HISTORY_PAGE_SIZE = 10;

/** Newest expenses the home screen shows; the rest is on the Expenses tab. */
export const HOME_LATEST_EXPENSES = 3;

/** Length of the default history period "Last N days", today included. */
export const HISTORY_RECENT_DAYS = 30;

/** Most photos one expense can have (trigger `expense_photos_limit`). */
export const EXPENSE_PHOTOS_MAX = 20;

/** Largest photo file, in bytes, after shrinking (bucket limit, check `expense_photos_size_bytes_range`). */
export const PHOTO_MAX_BYTES = 1_048_576;

/** Longest side of a stored photo, in pixels: receipt text stays sharp at about 200 KB. */
export const PHOTO_MAX_SIDE_PX = 2000;

/** Minutes the password screen waits after too many wrong tries (`check_access_password()`). */
export const ACCESS_PASSWORD_LOCK_MINUTES = 15;

/** Longest date reminder, in months (check `expenses_remind_after_months_range`). */
export const REMINDER_MONTHS_MAX = 120;

/** Longest distance reminder, in km (check `expenses_remind_after_km_range`). */
export const REMINDER_KM_MAX = 500_000;

/** Choices for how many days before the date a reminder shows (check `families_reminder_lead_days_allowed`). */
export const REMINDER_LEAD_DAYS_OPTIONS = Object.freeze([2, 7, 14, 30]);

/** Choices for how many km before the mileage a reminder shows (check `families_reminder_lead_km_allowed`). */
export const REMINDER_LEAD_KM_OPTIONS = Object.freeze([50, 100, 250, 500]);
