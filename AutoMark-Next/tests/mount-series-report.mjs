import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const read = async (name) =>
  JSON.parse(await readFile("reports/" + name + ".json", "utf8"));
const { browser, hashes, series } = await read("montage-series");
const digest = createHash("sha256")
  .update(await readFile("dist/AutoMark.min.js"))
  .digest("hex");
assert.equal(hashes.current, digest);
assert.equal(series.length, 6);
const median = (values) => {
  const v = values.toSorted((a, b) => a - b);
  return (v[Math.floor((v.length - 1) / 2)] + v[Math.floor(v.length / 2)]) / 2;
};
const n = (value) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const names = ["initial", "previous", "current"];
const values = (runs, name) =>
  runs.map((row) => row.find((x) => x.name === name).ms);
const ratio = (runs, base) =>
  median(
    runs.map(
      (row) =>
        row.find((x) => x.name === "current").ms /
        row.find((x) => x.name === base).ms,
    ),
  );
const lines = [
  "# Montage de 5 000 lignes sur plusieurs séries",
  "",
  "Chromium " +
    browser +
    ". Les trois scripts minifiés montent la même liste avec interpolation simple. La colonne initiale précède les optimisations du montage. La colonne précédente correspond à la distribution livrée avant cette campagne. Chaque configuration démarre sur une nouvelle page. Six passages de chauffe précèdent douze passages enregistrés, avec deux occurrences de chaque permutation.",
  "",
  "En appels séparés, chaque montage et son démontage occupent un appel distinct au navigateur. En appel groupé, les trois montages et démontages se succèdent dans la même tâche. Le montage exclut la construction de la configuration, la validation, le démontage et la peinture.",
  "",
  "| Série | Appels | Initial (ms) | Précédent (ms) | Actuel (ms) | Actuel / précédent, écart médian par passage |",
  "|---:|---|---:|---:|---:|---:|",
];
for (const s of series) {
  assert.equal(s.runs.length, 12);
  lines.push(
    "| " +
      s.series +
      " | " +
      s.mode +
      " | " +
      names.map((name) => n(median(values(s.runs, name)))).join(" | ") +
      " | " +
      n(100 * (ratio(s.runs, "previous") - 1)) +
      " % |",
  );
}
const wins = series.filter(
  (s) => median(values(s.runs, "current")) < median(values(s.runs, "previous")),
).length;
lines.push(
  "",
  "Le candidat monte plus vite en médiane que la révision précédente dans " +
    wins +
    " configurations sur " +
    series.length +
    ".",
  "",
);
lines.push(
  "",
  "## Effet de la position",
  "",
  "| Appels | Distribution | Première (ms) | Deuxième (ms) | Troisième (ms) |",
  "|---|---|---:|---:|---:|",
);
for (const mode of ["shared", "separate"]) {
  const runs = series.filter((s) => s.mode === mode).flatMap((s) => s.runs);
  for (const name of names)
    lines.push(
      "| " +
        mode +
        " | " +
        name +
        " | " +
        [0, 1, 2]
          .map((p) =>
            n(
              median(
                runs
                  .filter((row) => row[p].name === name)
                  .map((row) => row[p].ms),
              ),
            ),
          )
          .join(" | ") +
        " |",
    );
}
lines.push("", "## Diagnostic des anciennes mesures", "");
const old = await read("montage");
const a = old.runs.find((x) => x.size === 5000 && !x.complex);
const pairs = await read("montage-paires");
for (const [label, rows] of [
  [
    "Appels séparés",
    a.before.map((before, i) => ({ before, after: a.after[i] })),
  ],
  ["Appel groupé", pairs],
]) {
  const split = [0, 1].map((p) =>
    median(rows.filter((_, i) => i % 2 === p).map((x) => x.after / x.before)),
  );
  lines.push(
    "- " +
      label +
      " — écart médian par paire de " +
      n((split[0] - 1) * 100) +
      " % quand le candidat passe en premier et " +
      n((split[1] - 1) * 100) +
      " % quand il passe en second.",
  );
}
lines.push(
  "",
  "Les anciennes campagnes différaient aussi par l’échauffement et la charge du poste. Le tableau contrôlé isole le regroupement des appels et équilibre l’ordre. Les traces complémentaires ci-dessous testent le rôle des pauses du ramasse-miettes.",
  "",
  "Pour reproduire la matrice, exécuter `npm run build`, configurer Chromium avec `source env.sh`, puis lancer `node tests/mount-series.mjs` et `node tests/mount-series-report.mjs`. Les deux scripts de référence sont dans `benchmark/mount-baselines`.",
  "",
  "[Passages individuels et empreintes](montage-series.json) · [Lanceur](../tests/mount-series.mjs)",
);
const trace = await read("montage-gc").catch(() => null);
if (trace) {
  lines.push(
    "",
    "## Ramasse-miettes pendant le montage",
    "",
    "| Appels | Distribution | Montage p50 (ms) | p50 après retrait des pauses observées (ms) | Pause maximale (ms) |",
    "|---|---|---:|---:|---:|",
  );
  for (const mode of ["shared", "separate"])
    for (const name of ["previous", "current"]) {
      const samples = trace.filter(
        (r) => r.mode === mode && r.mount.startsWith(name + "-"),
      );
      lines.push(
        "| " +
          mode +
          " | " +
          name +
          " | " +
          n(median(samples.map((r) => r.ms))) +
          " | " +
          n(median(samples.map((r) => r.ms - r.gc))) +
          " | " +
          n(Math.max(...samples.map((r) => r.gc))) +
          " |",
      );
    }
  lines.push(
    "",
    "La trace supplémentaire couvre douze montages par distribution et protocole. Elle soustrait les événements MinorGC et MajorGC qui recoupent chaque montage sur le thread principal. Les longues pauses existent et affectent certains échantillons. Une fois ces pauses retirées, l’écart entre protocoles persiste. La mise en file des tâches, la compilation et le travail hors du thread mesuré ne sont pas isolés par ce contrôle.",
    "",
    "[Traces résumées](montage-gc.json) · [Lanceur des traces](../tests/mount-gc.mjs)",
  );
}
const alloc = await read("montage-series-allocations").catch(() => null);
if (alloc) {
  lines.push("", "## Allocations JavaScript à 5 000 lignes", "");
  const before = median(
    alloc.find((r) => r.size === 5000 && r.name === "before").samples,
  );
  const after = median(
    alloc.find((r) => r.size === 5000 && r.name === "after").samples,
  );
  lines.push(
    "Cinq montages par distribution. L’échantillonnage V8 à 1 Kio estime une médiane de " +
      n(before / 1048576) +
      " Mio pour la révision précédente et " +
      n(after / 1048576) +
      " Mio pour le candidat (" +
      n((after / before - 1) * 100) +
      " %). La mémoire native du DOM est hors mesure.",
    "",
    "[Allocations échantillonnées](montage-series-allocations.json)",
  );
}
await writeFile("reports/montage-series.md", lines.join("\n") + "\n");
