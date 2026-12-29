const products = [
  { id: 'lamp', name: 'Lampe', stock: 2 },
  { id: 'cable', name: 'Câble', stock: 0 }
]

function productRows(items) {
  return AutoMark.repeat(
    items,
    (product, index) => ({
      li: {
        strong: () => `${index + 1}. ${product.name}`,
        span: () => product.stock > 0
          ? ` · Stock : ${product.stock}`
          : ' · Épuisé'
      }
    }),
    product => product.id
  )
}

AutoMark({
  el: '#app',
  frames: {
    ul: productRows(products),
    button: {
      textContent: 'Inverser l’ordre',
      onclick() {
        products.reverse()
        this.frames.ul = productRows(products)
      }
    }
  }
})
