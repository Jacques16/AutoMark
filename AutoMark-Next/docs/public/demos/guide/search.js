AutoMark({
  el: '#app',
  data: { search: '' },
  frames: {
    label: { textContent: 'Recherche ', 'for': 'search' },
    input: {
      id: 'search',
      oninput(event) { this.search = event.target.value }
    },
    p: 'Recherche : {{ search }}'
  }
})
