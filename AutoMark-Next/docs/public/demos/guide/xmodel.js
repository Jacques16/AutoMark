AutoMark({
  el: '#app',
  frames: {
    article: {
      section: { xmodel: 'cart', h2: 'Panier', p: 'Votre panier est vide.' }
    },
    button: {
      textContent: 'Ajouter une lampe',
      onclick() {
        this.cart.p = '1 lampe dans le panier'
      }
    }
  }
})
