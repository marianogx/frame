export function sortVideos(items, order, locale) {
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  return [...items].sort((left, right) => {
    if (order === 'date-newest' || order === 'date-oldest') {
      const difference = (left.file.lastModified || 0) - (right.file.lastModified || 0);
      if (difference) return order === 'date-newest' ? -difference : difference;
    }

    return collator.compare(left.file.name, right.file.name)
      || collator.compare(left.path || left.file.name, right.path || right.file.name);
  });
}
