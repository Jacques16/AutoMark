import { products } from '../store.js';
import { heading } from '../components/heading.js';
import { restoreListScroll } from '../components/listScroll.js';
import { productCard } from '../components/productCard.js';

const router = window.AutoMarkRouter;

export default function (context) {
  const term = context.query.get('q') ?? '';
  const query = term.trim().toLocaleLowerCase('fr');
  const results = query ? products.filter(({ name, category }) => (
    (name + ' ' + category).toLocaleLowerCase('fr').includes(query)
  )) : [];
  return {
    title: 'Recherche',
    frames: {
      header: heading('Recherche', 'Recherchez une référence par nom ou catégorie.'),
      form: {
        className: 'panel form',
        onsubmit(event) {
          event.preventDefault();
          const term = new FormData(event.currentTarget).get('q').trim();
          router.show({ name: 'search', query: term ? { q: term } : undefined });
        },
        label: {
          className: 'field',
          span: 'Terme de recherche',
          input: { name: 'q', type: 'search' },
        },
        button: { type: 'submit', className: 'button primary', textContent: 'Rechercher' },
      },
      p: { role: 'status', textContent: query ? results.length + ' résultat(s)' : 'Saisissez un terme pour commencer.' },
      div: { className: 'products', article: results.map((product) => productCard(product, { from: 'search', q: term })) },
    },
    setup(details) {
      details.target.querySelector('input[name="q"]').value = term;
      return restoreListScroll(details);
    },
  };
}
