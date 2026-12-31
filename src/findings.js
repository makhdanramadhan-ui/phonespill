const DOMAIN_SUFFIX = /(\.(co|com|net|org|or|go|ac))?\.[a-z]{2,}$/;
const STEALER_DASHBOARD = "https://haveibeenpwned.com/Dashboard";

function compact(name) {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function slugOf(name) {
  return compact(name.toLowerCase().trim().replace(DOMAIN_SUFFIX, ""));
}

function indexCatalogue(catalogue) {
  const index = new Map();
  for (const breach of catalogue) {
    for (const slug of new Set([slugOf(breach.Name), slugOf(breach.Domain)])) {
      if (slug) index.set(slug, [...(index.get(slug) ?? []), breach]);
    }
  }
  return index;
}

function linkFor(url, breach, isStealerLog) {
  if (isStealerLog) return STEALER_DASHBOARD;
  return breach ? `https://haveibeenpwned.com/Breach/${encodeURIComponent(breach.Name)}` : (url ?? null);
}

function morePrecise(a, b) {
  return (b?.length ?? 0) > (a?.length ?? 0) ? b : a;
}

function byCertaintyThenDate(a, b) {
  return b.certain - a.certain || (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.name.localeCompare(b.name);
}

export function mergeFindings(hits, catalogue) {
  const index = indexCatalogue(catalogue);
  const findings = new Map();
  const hidden = new Set();

  for (const { name, date, dataClasses, certain, url } of hits) {
    const slug = slugOf(name);
    const year = date?.slice(0, 4);
    const candidates = index.get(slug) ?? index.get(compact(name)) ?? [];
    const sameYear = candidates.filter((breach) => breach.BreachDate.startsWith(year ?? "none"));
    const known = sameYear.length === 1 ? sameYear[0] : null;
    if (candidates.some((breach) => breach.IsSensitive)) {
      hidden.add(slug);
      continue;
    }

    const isStealerLog = Boolean(known?.IsStealerLog) || /stealer/i.test(name);
    const key = `${slug || name}|${year ?? ""}`;
    const previous = findings.get(key);
    findings.set(key, {
      name: previous?.name ?? name,
      date: morePrecise(previous?.date ?? null, date),
      url: previous?.url ?? linkFor(url, known, isStealerLog),
      isStealerLog,
      certain: previous?.certain || certain,
      dataClasses: [...new Set([...(previous?.dataClasses ?? []), ...dataClasses, ...(known?.DataClasses ?? [])])],
    });
  }

  return { findings: [...findings.values()].sort(byCertaintyThenDate), hiddenCount: hidden.size };
}
