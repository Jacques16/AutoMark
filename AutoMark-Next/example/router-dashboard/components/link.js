const { href } = window.AutoMarkRouter;

export const link = (name, textContent, className = 'text-link') => ({
  href: href(name), textContent, className,
});
