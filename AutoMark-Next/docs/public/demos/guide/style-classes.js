AutoMark({
  el: '#app',
  css: {
    classBadge: {
      display: 'inline-block',
      padding: '0.25rem 0.65rem',
      borderRadius: '1rem',
      backgroundColor: '#dbeafe',
      color: '#1e3a5f'
    }
  },
  frames: {
    pStock: { className: 'Badge', textContent: '3 en stock' },
    pDelivery: { className: 'Badge', textContent: 'Livraison demain' }
  }
})
