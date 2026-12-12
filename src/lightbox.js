export function adjacentPreview(previews, currentId, direction) {
  if (previews.length < 2) return null;
  const currentIndex = previews.findIndex((item) => item.id === currentId);
  if (currentIndex < 0) return null;
  const nextIndex = (currentIndex + direction + previews.length) % previews.length;
  return previews[nextIndex];
}
