import { definePage } from '../../prototype/frames/define-page.mjs';

function Footer(label) {
  return {
    p: { textContent: label },
  };
}

export default definePage({
  head: {
    lang: 'fr',
    title: 'Metarmarket – Accueil',
    description: 'Un exemple de page AutoMark écrite en JavaScript.',
    styles: ['./main.css'],
  },
  data: { count: 0 },
  dataActions: {
    addToCart({ count }) {
      return { count: count + 1 };
    },
  },
  frames: {
    main: {
      h1: 'Metarmarket',
      aside: {
        h2: 'Panier',
        p: { role: 'status', textContent: 'Articles dans le panier : {{ count }}' },
        button: { textContent: 'Ajouter un article', onclick: '{{ addToCart }}' },
      },
    },
    footer: Footer('Metarmarket'),
  },
});
