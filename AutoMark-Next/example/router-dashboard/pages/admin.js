import { preferences, session } from '../store.js';
import { button } from '../components/button.js';
import { heading } from '../components/heading.js';

const router = window.AutoMarkRouter;

export default function () {
  return {
    title: 'Administration',
    data: { workshop: preferences.name },
    frames: {
      header: heading('Administration', 'La session de démonstration est active.'),
      section: {
        className: 'panel',
        h2: '{{ workshop }}',
        p: preferences.alerts ? 'Alertes de stock activées.' : 'Alertes de stock désactivées.',
        button: button('Se déconnecter', () => {
          session.signedIn = false;
          router.replace({ name: 'login' });
        }),
      },
    },
  };
}
