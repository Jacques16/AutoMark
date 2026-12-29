AutoMark({
  el: '#app',
  data: { title: 'Inventaire' },
  frames: {
    h1Title: '{{ title }}',
    buttonEdit: {
      textContent: 'Renommer le titre',
      onclick() { this.title = 'Inventaire du magasin' }
    },
    buttonReset: {
      textContent: 'Rétablir le titre',
      onclick() { this.title = 'Inventaire' }
    },
    buttonNote: {
      textContent: 'Ajouter une note',
      onclick() { this.frames.pNotice = 'Stock mis à jour.' }
    },
    buttonRemoveNote: {
      textContent: 'Retirer la note',
      onclick() { delete this.frames.pNotice }
    }
  }
})
