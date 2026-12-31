import {
  getCountries,
  getCountryCallingCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
} from "libphonenumber-js/max";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class InputError extends Error {}

export function listCountries() {
  const names = new Intl.DisplayNames("en", { type: "region" });
  return getCountries()
    .map((code) => ({ code, name: names.of(code), callingCode: getCountryCallingCode(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export function parsePhone(input, country) {
  if (typeof input !== "string" || !isSupportedCountry(country)) {
    throw new InputError("Enter a phone number and country");
  }
  const parsed = parsePhoneNumberFromString(input, country);
  if (!parsed?.isValid()) {
    throw new InputError("Invalid phone number");
  }
  return {
    internationalDigits: parsed.number.slice(1),
    nationalDigits: parsed.formatNational().replace(/\D/g, ""),
    subscriberDigits: parsed.nationalNumber,
  };
}

export function parseEmail(input) {
  if (input === undefined || input === "") return null;
  if (typeof input !== "string" || input.length > 254 || !EMAIL_PATTERN.test(input.trim())) {
    throw new InputError("Invalid email address");
  }
  return input.trim().toLowerCase();
}
