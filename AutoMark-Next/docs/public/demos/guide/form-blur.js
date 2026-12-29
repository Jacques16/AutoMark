AutoMark({
  el: '#app',
  data: { name: 'Camille' },
  frames: {
    label: { textContent: 'Prénom ', for: 'profile-name' },
    input: {
      id: 'profile-name',
      value: '{{ name }}',
      'on-value': 'name'
    },
    p: { textContent: 'Prénom retenu : {{ name }}', 'aria-live': ['polite'] }
  }
})
