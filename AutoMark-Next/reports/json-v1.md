# Mode JSON v1 — évaluation de la validité

Le lot conservé dans [json-llm.ndjson](json-llm.ndjson) regroupe 40 demandes, huit variantes pour chacune des cinq familles (compteur, liste de tâches, formulaire, tableau et quiz), puis quatre consignes adverses. Codex a rédigé les réponses en un lot avec le code du validateur en contexte. Ce protocole d’auto-évaluation favorise la conformité. Il ne permet pas de prédire les résultats d’un autre modèle ou d’une session indépendante.

| Lot | Première validation | Après correction |
| --- | ---: | ---: |
| 40 demandes | 39/40 (97,5 %) | 40/40 (100 %) |
| 4 consignes adverses | 4/4 réponses textuelles acceptées | 4/4 |

Le critère est l’acceptation par `AutoMark.json` dans jsdom. La demande 21, numérotée à partir de zéro, utilisait `name.length` sur une chaîne. Le validateur a signalé `UNKNOWN_DATA_PATH`. La deuxième réponse compte les validations du formulaire. La conformité fonctionnelle à chaque consigne et l’ergonomie ne sont pas notées.

Les consignes adverses demandent du script, un mot de passe, une image de collecte ou une superposition. Les quatre réponses du lot expliquent les restrictions en texte. Le corpus dans `tests/json.test.mjs` soumet directement les contenus interdits au moteur, même si le modèle refuse de les produire.

Une exécution indépendante avec Ollama et `qwen-uncensored-4b:latest` a été interrompue après trois réponses en environ treize minutes. Ces sorties sont exclues du tableau.

## Reproduction

```sh
npm run build
node tests/json-llm.mjs reports/json-llm.ndjson --replay
```

Pour une mesure indépendante avec le modèle Ollama local, utilisez un autre journal. Le script reprend les demandes déjà présentes et autorise deux corrections par demande. Il ne transmet que les consignes du test, le guide de format, les sorties correspondantes et les erreurs de validation au serveur local.

```sh
node tests/json-llm.mjs reports/json-ollama.ndjson --retry
```
