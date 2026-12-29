import { products } from '../store.js';
import { link } from '../components/link.js';
import { heading } from '../components/heading.js';

export default function () {
  const low = products.filter(({ stock }) => stock < 10);
  return {
    title: 'Vue d’ensemble',
    frames: {
      header: heading('Vue d’ensemble', 'Suivez les références et les niveaux de stock de votre atelier.'),
      sectionMetrics: {
        className: 'metrics',
        article: [
          { p: 'Références', strong: String(products.length) },
          { p: 'Unités en stock', strong: String(products.reduce((sum, product) => sum + product.stock, 0)) },
          { p: 'Stock faible', strong: String(low.length) },
        ],
      },
      sectionAlerts: {
        className: 'panel',
        h2: 'À réapprovisionner',
        ul: {
          className: 'inventory-list',
          li: low.map((product) => ({
            'a.href': '/products/' + product.id,
            'a.className': 'text-link',
            'a.textContent': product.name,
            span: product.stock + ' unités',
            'span.className': 'low-stock',
          })),
        },
        a: link('products', 'Ouvrir le catalogue →'),
      },
      footer: { className: 'muted', textContent: 'Données de démonstration' },
    },
  };
}
