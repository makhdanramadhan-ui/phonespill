import { mergeFindings } from "./findings.js";
import { parseEmail, parsePhone } from "./phone.js";
import { loadCatalogue, searchLeakCheck, searchXposedOrNot } from "./sources.js";

const defaultSources = { loadCatalogue, searchLeakCheck, searchXposedOrNot };

async function runChecks(checks, catalogue) {
  const results = await Promise.allSettled(checks.map(({ search }) => search));
  const hits = results.flatMap(({ value = [] }, index) =>
    value.map((hit) => ({ ...hit, certain: checks[index].certain })),
  );
  return {
    ...mergeFindings(hits, catalogue),
    incomplete: results.some((result) => result.status === "rejected"),
  };
}

function checkPhone(phone, catalogue, sources) {
  const localFormats = new Set([phone.subscriberDigits, phone.nationalDigits]);
  localFormats.delete(phone.internationalDigits);
  const checks = [
    { certain: true, search: sources.searchLeakCheck(phone.internationalDigits) },
    ...[...localFormats].map((digits) => ({ certain: false, search: sources.searchLeakCheck(digits) })),
  ];
  return runChecks(checks, catalogue);
}

function checkEmail(email, catalogue, sources) {
  const checks = [
    { certain: true, search: sources.searchLeakCheck(email) },
    { certain: true, search: sources.searchXposedOrNot(email) },
  ];
  return runChecks(checks, catalogue);
}

export async function lookup({ phone: phoneInput, country, email: emailInput }, sources = defaultSources) {
  const phone = parsePhone(phoneInput, country);
  const email = parseEmail(emailInput);
  const catalogue = await sources.loadCatalogue();
  const [phoneResult, emailResult] = await Promise.all([
    checkPhone(phone, catalogue, sources),
    email && checkEmail(email, catalogue, sources),
  ]);
  return { phone: phoneResult, email: emailResult };
}
