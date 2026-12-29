import { products } from '../store.js';
import { button } from '../components/button.js';
import { heading } from '../components/heading.js';
import { restoreListScroll } from '../components/listScroll.js';
import { productCard } from '../components/productCard.js';

const router = window.AutoMarkRouter;

export default function (context) {
  const term = context.query.get('q') ?? '';
  const filter = term.trim().toLocaleLowerCase('fr');
  const descending = context.query.get('sort') === 'desc';
  const query = { ...(term && { q: term }), ...(descending && { sort: 'desc' }) };
  const results = products.filter(({ name, category }) =>
    (name + ' ' + category).toLocaleLowerCase('fr').includes(filter));
  results.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  if (descending) results.reverse();

  return {
    title: 'Catalogue',
    frames: {
      header: heading('Catalogue', 'Consultez les fiches et ajustez les quantités disponibles.'),
      form: {
        className: 'panel form',
        onsubmit(event) {
          event.preventDefault();
          const q = new FormData(event.currentTarget).get('q').trim();
          router.show({
            name: 'products',
            query: { ...(q && { q }), ...(descending && { sort: 'desc' }) },
          });
        },
        label: {
          className: 'field',
          span: 'Rechercher dans le catalogue',
          input: { name: 'q', type: 'search' },
        },
        button: { type: 'submit', className: 'button primary', textContent: 'Rechercher' },
      },
      divToolbar: {
        className: 'toolbar',
        p: {
          role: 'status',
          textContent: results.length ? results.length + ' références' : 'Aucune référence trouvée.',
        },
        button: button('Trier · ' + (descending ? 'Z à A' : 'A à Z'), () => {
          router.show({
            name: 'products',
            query: { ...(term && { q: term }), ...(!descending && { sort: 'desc' }) },
          });
        }),
      },
      divProducts: {
        className: 'products',
        article: results.map((product) => productCard(product, query)),
      },
    },
    setup(details) {
      details.target.querySelector('input[name="q"]').value = term;
      return restoreListScroll(details);
    },
  };
}
