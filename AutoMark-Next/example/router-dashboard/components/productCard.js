import { currency } from '../store.js';

const { href } = window.AutoMarkRouter;

export function productCard(product, query) {
  return {
    className: 'product',
    pCategory: product.category,
    'pCategory.className': 'muted',
    'h2.a.href': href('product', { id: product.id }, query),
    'h2.a.textContent': product.name,
    'h2.a.className': 'text-link',
    pPrice: currency.format(product.price),
    'pPrice.className': 'price',
    pStock: product.stock + ' en stock',
    'pStock.className': product.stock < 10 ? 'low-stock' : 'muted',
  };
}
