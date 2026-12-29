import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const json = async (name) =>
  JSON.parse(await readFile("reports/" + name + ".json", "utf8"));
const { samples, browser, memory } = await json("samples"),
  ops = await json("operations"),
  audit = await json("audit"),
  retention = await json("retention");
const format = (v, n = 2) =>
  v.toLocaleString("fr-FR", { maximumFractionDigits: n });
const delta = (a, b) =>
  a
    ? format(Math.abs(b / a - 1) < 0.0005 ? 0 : (b / a - 1) * 100, 1) + " %"
    : "–";
const lines = [];
const add = (...s) => lines.push(...s);
function stats(values) {
  const v = values.sort((a, b) => a - b);
  if (v.length !== 30) throw Error("Expected 30 measurements, got " + v.length);
  return [(v[14] + v[15]) / 2, v[28], v[22] - v[7]];
}
const regressions = [];
function row(label, read) {
  const [a, b] = ["stable", "next"].map((n) => stats(read(n)));
  if (b[0] > a[0] * 1.1)
    regressions.push(label + " (" + delta(a[0], b[0]) + ")");
  const show = (v) => v.map((x) => format(x, 4)).join(" / ");
  add(
    "| " +
      label +
      " | " +
      show(a) +
      " | " +
      show(b) +
      " | " +
      delta(a[0], b[0]) +
      " |",
  );
}
add(
  "# AutoMark 0.1.0 et AutoMark Next",
  "",
  "Mesures locales sous Chromium " +
    browser +
    " avec Node.js " +
    process.version +
    ". Les écarts sont calculés par rapport à la version stable. Une durée plus basse est préférable. Les deux moteurs exécutent les mêmes actions et les mêmes contrôles de résultat.",
  "",
  "[Benchmark Next, Vue et React](bench-vs-vue-react.md) · [Première réécriture avant les révisions de structure et Trusted Types](initial/bilan.md)",
  "",
  "## Code livré",
  "",
  "| Indicateur | Stable | Next | Écart |",
  "|---|---:|---:|---:|",
);
for (const [key, label] of Object.entries({
  lines: "Lignes physiques",
  active: "Lignes avec jetons de code",
  functions: "Fonctions",
  complexity: "Complexité cyclomatique estimée, cumulée",
  dynamic: "Appels directs à eval ou Function",
  raw: "Script brut (octets)",
  min: "Minifié (octets)",
  gzip: "Minifié puis gzip (octets)",
  brotli: "Minifié puis Brotli (octets)",
})) {
  const a = audit.stable[key],
    b = audit.next[key];
  add(
    "| " +
      label +
      " | " +
      format(a) +
      " | " +
      format(b) +
      " | " +
      delta(a, b) +
      " |",
  );
}
add(
  "",
  "Sources du cœur uniquement, hors prototypes, tests et exemples. Les lignes avec jetons excluent les commentaires seuls et les lignes vides. Le calcul Acorn additionne les fonctions, les modules et les décisions (branches, boucles, cas, opérations logiques et catch). Il dépend aussi de la taille du projet. Les scripts navigateur sont minifiés avec les mêmes paramètres esbuild puis compressés avec Node. Le comparatif avec Vue et React mesure directement le fichier distribué, dont la minification pendant le regroupement produit une taille légèrement différente. Les deux cœurs ont zéro dépendance npm obligatoire au rendu de base.",
  "",
  "## Temps en millisecondes",
  "",
  "Chaque cellule donne la **médiane / p95 / écart interquartile** sur 30 mesures après trois échauffements, en alternant le premier moteur. Le p95 est la 29ᵉ valeur triée. Le chronomètre mesure le travail JavaScript et DOM, sans attendre la peinture. La machine exécutait aussi des tests navigateur. Les temps absolus et les faibles écarts doivent être confirmés au repos.",
  "",
  "| Opération | Stable | Next | Écart médian |",
  "|---|---:|---:|---:|",
);
for (const [key, label] of Object.entries({
  mount: "Montage",
  local: "Compteur",
  global: "Tous les textes",
  destroy: "Destruction",
}))
  for (const size of [10, 50, 100, 200, 500, 1000, 5000])
    row(label + " · " + size, (n) =>
      samples.filter((x) => x.name === n && x.size === size).map((x) => x[key]),
    );
