<script setup>
import { withBase } from 'vitepress'
</script>

# Playground

Modifiez le JavaScript et choisissez **Exécuter**. Le rendu utilise le moteur AutoMark Next. Le panneau HTML affiche le DOM généré après l’exécution et les mises à jour.

<iframe :src="withBase('/demos/playground.html')" title="Éditeur JavaScript et aperçu AutoMark" width="100%" height="640"></iframe>

## Playground JSON

Modifiez le JSON ou choisissez une recette. Le rendu attend un document complet et conserve le dernier aperçu valide en cas d’erreur. Le bac à sable désactive la navigation, les images et les capacités de l’hôte.

<iframe :src="withBase('/demos/json.html')" title="Éditeur JSON AutoMark" sandbox="allow-scripts" width="100%" height="560"></iframe>
