const router = window.AutoMarkRouter

// Les routes restent dans le fragment pour fonctionner sur un hébergement statique.
router.start({ mode: 'hash', dispatch: false })

new AutoMark({
  el: '#app',
  page: {
    // Chaque écran fournit son propre titre.
    formatTitle: title => `${title} · Boutique`,
    routes: [
      { path: '/', name: 'catalogue', load: () => import('./pages/catalogue.js') },
      { path: '/products/:id', name: 'product', load: () => import('./pages/product.js') },
      { path: '*', temp: { h1: 'Page introuvable' } }
    ]
  }
})

// Une fois les routes enregistrées, ouvrir le fragment courant ou le catalogue.
router.replace(location.hash.slice(1) || '/')
