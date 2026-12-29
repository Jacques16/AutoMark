import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const json = async (name) =>
  JSON.parse(await readFile("reports/" + name + ".json", "utf8"));
const { browser, runs, builds } = await json("frameworks");
const version = await json("version");
const names = { next: "AutoMark Next", vue: "Vue", react: "React + React DOM" };
const fmt = (n, decimals = 2) =>
  n.toLocaleString("fr-FR", { maximumFractionDigits: decimals });
const sort = (values) => [...values].sort((a, b) => a - b);
const median = (values) => {
  const v = sort(values);
  return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2;
};
const quantiles = (v) =>
  fmt(median(v)) + " / " + fmt(sort(v)[Math.ceil(0.95 * v.length) - 1]);
const lines = [];
const add = (...args) => lines.push(...args);
assert.equal(runs.length, 36);
assert.equal(
  builds.next.sha256,
  createHash("sha256")
    .update(await readFile("dist/AutoMark.min.js"))
    .digest("hex"),
);
add(
  "# AutoMark Next, Vue et React sur le même catalogue",
  "",
  "Le tableau de bord affiche deux boutons, un compteur et une liste de produits. Le premier clic modifie un seul texte. Le second change la version affichée sur chaque ligne. Les trois variantes sont exécutées directement aux deux volumes indiqués.",
  "",
  "## Scripts exécutés",
  "",
  "| Distribution | Version | Octets livrés | Octets gzip |",
  "|---|---|---:|---:|",
);
for (const [id, b] of Object.entries(builds))
  add(
    "| " +
      names[id] +
      " | " +
      b.version +
      " | " +
      fmt(b.bytes) +
      " | " +
      fmt(b.gzip) +
      " |",
  );
add(
  "",
  "Les fichiers comparés sont le cœur minifié de Next, Vue global de production avec compilateur et React avec React DOM client en production. Le code applicatif commun est exclu. Le routeur expérimental et Page.js sont absents. Ces distributions ne couvrent pas les mêmes fonctionnalités. Les tailles ne préjugent pas de celles d’une application optimisée par son propre outil de compilation.",
  "",
  "## Temps et mémoire",
  "",
  "Les temps sont en millisecondes. Le montage indique la médiane et les extrêmes sur six ouvertures. Les clics indiquent la médiane et le 95ᵉ percentile sur 30 observations. La dernière colonne donne la médiane du tas JavaScript total de la page en Mio après collecte.",
  "",
);
for (const size of [500, 5000]) {
  add(
    "### " + fmt(size) + " produits",
    "",
    "| Moteur | Montage [min – max] | Compteur p50 / p95 | Catalogue p50 / p95 | Tas JS (Mio) |",
    "|---|---:|---:|---:|---:|",
  );
  const rows = [];
  for (const name of Object.keys(names)) {
    const subset = runs.filter((x) => x.size === size && x.name === name);
    assert.equal(new Set(subset.map((x) => x.round)).size, 6);
    const mounts = subset.map((x) => x.mount),
      local = subset.flatMap((x) => x.local),
      all = subset.flatMap((x) => x.catalog),
      heap = subset.map((x) => x.heap / 1048576);
    assert.equal(local.length, 30);
    assert.equal(all.length, 30);
    rows.push({
      name,
      mount: median(mounts),
      local: median(local),
      catalog: median(all),
      heap: median(heap),
    });
    add(
      "| " +
        names[name] +
        " | " +
        fmt(median(mounts)) +
        " [" +
        fmt(Math.min(...mounts)) +
        " – " +
        fmt(Math.max(...mounts)) +
        "] | " +
        quantiles(local) +
        " | " +
        quantiles(all) +
        " | " +
        fmt(median(heap)) +
        " |",
    );
  }
  const best = (key) =>
    rows
      .filter(
        (x) => Math.abs(x[key] - Math.min(...rows.map((r) => r[key]))) < 0.005,
      )
      .map((x) => names[x.name])
      .join(" et ");
  add(
    "",
    "Médianes les plus basses pour ce volume",
    "",
    ...Object.entries({
      mount: "Montage",
      local: "Compteur",
      catalog: "Catalogue",
      heap: "Tas JavaScript",
    }).map(([k, v]) => "- " + v + " — " + best(k)),
    "",
  );
}
add(
  "## Protocole et portée",
  "",
  "Chromium " +
    browser +
    " piloté par Playwright. Six séries par volume, une nouvelle page par moteur et par série, avec rotation du premier moteur. Les scripts sont locaux et déjà chargés au début de la mesure de montage. Vue compile le template dans le navigateur. React utilise un composant de catalogue mémorisé. Next utilise dataActions sans framesVersion. Les clics sont synthétiques et le chronomètre s’arrête à la mutation DOM attendue, avant la peinture. Toutes les lignes et le compteur sont vérifiés hors chronomètre.",
  "",
  "Après 80 ms de stabilisation, chaque page reçoit deux clics de chauffe puis cinq clics enregistrés par opération. L’ordre des deux opérations alterne. Le tas est relevé après les interactions et un ramasse-miettes forcé via CDP. Il inclut le code et les objets JavaScript de la page, et exclut une partie de la mémoire native du navigateur. Il ne mesure ni la seule surcharge du moteur ni les fuites.",
  "",
  "La machine exécutait également des tests de compatibilité. Les six montages et les trente clics par configuration donnent des indications locales. Les observations provenant d’une même page sont corrélées. Une médiane favorable ne garantit pas les mêmes résultats sur une autre machine, un mobile ou un autre type de vue.",
  "",
  "## Quand éviter une nouvelle traversée des frames",
  "",
  "Ce second essai ne compare que Next. Après trois clics de chauffe, 30 clics par variante modifient un compteur sur une vue déjà montée. Le chronomètre s’arrête au retour de click(). Une propriété observée dans les frames compte les traversées, montage et chauffe inclus.",
  "",
  "| Lignes | Chemin | Lectures | Médiane / p95 (ms) |",
  "|---:|---|---:|---:|",
);
for (const { size, run } of version)
  for (const v of run)
    add(
      "| " +
        fmt(size) +
        " | " +
        {
          method: "Méthode ordinaire",
          version: "Méthode et framesVersion",
          action: "dataActions",
        }[v.kind] +
        " | " +
        v.reads +
        " | " +
        quantiles(v.ms) +
        " |",
    );
add(
  "",
  "La méthode ordinaire conserve la structure et vérifie les références des éléments des tableaux externes. Une révision explicite évite aussi cette vérification. Voir [les mesures avant et après](reactivite.md). Les actions de données évitaient déjà cette traversée. Une mesure à 0,1 ms approche la résolution du chronomètre.",
  "",
  "## Reproduction",
  "",
  "Depuis la racine du projet, installer les dépendances verrouillées avec `npm ci`, sélectionner Chromium puis exécuter `npm run bench:frameworks`. Le script de préparation lit la référence voisine AutoMark. Les résultats précédents sont remplacés.",
  "",
  "[Séries brutes et empreintes SHA-256](frameworks.json) · [Essai des révisions](version.json) · [Scénario partagé](../benchmark/dashboard.js) · [Lanceur](../tests/frameworks.mjs)",
);
await writeFile("reports/bench-vs-vue-react.md", lines.join("\n") + "\n");
