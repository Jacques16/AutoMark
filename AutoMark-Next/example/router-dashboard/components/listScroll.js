const positions = new Map();

export function restoreListScroll({ context }) {
  const key = JSON.stringify([
    context.name, context.query.get('q') ?? '',
    context.name === 'products' && context.query.get('sort') === 'desc',
  ]);
  window.scrollTo(0, positions.get(key) ?? 0);
  return () => positions.set(key, window.scrollY);
}
