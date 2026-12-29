import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const read = async (file) =>
  JSON.parse(await readFile("reports/" + file + ".json", "utf8"));
const before = await read("version-before"),
  after = await read("version");
const fmt = (x) => x.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
const lines = [
  "# Méthodes ordinaires et détection automatique des frames",
  "",
  "Le test modifie uniquement un compteur. Pour la méthode ordinaire, aucune option de version n’est fournie. Un getter sur la liste compte les lectures de la structure, y compris celle du montage. Le résultat attendu est une seule lecture dans la nouvelle distribution.",
  "",
  "| Lignes | Variante | Lectures | Médiane (ms) | p95 (ms) |",
  "|---:|---|---:|---:|---:|",
];
for (const { size, run } of after) {
  const initial = before
    .find((x) => x.size === size)
    .run.find((x) => x.kind === "method");
  for (const v of [initial, ...run]) {
    assert.equal(v.ms.length, 30);
    assert.equal(v.reads, v === initial ? 34 : 1);
    const times = v.ms.toSorted((a, b) => a - b);
    lines.push(
      "| " +
        fmt(size) +
        " | " +
        (v === initial
          ? "Méthode avant"
          : {
              method: "Méthode automatique",
              version: "Méthode avec framesVersion",
              action: "dataActions",
            }[v.kind]) +
        " | " +
        v.reads +
        " | " +
        fmt((times[14] + times[15]) / 2) +
        " | " +
        fmt(times[28]) +
        " |",
    );
  }
}
lines.push(
  "",
  "Chaque vue est montée une fois. Trois clics de chauffe puis trente clics chronométrés alternent entre les variantes. Le test vérifie le compteur et le nombre de lignes après chaque clic. Les séries avant et après proviennent de sessions Chromium différentes, avec une charge variable. Le nombre de traversées est un contrôle déterministe. Les durées proches de la résolution du chronomètre doivent être interprétées avec prudence.",
  "",
  "La méthode automatique vérifie les références des éléments des tableaux pour conserver les mutations externes courantes. Elle ne redécrit aucune ligne lorsque la structure est inchangée. Le coût de cette comparaison reste linéaire. Pour les propriétés d’objets modifiées par une référence externe, utiliser this.$refreshFrames() ou écrire via this.frames.",
  "",
  "Le [test fonctionnel](automatic.log) couvre les clics sans changement, les mises à jour mixtes, les réordonnancements, les modèles, les suppressions, la racine, les mutations externes et la destruction avant une microtâche.",
  "",
  "Exécuter `npm run test:automatic` après avoir configuré Chromium. [Série antérieure](version-before.json) · [Série actuelle](version.json) · [Scénario](../tests/version.mjs).",
  "",
  "Empreinte SHA-256 du fichier navigateur minifié testé — " +
    createHash("sha256")
      .update(await readFile("dist/AutoMark.min.js"))
      .digest("hex"),
);
await writeFile("reports/reactivite.md", lines.join("\n") + "\n");
