import { preferences } from '../store.js';
import { heading } from '../components/heading.js';

export default function () {
  return {
    title: 'Paramètres',
    data: { status: '' },
    frames: {
      header: heading('Paramètres', 'Modifiez les préférences de cet espace de démonstration.'),
      form: {
        className: 'panel form',
        onsubmit(event) {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          preferences.name = data.get('name').trim();
          preferences.alerts = data.has('alerts');
          this.status = 'Préférences enregistrées.';
        },
        labelName: {
          className: 'field',
          span: 'Nom de l’atelier',
          input: { name: 'name', required: [true] },
        },
        labelAlerts: {
          className: 'checkbox',
          input: { name: 'alerts', type: 'checkbox', ...(preferences.alerts ? { checked: [true] } : {}) },
          span: 'Activer les alertes de stock',
        },
        button: { type: 'submit', className: 'button primary', textContent: 'Enregistrer' },
        p: { role: 'status', textContent: '{{ status }}' },
      },
    },
    setup({ target }) {
      target.querySelector('input[name="name"]').value = preferences.name;
    },
  };
}
