export const products = [
  { id: 'carnet', name: 'Carnet quadrillé', category: 'Papeterie', stock: 84, price: 8.5 },
  { id: 'crayon', name: 'Crayon graphite', category: 'Papeterie', stock: 142, price: 2.4 },
  { id: 'lampe', name: 'Lampe de bureau', category: 'Éclairage', stock: 4, price: 48 },
  { id: 'boite', name: 'Boîte à archives', category: 'Rangement', stock: 28, price: 12 },
  { id: 'trieur', name: 'Trieur en kraft', category: 'Rangement', stock: 7, price: 6.9 },
  { id: 'minuteur', name: 'Minuteur mécanique', category: 'Accessoires', stock: 18, price: 19.5 },
];
export const currency = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
export const sections = [
  ['home', 'Vue d’ensemble'], ['products', 'Catalogue'], ['search', 'Recherche'],
  ['settings', 'Paramètres'], ['admin', 'Administration'],
];
export const preferences = { name: 'Atelier Rivage', alerts: true };
export const session = { signedIn: false };
