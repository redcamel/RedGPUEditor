import { isZipMagicBytes } from '../assets/ZipArchivePacker';

export type LocalFilePermissionState = 'granted' | 'denied' | 'prompt';

export interface LocalFilePermissionDescriptor {
  mode?: 'read' | 'readwrite';
}

export type LocalFileWritableData = string | Blob;

export interface LocalFileWritableLike {
  write: (data: LocalFileWritableData) => Promise<void>;
  close: () => Promise<void>;
}

export interface LocalFileObjectLike {
  text: () => Promise<string>;
  arrayBuffer?: () => Promise<ArrayBuffer>;
}

export interface LocalFileHandleLike {
  name: string;
  getFile: () => Promise<LocalFileObjectLike>;
  createWritable: () => Promise<LocalFileWritableLike>;
  queryPermission?: (desc?: LocalFilePermissionDescriptor) => Promise<LocalFilePermissionState>;
  requestPermission?: (desc?: LocalFilePermissionDescriptor) => Promise<LocalFilePermissionState>;
}

export interface FilePickerAcceptType {
  description: string;
  accept: Record<string, string[]>;
}

export interface OpenFilePickerOptionsLike {
  multiple?: boolean;
  excludeAcceptAllOption?: boolean;
  types?: FilePickerAcceptType[];
}

export interface SaveFilePickerOptionsLike {
  suggestedName?: string;
  excludeAcceptAllOption?: boolean;
  types?: FilePickerAcceptType[];
}

export interface FileSystemPickerWindow {
  showOpenFilePicker?: (options?: OpenFilePickerOptionsLike) => Promise<LocalFileHandleLike[]>;
  showSaveFilePicker?: (options?: SaveFilePickerOptionsLike) => Promise<LocalFileHandleLike>;
}

export const SCENE_FILE_PICKER_TYPES: FilePickerAcceptType[] = [
  {
    description: 'RedGPU Project Package (.redgpu)',
    accept: {
      'application/octet-stream': ['.redgpu', '.redgpu.zip'],
    },
  },
  {
    description: 'RedGPU Scene JSON (.redgpu.json)',
    accept: {
      'application/json': ['.redgpu.json', '.json'],
    },
  },
];

export type LocalSceneFileContent =
  | { format: 'package'; buffer: ArrayBuffer }
  | { format: 'json'; text: string };

export type OpenLocalSceneFileResult =
  | { status: 'ok'; format: 'package'; handle: LocalFileHandleLike; name: string; buffer: ArrayBuffer }
  | { status: 'ok'; format: 'json'; handle: LocalFileHandleLike; name: string; text: string }
  | { status: 'cancelled' }
  | { status: 'unsupported' }
  | { status: 'error'; message: string };

export type SaveLocalSceneFileResult =
  | { status: 'ok'; handle: LocalFileHandleLike; name: string }
  | { status: 'cancelled' }
  | { status: 'unsupported' }
  | { status: 'error'; message: string };

export type WriteLocalFileResult =
  | { status: 'ok' }
  | { status: 'denied' }
  | { status: 'error'; message: string };

const textDecoder = new TextDecoder('utf-8');

function resolvePickerWindow(win?: FileSystemPickerWindow | null): FileSystemPickerWindow | null {
  if (win !== undefined) return win;
  if (typeof window === 'undefined') return null;
  return window as FileSystemPickerWindow;
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { name?: unknown }).name === 'AbortError';
}

function formatErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function isLocalFileHandleLike(value: unknown): value is LocalFileHandleLike {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<LocalFileHandleLike>;
  return (
    typeof candidate.name === 'string' &&
    typeof candidate.getFile === 'function' &&
    typeof candidate.createWritable === 'function'
  );
}

export function isFileSystemAccessSupported(win?: FileSystemPickerWindow | null): boolean {
  const target = resolvePickerWindow(win);
  if (!target) return false;
  return (
    typeof target.showOpenFilePicker === 'function' &&
    typeof target.showSaveFilePicker === 'function'
  );
}

export function isRedgpuPackageFilename(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  return lower.endsWith('.redgpu') || lower.endsWith('.redgpu.zip') || lower.endsWith('.zip');
}

