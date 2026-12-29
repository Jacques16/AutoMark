export function definePage({ head, frames, ...options }) {
  return { head: { lang: 'en', ...head }, frames, ...options };
}
