function choose(whenTrue, whenFalse) {
  return `[ {{ warm }} ? "{{ ${whenTrue} }}" : "{{ ${whenFalse} }}" ]`
}

AutoMark({
  el: '#app',
  data: {
    warm: true,
    red: '#be123c',
    teal: '#0e7490',
    width: 235,
    height: 130
  },
  css: {
    $_box: {
      boxSizing: 'border-box',
      backgroundColor: choose('red', 'teal'),
      color: 'white',
      width: '{{ width }}px',
      maxWidth: '100%',
      minHeight: '{{ height }}px',
      padding: '0.75rem',
      borderRadius: '1rem',
      transition: 'background-color 0.35s, width 0.35s, min-height 0.35s'
    },
    $_changer: {
      backgroundColor: choose('teal', 'red'),
      color: 'white',
      border: '1px solid white',
      borderRadius: '2rem',
      ':active': { opacity: '0.65' }
    }
  },
  frames: {
    divBox: {
      h1: 'Magic Box',
      buttonChanger: {
        textContent: '[ {{ warm }} ? "Passer au bleu" : "Passer au rouge" ]',
        onclick() {
          this.warm = !this.warm
          this.width = Math.min(this.width + 5, 315)
          this.height = Math.min(this.height + 5, 195)
        }
      }
    }
  }
})
