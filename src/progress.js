export function totalProgress(items) {
  if (!items.length) return 0;
  const completed = items.reduce((sum, item) => (
    sum + (item.status === 'done' || item.status === 'error' ? 100 : item.status === 'working' ? item.progress : 0)
  ), 0);
  return Math.round(completed / items.length);
}
