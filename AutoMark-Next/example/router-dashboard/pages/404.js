import { heading } from '../components/heading.js';
import { link } from '../components/link.js';

export default function missing(reason) {
  const title = typeof reason === 'string' ? reason : 'Page introuvable';
  return {
    title,
    frames: {
      header: heading(title, 'Cette adresse ne correspond à aucune page de l’inventaire.'),
      a: link('home', '← Vue d’ensemble'),
    },
  };
}
