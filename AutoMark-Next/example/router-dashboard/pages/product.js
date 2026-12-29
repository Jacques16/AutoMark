import { products, currency } from '../store.js';
import { button } from '../components/button.js';
import { heading } from '../components/heading.js';

export default async function (context) {
  const product = products.find(({ id }) => id === context.params.id);
  if (!product) {
    const { default: missing } = await import('./404.js');
    return missing('Produit introuvable');
  }
  const fromSearch = context.query.get('from') === 'search';
  const q = context.query.get('q');
  const sort = context.query.get('sort');
  const query = { ...(q && { q }), ...(!fromSearch && sort === 'desc' && { sort }) };
  return {
    title: product.name,
    data: { stock: product.stock },
    frames: {
      a: {
        href: window.AutoMarkRouter.href(fromSearch ? 'search' : 'products', {}, query),
        textContent: fromSearch ? '← Résultats de recherche' : '← Catalogue',
        className: 'text-link',
      },
      header: heading(product.name, product.category + ' · ' + currency.format(product.price)),
      section: {
        className: 'panel',
        h2: 'Quantité en stock',
        pCount: { className: 'quantity', textContent: '{{ stock }} unités', 'aria-live': ['polite'] },
        button: [
          button('Retirer une unité', function () {
            product.stock = Math.max(0, product.stock - 1);
            this.stock = product.stock;
          }),
          button('Ajouter une unité', function () {
            product.stock++;
            this.stock = product.stock;
          }, 'button primary'),
        ],
        div: { className: 'availability', role: 'status' },
      },
    },
    setup() {
      window.scrollTo(0, 0);
      const target = '#workspace .availability';
      let availability = AutoMark({
        el: target,
        frames: { p: 'Vérification de l’emplacement…' },
      });
      const timer = window.setTimeout(() => {
        availability.destroy();
        availability = AutoMark({
          el: target,
          frames: { p: 'Emplacement confirmé · Réserve A' },
        });
      }, 1400);
      return () => {
        window.clearTimeout(timer);
        availability?.destroy();
      };
    },
  };
}
