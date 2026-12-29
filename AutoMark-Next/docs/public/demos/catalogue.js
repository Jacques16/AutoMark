// Le routeur associe les URL aux fonctions qui affichent chaque écran.
const router = AutoMarkRouter.create()
const products = [{ id: '42', name: 'Lampe', stock: 3 }]
// Conserve la vue AutoMark active pour pouvoir la démonter.
let view

function mount(options) {
  // Le menu est hors de #outlet. Seul le contenu de cet écran change.
  view?.destroy()
  view = AutoMark({ el: '#outlet', ...options })
  document.title = `${options.frames.h1} · Boutique`
  // tabindex="-1" permet de déplacer le focus vers le nouveau contenu.
  document.querySelector('#outlet').focus()
}

function showCatalogue() {
  // href construit le lien à partir de la route nommée « product ».
  const productLinks = products.map(({ id, name }) => ({
    a: {
      href: router.href('product', { id }, { tab: 'stock' }),
      textContent: () => `Produit ${id} · ${name}`
    }
  }))

  mount({
    frames: {
      h1: 'Catalogue',
      p: 'Choisissez un produit pour consulter sa fiche.',
      ul: { li: productLinks }
    }
  })
}

function showProduct({ params, query }) {
  // :id vient du chemin. tab vient de la partie ?tab=… de l’URL.
  const product = products.find(({ id }) => id === params.id)
  if (!product) return notFound('Produit indisponible')

  const tab = query.get('tab') === 'stock' ? 'stock' : 'fiche'

  mount({
    // Chaque montage de la fiche initialise sa propre quantité.
    data: { quantity: 0 },
    frames: {
      h1: `Produit ${product.id} · ${tab}`,
      pName: product.name,
      pStock: `En stock : ${product.stock}`,
      pQuantity: {
        role: 'status',
        textContent: 'Quantité : {{ quantity }}'
      },
      button: {
        textContent: 'Ajouter une unité',
        // AutoMark relie this.quantity à data.quantity et actualise le texte.
        onclick() {
          if (this.quantity < product.stock) this.quantity++
        }
      }
    }
  })
}

// Même écran de repli pour un produit absent et une URL inconnue.
function notFound(title) {
  mount({
    frames: {
      h1: title,
      a: {
        href: router.href('catalogue'),
        textContent: 'Retour au catalogue'
      }
    }
  })
}

// Si l’application est démontée par un écran parent, appeler destroyCatalogue().
function destroyCatalogue() {
  router.stop()
  view?.destroy()
  view = undefined
}

// Le joker passe en dernier pour laisser la priorité aux routes précises.
router.register('/', showCatalogue, { name: 'catalogue' })
router.register('/products/:id', showProduct, { name: 'product' })
router.register('*', () => notFound('Page introuvable'))
// Traite l’URL de départ et utilise des liens comme #/products/42.
router.start({ mode: 'hash' })
