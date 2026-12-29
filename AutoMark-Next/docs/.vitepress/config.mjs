import { defineConfig } from 'vitepress'

const guide = [
  ['Introduction', 'introduction'], ['Démarrage rapide', 'getting-started'],
  ['Philosophie', 'philosophy'], ['Frames', 'frames'], ['Données et réactivité', 'reactivity'],
  ['Événements', 'events'], ['Expressions et conditions', 'expressions'],
  ['Listes', 'lists'], ['Composants', 'components'], ['Xmodel', 'xmodel'],
  ['Mode JSON', 'json'], ['Modèle de sécurité', 'json-security'],
  ['Formulaires', 'forms'], ['Styles', 'styles'], ['Cycle de vie', 'lifecycle'],
].map(([text, page]) => ({ text, link: '/guide/' + page }))

export default defineConfig({
  base: process.env.VITEPRESS_BASE_PATH || '/',
  lang: 'fr',
  title: 'AutoMark',
  description: 'Construire des interfaces réactives avec des objets JavaScript.',
  cacheDir: '.vitepress/cache',
  themeConfig: {
    nav: [
      {
        text: 'Guide',
        activeMatch: '^/guide/',
        items: [
          { text: 'Introduction', link: '/guide/introduction' },
          { text: 'Formulaires', link: '/guide/forms' },
          { text: 'Styles', link: '/guide/styles' },
          { text: 'Mode JSON', link: '/guide/json' },
          { text: 'Cycle de vie', link: '/guide/lifecycle' },
        ],
      },
      { text: 'Routeur', link: '/router/' },
      { text: 'API', link: '/api/' },
      { text: 'Playground', link: '/playground/' },
      { text: 'Exemples', link: '/examples/' },
      { text: 'Benchmark', link: '/benchmark/' },
      { text: 'Architecture', link: '/advanced/' },
    ],
    sidebar: { '/guide/': guide },
    search: { provider: 'local' },
    outline: { label: 'Sur cette page' },
    docFooter: { prev: 'Précédent', next: 'Suivant' },
    darkModeSwitchLabel: 'Apparence',
    sidebarMenuLabel: 'Menu',
    returnToTopLabel: 'Retour en haut',
  },
})
