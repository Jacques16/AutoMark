AutoMark({
  el: '#app',
  data: { quantity: 2, unitPrice: 5, available: true },
  frames: {
    pTotal: ctx => `Total : ${ctx.quantity * ctx.unitPrice} €`,
    pStock: ctx => ctx.available ? 'En stock' : 'Épuisé',
    button: {
      textContent: 'Changer la disponibilité',
      onclick: (_, ctx) => {
        ctx.available = !ctx.available
        if (ctx.available) delete ctx.frames.pNotice
        else ctx.frames.pNotice = 'Revenez demain pour vérifier le stock.'
      }
    }
  }
})
