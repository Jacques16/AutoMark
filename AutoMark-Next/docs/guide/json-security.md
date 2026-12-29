# Modèle de sécurité du mode JSON

Considérez la réponse du modèle comme une entrée non fiable, y compris lorsqu’elle respecte le schéma. Seuls le conteneur, les règles et les capacités définis par l’application sont de confiance. Passez de préférence le texte brut à `AutoMark.json`. Un objet JavaScript fourni directement doit déjà être une donnée JSON ordinaire sans accesseur, proxy ou comportement exécutable.

## Frontière de confiance

Le module vérifie le document complet avant de créer des éléments. Il construit un plan de rendu avec des noms de balises et de propriétés autorisés. Seules les fonctions d’événement créées et enregistrées par le compilateur peuvent être attachées aux nœuds. Les expressions lisent les données de la vue et les variables locales prévues. Les écritures de texte utilisent `textContent`. L’application doit garder les secrets hors des données, car le document peut afficher toute valeur simple déclarée.

- Les propriétés HTML brut, `$prop:`, les méthodes DOM, `id`, `name`, `dataset`, le focus automatique et les fenêtres modales sont exclus. Les entrées acceptent `text`, `number`, `checkbox`, `radio`, `range` et `date`.
- Les liens et images utilisent des URL HTTP(S) statiques. Les chemins locaux sont résolus depuis la page hôte. Les origines supplémentaires sont explicites dans `urls.origins`. Une image externe exige en plus `urls.images: true`. Une URL locale peut déclencher une requête et un lien peut ouvrir une autre page. Évitez les routes qui déclenchent un effet de bord sur GET.
- Les classes sont choisies dans `classes`. Vérifiez les règles correspondantes. Les styles fournis en objet sont limités à `color`, `backgroundColor`, `fontWeight`, `fontStyle`, `textAlign` et `textDecoration`, avec des valeurs simples. Les fonctions CSS, chargements, superpositions et styles de positionnement sont exclus.
- Un conteneur interne applique `contain: layout paint`, `isolation: isolate` et `overflow: hidden`. Donnez au conteneur hôte des dimensions adaptées. Les styles de l’application, les événements qui remontent et les effets externes des capacités restent sous son contrôle.
- Une interface générée peut demander des renseignements trompeurs. Identifiez son origine auprès de l’utilisateur. Réservez les données sensibles aux écrans de confiance. Vérifiez séparément l’autorisation métier de chaque capacité et limitez ses effets. Une capacité autorisée peut transmettre les données qu’elle reçoit.

## Limites

Les limites de l’hôte peuvent abaisser ces plafonds. Le validateur tient compte des listes imbriquées et vérifie aussi leur modèle lorsqu’elles sont vides.

| Option de `limits` | Plafond |
| --- | ---: |
| `bytes` | 200 000 octets UTF-8 par document ou état |
| `nodes` | 2 000 éléments après expansion |
| `depth` | 32 niveaux JSON |
| `rows` | 1 000 entrées par tableau |
| `expression` | 200 caractères par chaîne de liaison |
| `operations` | 20 opérations par événement, chaque affectation compte |

Les opérations locales préparent un nouvel état puis valident le rendu avant application. La durée et le nombre de requêtes d’une capacité doivent être bornés côté hôte. Les limites par événement ne limitent pas la fréquence des événements.

## Codes d’erreur

| Code | Correction |
| --- | --- |
| `INVALID_JSON` | Fournir un document complet et bien formé. |
| `INVALID_HOST` | Vérifier le sélecteur et le conteneur hôte. |
| `UNKNOWN_TAG` | Choisir une balise admise dans le schéma. |
| `PROP_NOT_ALLOWED` | Retirer la propriété, la clé réservée ou l’opération interdite. |
| `UNKNOWN_DATA_PATH` | Déclarer la donnée ou corriger le nom de la variable locale. |
| `INVALID_EXPRESSION` | Vérifier la grammaire et les délimiteurs. |
| `INVALID_KEY` | Fournir une clé de ligne unique, chaîne ou nombre. |
| `TYPE_MISMATCH` | Vérifier la structure et les types des lectures et écritures. |
| `LIMIT_EXCEEDED` | Réduire le volume ou la complexité. |
| `URL_NOT_ALLOWED` | Employer une URL statique autorisée. |
| `UNKNOWN_CAPABILITY` | Choisir une capacité déclarée par l’hôte. |
| `ACTION_FAILED` | Vérifier l’action et le résultat de la capacité. |

## CSP de départ

Pour une page dédiée qui charge ses scripts depuis la même origine, envoyez cet en-tête. Le module applique le confinement et les propriétés autorisées via CSSOM. Adaptez les origines aux ressources réellement nécessaires.

```http
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types 'none'
```

Le mode JSON fonctionne sans politique de création de HTML. Si d’autres composants de la page utilisent Trusted Types, configurez leurs politiques séparément. Pour une isolation plus forte, placez la vue dans une iframe sandboxée avec des permissions minimales.
