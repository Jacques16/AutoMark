AutoMark({
  el: '#app',
  data: { summary: 'Choisissez vos options de livraison.' },
  frames: {
    form: {
      pEmail: {
        label: { textContent: 'Adresse e-mail ', for: 'order-email' },
        input: { id: 'order-email', name: 'email', type: 'email', required: '' }
      },
      pDelivery: {
        label: { textContent: 'Livraison ', for: 'delivery' },
        select: {
          id: 'delivery',
          name: 'delivery',
          option: [
            { value: 'standard', textContent: 'Standard' },
            { value: 'express', textContent: 'Express' }
          ]
        }
      },
      pUpdates: {
        label: {
          input: { type: 'checkbox', name: 'updates' },
          span: ' M’avertir par e-mail'
        }
      },
      button: { type: 'submit', textContent: 'Confirmer' },
      onsubmit(event) {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        const delivery = fields.get('delivery') === 'express' ? 'Express' : 'Standard'
        const updates = fields.has('updates') ? 'suivi activé' : 'suivi désactivé'
        this.summary = `Livraison ${delivery} pour ${fields.get('email')} · ${updates}.`
      }
    },
    p: { textContent: '{{ summary }}', role: 'status' }
  }
})
