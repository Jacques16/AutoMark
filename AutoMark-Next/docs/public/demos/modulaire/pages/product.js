export default ({ params }) => ({
  title: `Produit ${params.id}`,
  data: { quantity: 0 },
  frames: {
    h1: `Produit ${params.id}`,
    p: { role: 'status', textContent: 'Quantité : {{ quantity }}' },
    buttonAdd: {
      textContent: 'Ajouter',
      onclick() { this.quantity++ }
    },
    buttonBack: {
      textContent: 'Revenir au catalogue',
      // show déclenche la navigation depuis un gestionnaire.
      onclick() { window.AutoMarkRouter.show({ name: 'catalogue' }) }
    }
  }
})
