import { mountSidebar, updateSidebar } from './components/sidebar.js';
import { session } from './store.js';

window.history.scrollRestoration = 'manual';

AutoMark({
  el: '#workspace',
  page: {
    formatTitle: (title) => title + ' · Rivage / Stock',
    onMount: updateSidebar,
    routes: [
      { name: 'home', path: '/', load: () => import('./pages/home.js') },
      { name: 'products', path: '/products', load: () => import('./pages/products.js') },
      { name: 'product', path: '/products/:id', load: () => import('./pages/product.js') },
      { name: 'search', path: '/search', load: () => import('./pages/search.js') },
      { name: 'settings', path: '/settings', load: () => import('./pages/settings.js') },
      {
        name: 'admin',
        path: '/admin',
        beforeEnter(context) {
          if (!session.signedIn) {
            context.redirect({ name: 'login', query: { next: context.fullPath } });
          }
        },
        load: () => import('./pages/admin.js'),
      },
      { name: 'login', path: '/login', load: () => import('./pages/login.js') },
      { path: '*', load: () => import('./pages/404.js') },
    ],
  },
});

mountSidebar();