for (const [k, label] of Object.entries({
  load: "Réexécution du script",
  add: "Ajout de 10 lignes",
  remove: "Retrait de 10 lignes",
  reverse: "Inversion",
  swap: "Permutation adjacente",
  batch: "100 mutations groupées",
  route: "Transition Page.js",
}))
  row(label, (n) =>
    ops.filter((x) => x.engine === n && k in x).map((x) => x[k]),
  );
add(
  "",
  "Le scénario principal reprend le tableau de bord avec dataActions. La création des objets est hors chronomètre. Le compteur est une moyenne de 20 clics par échantillon. Le test de listes réutilise le scénario de profilage du dépôt avec 100 lignes et valide l’identité des nœuds. La réexécution du script utilise une source déjà en mémoire, sans réseau ni démarrage à froid. Les routes alternent entre deux vues simples, deux transitions par échantillon.",
  "",
  "### Régressions dépassant 10 %",
  "",
  regressions.join(" · ") || "Aucune dans cette série.",
  "",
  "Pour le compteur, la copie gelée, la validation des changements et la file d’effets ont un coût fixe. L’écart se mesure ici en fractions de milliseconde et ne démontre pas une cause unique. Sur la mise à jour globale, Next partage un abonnement par propriété simple et modifie les nœuds texte existants. Le profil initial avant cette optimisation est conservé séparément.",
  "",
  "## Mémoire",
  "",
  "| Mesure en octets après GC | Stable | Next |",
  "|---|---:|---:|",
);
for (const [label, fn] of [
  [
    "Vue de 500 lignes, supplément de tas",
    (n) => memory[n].mounted - memory[n].before,
  ],
  [
    "Après destruction, écart au départ",
    (n) => memory[n].after - memory[n].before,
  ],
  [
    "100 cycles de 100 lignes, écart au départ",
    (n) => retention[n].at(-1).usedSize - retention[n][0].usedSize,
  ],
]) {
  add(
    "| " +
      label +
      " | " +
      format(fn("stable")) +
      " | " +
      format(fn("next")) +
      " |",
  );
}
add(
  "",
  "Le premier relevé suit les mesures de vitesse. Le test prolongé utilise une page distincte par moteur, cinq cycles de chauffe et un ramasse-miettes forcé tous les dix cycles. Les différences incluent les caches du navigateur et du compilateur. Une valeur négative reflète du bruit de mesure. Ces relevés ne prouvent pas l’absence de fuite. Voir [les compteurs DOM et écouteurs](retention.json).",
  "",
  "## Contrôles défensifs",
  "",
  "| Résultat attendu | Stable | Next |",
  "|---|---|---|",
);
for (const [key, label] of Object.entries({
  text: "Texte balisé affiché littéralement",
  url: "URL de données écartée du lien",
  markup: "Balise iframe écartée et gras conservé",
  csp: "Expression arithmétique sous CSP sans unsafe-eval",
  event: "Clic fonctionnel (contrôle témoin)",
}))
  add(
    "| " +
      label +
      " | " +
      ["stable", "next"]
        .map((n) => (audit[n].protections[key] ? "Oui" : "Non"))
        .join(" | ") +
      " |",
  );
