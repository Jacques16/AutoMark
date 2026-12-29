AutoMark({
  el: '#app',
  frames: {
    ul: { li: [{ textContent: 'Lampe' }, { textContent: 'Câble' }] },
    button: {
      textContent: 'Ajouter une pile',
      onclick() {
        this.frames.ul.li.push({ textContent: 'Pile' })
      }
    }
  }
})
