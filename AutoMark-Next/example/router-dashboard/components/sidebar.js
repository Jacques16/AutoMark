import { sections } from '../store.js';
import { link } from './link.js';

export function mountSidebar() {
  AutoMark({
    el: '#shell',
    frames: {
      aside: {
        className: 'sidebar',
        aBrand: link('home', 'Rivage / Stock', 'brand'),
        nav: {
          'aria-label': 'Navigation principale',
          a: sections.map(([name, label]) => link(name, label, 'nav-link')),
        },
      },
    },
  });
}

export function updateSidebar({ context }) {
  const section = context.name === 'product' ? 'products'
    : context.name === 'login' ? 'admin' : context.name;
  const href = section === undefined ? null : window.AutoMarkRouter.href(section);
  for (const item of document.querySelectorAll('.nav-link')) {
    if (href !== null && item.getAttribute('href') === href) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
}