add(
  "",
  "La CSP est fournie par en-tête HTTP et le code de test est chargé depuis la même origine. Ces résultats portent sur les cas décrits. Ils ne constituent pas une certification. La couverture V8 des fonctions dans le seul scénario de contrôle DOM est de " +
    format(audit.stable.smokeCoverage * 100, 1) +
    " % et " +
    format(audit.next.smokeCoverage * 100, 1) +
    " % respectivement. Cette métrique ne couvre pas toute la suite.",
  "",
  "## Tests et traçabilité",
  "",
);
const dashboard = await json("dashboard").catch(() => null);
if (dashboard) {
  add(
    "### Benchmark historique à 500 lignes",
    "",
    "Le script original du tableau de bord mesure les mutations observées dans une page complète. Il exécute deux séries de quinze mesures après échauffement pour chaque type de clic. Seuls deux montages sont disponibles ici. Utiliser la série principale de trente montages pour comparer les temps de création.",
    "",
    "| Moteur | Montage médian (ms) | Compteur p50 / p95 (ms) | Catalogue p50 / p95 (ms) |",
    "|---|---:|---:|---:|",
  );
  for (const item of dashboard.summary.slice(0, 2)) {
    add(
      "| " +
        (item.name === "automark-before" ? "Stable" : "Next") +
        " | " +
        format(item.mountP50) +
        " | " +
        format(item.localP50) +
        " / " +
        format(item.localP95) +
        " | " +
        format(item.catalogP50) +
        " / " +
        format(item.catalogP95) +
        " |",
    );
  }
  add(
    "",
    "La variabilité de la machine limite les conclusions sur ces valeurs extrêmes. [Résultats du banc historique](dashboard.json).",
    "",
  );
}
const follow = await json("counter");
add(
  "### Contre-mesure du compteur",
  "",
  "Une vue reste montée par taille et par moteur. Les pages sont distinctes. Chaque échantillon mesure la moyenne de 200 clics et contrôle le total. Cette série reprend trois volumes de la première étude. Les actions de données ne passent pas par describe. Le test de framesVersion est détaillé dans le comparatif séparé. [Données brutes](counter.json).",
  "",
  "| Opération | Stable | Next | Écart médian |",
  "|---|---:|---:|---:|",
);
for (const size of [100, 1000, 5000])
  row("Compteur de longue durée · " + size, (n) =>
    follow.filter((x) => x.name === n && x.size === size).map((x) => x.ms),
  );
add("", "### Couverture et suites fonctionnelles", "");
if (
  (await readFile("reports/boundaries.log", "utf8").catch(() => "")).includes(
    "rollback OK",
  )
)
  add(
    "Le [contrôle Trusted Types](boundaries.log) vérifie le HTML approuvé, le filtrage, le rejet des chaînes et le nettoyage du montage.",
    "",
  );
const dist = await readFile("reports/distributions.log", "utf8").catch(
  () => "",
);
if (dist.match(/ OK/g)?.length === 3)
  add(
    "Les [trois distributions](distributions.log) ont réussi le contrôle de montage, mise à jour et destruction sous CSP.",
    "",
  );

for (const name of ["stable", "next"]) {
  const coverage = await json("coverage-" + name).catch(() => null);
  if (coverage?.total)
    add(
      "- " +
        name +
        " — " +
        coverage.hit +
        " fonctions exécutées sur " +
        coverage.total +
        " (" +
        format((100 * coverage.hit) / coverage.total, 1) +
        " %) sur la suite complète des exemples Chromium.",
    );
}
add(
  "",
  "La couverture complète regroupe les plages de fonctions signalées par V8 pour le script du moteur, en fusionnant les navigations. Les fonctions anonymes et les enveloppes du bundle comptent. La couverture des branches n’est pas mesurée.",
  "",
);
for (const file of [
  "stable-chromium",
  "candidate-chromium",
  "stable-firefox",
  "candidate-firefox",
  "stable-webkit",
  "candidate-webkit",
  "unit",
  "router",
  "experimental",
]) {
  const text = await readFile("reports/" + file + ".log", "utf8").catch(
    () => "",
  );
  const pass = text.match(/# pass (\d+)/)?.[1],
    total = text.match(/# tests (\d+)/)?.[1];
  if (total) add("- [" + file + "](" + file + ".log) — " + pass + "/" + total);
}
add(
  "",
  "Les distributions comparées sont identifiées par leur empreinte SHA-256.",
  "",
);
for (const file of ["../res/AutoMark.js", "dist/AutoMark.js"])
  add(
    "- " +
      file +
      " — " +
      createHash("sha256")
        .update(await readFile(file))
        .digest("hex"),
  );
add(
  "",
  "[Mesures principales](samples.json) · [Opérations complémentaires](operations.json) · [Audit](audit.json) · [État avant optimisation](pre-optimization.json)",
);
await writeFile("reports/bilan.md", lines.join("\n") + "\n");
