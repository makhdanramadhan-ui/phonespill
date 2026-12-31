import { createParticles } from "./particles.js";

const TAGS = { Passwords: "password", "Phone numbers": "phone number" };

const MIN_SCAN_MS = 2600;
const PLACEHOLDER = "+1 202 555 0143";
const COUNTRY_KEY = "phonespill.country";

const form = document.querySelector("form");
const button = form.querySelector("button");
const phoneCheck = createCheck("#phone-check", PLACEHOLDER);
const emailCheck = createCheck("#email-check", "");

function createCheck(selector, initialText) {
  const article = document.querySelector(selector);
  return {
    article,
    output: article.querySelector("[role=status]"),
    particles: createParticles(article.querySelector("canvas"), initialText),
  };
}

function element(tag, properties, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

function externalLink(href, textContent) {
  return element("a", { href, target: "_blank", rel: "noreferrer", textContent });
}

function formatDate(date) {
  const [year, month, day] = date.split("-").map(Number);
  if (!month) return String(year);
  const options = { year: "numeric", month: "short", ...(day && { day: "numeric" }) };
  return new Date(year, month - 1, day || 1).toLocaleDateString("en-US", options);
}

function describe({ findings, hiddenCount, incomplete }) {
  const [first] = findings;
  if (first) {
    const since = first.date ? `since ${formatDate(first.date)}` : "";
    return { state: "found", answer: first.certain ? "Found" : "Possibly found", detail: since };
  }
  if (hiddenCount > 0) return { state: "found", answer: "Found", detail: "on a sensitive site" };
  if (incomplete) return { state: "failed", answer: "Check failed", detail: "try again" };
  return { state: "clear", answer: "Not found", detail: "" };
}

function leakRow({ name, date, url, certain, dataClasses }, ownClass) {
  const tags = Object.keys(TAGS)
    .filter((dataClass) => dataClass !== ownClass && dataClasses.includes(dataClass))
    .map((dataClass) => TAGS[dataClass]);
  if (!certain) tags.unshift("possible");
  return element(
    "li",
    {},
    url ? externalLink(url, name) : element("strong", { textContent: name }),
    element("span", { textContent: tags.join(", ") }),
    element("time", { textContent: date ? formatDate(date) : "" }),
  );
}

function panel(subject, { state, answer, detail }, rows = []) {
  const heading = element("h2", {}, element("strong", { textContent: answer }), ` ${detail}`);
  const section = element("section", { className: state }, element("p", { textContent: subject }), heading);
  if (rows.length > 0) section.append(element("ul", {}, ...rows));
  return section;
}

function resultPanel(subject, result, ownClass) {
  const section = panel(subject, describe(result), result.findings.map((finding) => leakRow(finding, ownClass)));
  const stealerLog = result.findings.find((finding) => finding.isStealerLog);
  if (stealerLog) {
    const link = externalLink(stealerLog.url, "See which logins were stolen");
    link.className = "action";
    section.append(link);
  }
  return section;
}

function displayNumber(input) {
  const number = input.replace(/[^\d+() -]/g, "").trim();
  const isUnformatted = /^\d+$/.test(number);
  return (isUnformatted ? number.replace(/(\d{4})(?=\d)/g, "$1 ") : number) || PLACEHOLDER;
}

function preferredCountry() {
  return localStorage.getItem(COUNTRY_KEY) ?? new Intl.Locale(navigator.language).region ?? "US";
}

function resetCheck({ article, output, particles }, text, mood) {
  article.hidden = text === "";
  output.replaceChildren();
  particles.show(text, mood);
}

function resetChecks({ phone, email }, mood) {
  resetCheck(phoneCheck, displayNumber(phone), mood);
  resetCheck(emailCheck, email, mood);
}

function showResult({ output, particles }, text, section) {
  output.replaceChildren(section);
  particles.show(text, section.className === "failed" ? "idle" : section.className);
}

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function requestJson(url, options) {
  const response = await fetch(url, options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}

function showError(error) {
  const answer = error instanceof TypeError ? "Server is offline" : error.message;
  phoneCheck.output.replaceChildren(panel("", { state: "failed", answer, detail: "" }));
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = Object.fromEntries(new FormData(form));
  button.disabled = true;
  button.textContent = "Checking";
  resetChecks(input, "scanning");
  try {
    const request = requestJson("/api/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const [{ phone, email }] = await Promise.all([request, delay(MIN_SCAN_MS)]);
    showResult(phoneCheck, displayNumber(input.phone), resultPanel(input.phone, phone, "Phone numbers"));
    if (email) showResult(emailCheck, input.email, resultPanel(input.email, email));
  } catch (error) {
    resetChecks(input, "idle");
    showError(error);
  } finally {
    button.disabled = false;
    button.textContent = "Check";
    phoneCheck.output.scrollIntoView({ block: "nearest" });
  }
});

form.elements.phone.addEventListener("input", (event) => {
  resetCheck(phoneCheck, displayNumber(event.target.value), "idle");
});

form.elements.email.addEventListener("input", (event) => {
  resetCheck(emailCheck, event.target.value, "idle");
});

form.elements.country.addEventListener("change", (event) => {
  localStorage.setItem(COUNTRY_KEY, event.target.value);
});

requestJson("/api/countries")
  .then((countries) => {
    const country = preferredCountry();
    form.elements.country.replaceChildren(
      ...countries.map(({ code, name, callingCode }) =>
        element("option", { value: code, textContent: `${name} +${callingCode}`, selected: code === country }),
      ),
    );
  })
  .catch(showError);