export function isSceneProjectFilename(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  return lower.endsWith('.redgpu') || lower.endsWith('.redgpu.zip') || lower.endsWith('.redgpu.json');
}

export function stripSceneFileExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const withoutExt = trimmed.replace(/(\.redgpu\.json|\.redgpu\.zip|\.redgpu|\.json|\.zip)$/i, '').trim();
  return withoutExt.length > 0 ? withoutExt : trimmed;
}

export async function readLocalSceneFileHandle(
  handle: LocalFileHandleLike
): Promise<LocalSceneFileContent> {
  const file = await handle.getFile();
  if (typeof file.arrayBuffer === 'function') {
    const buffer = await file.arrayBuffer();
    if (isZipMagicBytes(buffer)) {
      return { format: 'package', buffer };
    }
    return { format: 'json', text: textDecoder.decode(buffer) };
  }
  return { format: 'json', text: await file.text() };
}

export async function openLocalSceneFilePicker(
  win?: FileSystemPickerWindow | null
): Promise<OpenLocalSceneFileResult> {
  const target = resolvePickerWindow(win);
  if (!target || typeof target.showOpenFilePicker !== 'function') {
    return { status: 'unsupported' };
  }

  try {
    const handles = await target.showOpenFilePicker({
      multiple: false,
      types: SCENE_FILE_PICKER_TYPES,
    });
    const handle = handles[0];
    if (!handle) {
      return { status: 'cancelled' };
    }
    const content = await readLocalSceneFileHandle(handle);
    if (content.format === 'package') {
      return {
        status: 'ok',
        format: 'package',
        handle,
        name: handle.name,
        buffer: content.buffer,
      };
    }
    return {
      status: 'ok',
      format: 'json',
      handle,
      name: handle.name,
      text: content.text,
    };
  } catch (err) {
    if (isAbortError(err)) {
      return { status: 'cancelled' };
    }
    return {
      status: 'error',
      message: formatErrorMessage(err),
    };
  }
}

export async function saveLocalSceneFilePicker(
  win: FileSystemPickerWindow | null | undefined,
  suggestedName: string,
  contentOrResolver:
    | LocalFileWritableData
    | ((fileName: string) => Promise<LocalFileWritableData> | LocalFileWritableData)
): Promise<SaveLocalSceneFileResult> {
  const target = resolvePickerWindow(win);
  if (!target || typeof target.showSaveFilePicker !== 'function') {
    return { status: 'unsupported' };
  }

  try {
    const handle = await target.showSaveFilePicker({
      suggestedName,
      types: SCENE_FILE_PICKER_TYPES,
    });
    const payload =
      typeof contentOrResolver === 'function'
        ? await contentOrResolver(handle.name)
        : contentOrResolver;
    const writable = await handle.createWritable();
    await writable.write(payload);
    await writable.close();
    return {
      status: 'ok',
      handle,
      name: handle.name,
    };
  } catch (err) {
    if (isAbortError(err)) {
      return { status: 'cancelled' };
    }
    return {
      status: 'error',
      message: formatErrorMessage(err),
    };
  }
}

export async function writeToLocalFileHandle(
  handle: LocalFileHandleLike,
  contentOrResolver:
    | LocalFileWritableData
    | (() => Promise<LocalFileWritableData> | LocalFileWritableData)
): Promise<WriteLocalFileResult> {
  try {
    if (typeof handle.queryPermission === 'function') {
      const current = await handle.queryPermission({ mode: 'readwrite' });
      if (current !== 'granted') {
        if (typeof handle.requestPermission !== 'function') {
          return { status: 'denied' };
        }
        const requested = await handle.requestPermission({ mode: 'readwrite' });
        if (requested !== 'granted') {
          return { status: 'denied' };
        }
      }
    }

    const payload =
      typeof contentOrResolver === 'function' ? await contentOrResolver() : contentOrResolver;
    const writable = await handle.createWritable();
    await writable.write(payload);
    await writable.close();
    return { status: 'ok' };
  } catch (err) {
    if (isAbortError(err)) {
      return { status: 'denied' };
    }
    return {
      status: 'error',
      message: formatErrorMessage(err),
    };
  }
}
