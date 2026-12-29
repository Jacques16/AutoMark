import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
const read = async (name) =>
  JSON.parse(await readFile("reports/" + name + ".json", "utf8"));
const { browser, runs, phases } = await read("montage");
const allocations = await read("montage-allocations");
const median = (values) => {
  const sorted = values.toSorted((a, b) => a - b);
  return (
    (sorted[Math.floor((sorted.length - 1) / 2)] +
      sorted[Math.floor(sorted.length / 2)]) /
    2
  );
};
const n = (value) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const type = (complex) =>
  complex ? "Expression arithmétique" : "Interpolation simple";
const lines = [
  "# Profil du montage AutoMark Next",
  "",
  "Chromium " +
    browser +
    ". Les deux distributions minifiées exécutent la même vue et le même nombre de lignes. Le chronomètre inclut la construction DOM synchrone et exclut la préparation des frames, la peinture et le démontage.",
  "",
  "## Montage sans instrumentation",
  "",
  "| Lignes | Liaison | Avant p50 / p95 (ms) | Après p50 / p95 (ms) | Écart médian | Tas retenu avant / après (Kio) |",
  "|---:|---|---:|---:|---:|---:|",
];
for (const { size, complex, before, after, heap } of runs) {
  const show = (samples) =>
    n(median(samples)) + " / " + n(samples.toSorted((a, b) => a - b)[28]);
  lines.push(
    `| ${size} | ${type(complex)} | ${show(before)} | ${show(after)} | ${n(100 * (median(after) / median(before) - 1))} % | ${n(heap.before / 1024)} / ${n(heap.after / 1024)} |`,
  );
}
lines.push(
  "",
  "30 montages par distribution après quatre échauffements, en alternant leur ordre. Le tas retenu représente le supplément mesuré après collecte sur un montage par cas.",
  "",
  "## Phases instrumentées",
  "",
  "| Version | Lignes | Liaison | Description | Compilation | Abonnements | Création des éléments | Insertion |",
  "|---|---:|---|---:|---:|---:|---:|---:|",
);
for (const { name, size, complex, samples } of phases) {
  const values = [
    "describe",
    "compile",
    "subscriptions",
    "create",
    "insert",
  ].map((k) => n(median(samples.map((s) => s[k] ?? 0))));
  lines.push(
    `| ${name} | ${size} | ${type(complex)} | ${values.join(" | ")} |`,
  );
}
lines.push(
  "",
  "Médianes de 15 montages instrumentés, en millisecondes. Le coût des abonnements inclut leur première évaluation et l’écriture texte associée. La création mesure createElement et l’insertion mesure appendChild, y compris dans un parent détaché. Une valeur de 0 correspond à un chemin absent ou à un coût sous la résolution du chronomètre. Ces lignes n’incluent pas tout le travail de montage. L’instrumentation ajoute du coût aux opérations courtes.",
  "",
  "## Allocations JavaScript échantillonnées",
  "",
  "| Version | Lignes | Kio alloués (médiane) |",
  "|---|---:|---:|",
);
for (const { name, size, samples } of allocations)
  lines.push(`| ${name} | ${size} | ${n(median(samples) / 1024)} |`);
lines.push(
  "",
  "Cinq montages avec interpolation simple, échantillonnage V8 à 1 Kio. Les chiffres sont des estimations du tas JavaScript, distinctes de la mémoire native des nœuds DOM.",
  "",
  "[Échantillons de temps](montage.json) · [Échantillons d’allocations](montage-allocations.json)",
);
const pairs = await read("montage-paires").catch(() => null);
if (pairs) {
  const before = median(pairs.map((pair) => pair.before));
  const after = median(pairs.map((pair) => pair.after));
  lines.push(
    "",
    "## Contre-mesure à 5 000 lignes",
    "",
    "La première série de montages isolés donne une médiane défavorable pour l’interpolation simple à ce volume. La contre-mesure alterne les deux distributions dans la même tâche Chromium, après six paires de chauffe. Sur " +
      pairs.length +
      " paires, la médiane passe de " +
      n(before) +
      " à " +
      n(after) +
      " ms (" +
      n(100 * (after / before - 1)) +
      " %). Le sens de l’écart dépend du protocole. Les mesures ne suffisent donc pas à conclure à un gain général de temps sur ce cas.",
    "",
    "[Données de la contre-mesure](montage-paires.json)",
  );
}
lines.push(
  "",
  "## Reproduction",
  "",
  "Depuis AutoMark Next, conserver les sources et le script minifié de référence dans `.worklogs/mount-before`. Construire le candidat avec `npm run build`, puis exécuter `node tests/mount-profile.mjs`, `node tests/mount-allocations.mjs` et `node tests/mount-report.mjs`.",
  "",
);
for (const [label, path] of [
  ["Avant", ".worklogs/mount-before/AutoMark.min.js"],
  ["Après", "dist/AutoMark.min.js"],
]) {
  const digest = createHash("sha256")
    .update(await readFile(path))
    .digest("hex");
  lines.push("- " + label + " — `" + digest + "`");
}
await writeFile("reports/montage.md", lines.join("\n") + "\n");
