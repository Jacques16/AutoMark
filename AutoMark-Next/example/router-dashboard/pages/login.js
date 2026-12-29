import { session } from '../store.js';
import { button } from '../components/button.js';
import { heading } from '../components/heading.js';

const router = window.AutoMarkRouter;

export default function (context) {
  return {
    title: 'Connexion',
    frames: {
      header: heading('Connexion', 'Ouvrez une session simulée pour accéder à l’administration.'),
      section: {
        className: 'panel',
        h2: 'Session de démonstration',
        button: button('Ouvrir la session', () => {
          session.signedIn = true;
          const next = context.query.get('next');
          const pathname = next?.split(/[?#]/, 1)[0].replace(/\/$/, '').toLowerCase();
          const adminPath = router.href('admin').toLowerCase();
          const destination = pathname === adminPath && !/[\\\t\r\n]/.test(next) ? next : { name: 'home' };
          router.replace(destination);
        }, 'button primary'),
      },
    },
  };
}
