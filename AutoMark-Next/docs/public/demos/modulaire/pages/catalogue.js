export default () => ({
  title: 'Catalogue',
  frames: {
    h1: 'Catalogue',
    // href produit une adresse pour un véritable lien HTML.
    a: {
      href: window.AutoMarkRouter.href('product', { id: '42' }),
      textContent: 'Voir la lampe'
    }
  }
})
