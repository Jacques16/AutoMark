AutoMark({
  el: '#app',
  data: { available: true },
  css: {
    classInStock: { color: '#14532d', backgroundColor: '#dcfce7' },
    classSoldOut: { color: '#7f1d1d', backgroundColor: '#fee2e2' }
  },
  frames: {
    p: {
      className: '[ {{ available }} ? "InStock" : "SoldOut" ]',
      textContent: '[ {{ available }} ? "En stock" : "Épuisé" ]',
      'aria-live': ['polite']
    },
    button: {
      textContent: 'Changer la disponibilité',
      onclick() { this.available = !this.available }
    }
  }
})
