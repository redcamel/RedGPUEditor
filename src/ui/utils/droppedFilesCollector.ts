import type { AssetImportSource } from '../../editor/assets/AssetImporter';

interface FileSystemFileEntryLike extends FileSystemEntry {
  file: (success: (file: File) => void, error?: (err: unknown) => void) => void;
}

interface FileSystemDirectoryReaderLike {
  readEntries: (
    success: (entries: FileSystemEntry[]) => void,
    error?: (err: unknown) => void
  ) => void;
}

interface FileSystemDirectoryEntryLike extends FileSystemEntry {
  createReader: () => FileSystemDirectoryReaderLike;
}

interface FileWithRelativePath extends File {
  webkitRelativePath: string;
}

function readFileFromEntry(entry: FileSystemFileEntryLike): Promise<File | null> {
  return new Promise((resolve) => {
    entry.file(
      (file) => resolve(file),
      () => resolve(null)
    );
  });
}

async function readAllDirectoryEntries(
  dirEntry: FileSystemDirectoryEntryLike
): Promise<FileSystemEntry[]> {
  const reader = dirEntry.createReader();
  const collected: FileSystemEntry[] = [];

  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve) => {
      reader.readEntries(
        (entries) => resolve(entries),
        () => resolve([])
      );
    });
    if (batch.length === 0) break;
    for (let i = 0; i < batch.length; i += 1) {
      collected.push(batch[i]);
    }
  }
  return collected;
}

async function walkEntry(
  entry: FileSystemEntry,
  parentPath: string,
  out: AssetImportSource[]
): Promise<void> {
  const currentPath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
  if (entry.isFile) {
    const file = await readFileFromEntry(entry as FileSystemFileEntryLike);
    if (!file) return;
    const buffer = await file.arrayBuffer();
    out.push({
      name: file.name,
      mimeType: file.type || undefined,
      buffer,
      relativePath: currentPath,
    });
    return;
  }

  if (entry.isDirectory) {
    const children = await readAllDirectoryEntries(entry as FileSystemDirectoryEntryLike);
    for (let i = 0; i < children.length; i += 1) {
      await walkEntry(children[i], currentPath, out);
    }
  }
}

export async function collectInputAssetSources(
  files: FileList | File[]
): Promise<AssetImportSource[]> {
  const sources: AssetImportSource[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i] as FileWithRelativePath | undefined;
    if (!file) continue;
    const buffer = await file.arrayBuffer();
    const rel =
      typeof file.webkitRelativePath === 'string' && file.webkitRelativePath.length > 0
        ? file.webkitRelativePath
        : file.name;
    sources.push({
      name: file.name,
      mimeType: file.type || undefined,
      buffer,
      relativePath: rel,
    });
  }
  return sources;
}

export async function collectDroppedAssetSources(
  dataTransfer: DataTransfer
): Promise<AssetImportSource[]> {
  const items = dataTransfer.items;
  if (items && items.length > 0) {
    const entries: FileSystemEntry[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind !== 'file') continue;
      if (typeof item.webkitGetAsEntry === 'function') {
        const entry = item.webkitGetAsEntry();
        if (entry) {
          entries.push(entry);
        }
      }
    }

    if (entries.length > 0) {
      const collected: AssetImportSource[] = [];
      for (let i = 0; i < entries.length; i += 1) {
        await walkEntry(entries[i], '', collected);
      }
      if (collected.length > 0) {
        return collected;
      }
    }
  }

  if (dataTransfer.files && dataTransfer.files.length > 0) {
    const fileSnapshot = Array.from(dataTransfer.files);
    return collectInputAssetSources(fileSnapshot);
  }
  return [];
}
