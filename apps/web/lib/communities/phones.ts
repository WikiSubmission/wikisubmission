import {
  AsYouType,
  type CountryCode,
  getCountryCallingCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
} from "libphonenumber-js";

/** A community's country (Google's two letters) as a country a number can be read in. */
export const phoneCountry = (country: string | null | undefined): CountryCode | undefined => {
  const code = country?.trim().toUpperCase();
  return code && isSupportedCountry(code) ? code : undefined;
};

/** What a phone field starts with: the country's calling code, "+1 ", or nothing. */
export const phoneStart = (country: CountryCode | undefined): string =>
  country ? `+${getCountryCallingCode(country)} ` : "";

/**
 * A number as it is typed, formatted as it goes: "+1 801 850 3875", or "(801) 850-3875" typed
 * without the code in the United States. Read in the country where no code is typed.
 */
export const phoneTyping = (raw: string, country: CountryCode | undefined): string =>
  new AsYouType(country).input(raw);

/**
 * A number as it is kept: international, with its country code, "+1 801 850 3875"; the code is
 * the country's where none was typed. Null where it is no number.
 */
export const phoneKept = (raw: string, country: CountryCode | undefined): string | null => {
  const n = parsePhoneNumberFromString(raw, country);
  return n?.isValid() ? n.formatInternational() : null;
};

/**
 * A stored number as it is read: international, "+1 408 422 4279", as a number typed in the editor
 * is kept. A number stored as bare digits ("+14084224279") is spaced the same way; one that is no
 * number is shown as it was written.
 */
export const phoneShown = (raw: string): string =>
  parsePhoneNumberFromString(raw)?.formatInternational() ?? raw;
