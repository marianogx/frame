function readEntries(reader) {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
}

function readFile(entry) {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

async function readEntry(entry, parentPath = '') {
  if (entry.isFile) {
    const file = await readFile(entry);
    return [{ file, path: `${parentPath}${entry.name}` }];
  }
  if (!entry.isDirectory) return [];

  const reader = entry.createReader();
  const files = [];
  while (true) {
    const batch = await readEntries(reader);
    if (!batch.length) break;
    for (const child of batch) {
      files.push(...await readEntry(child, `${parentPath}${entry.name}/`));
    }
  }
  return files;
}

export async function readDroppedFiles(entries, fallbackFiles) {
  if (!entries.length) {
    return fallbackFiles.map((file) => ({ file, path: file.webkitRelativePath || file.name }));
  }

  const files = [];
  for (const entry of entries) files.push(...await readEntry(entry));
  return files;
}
