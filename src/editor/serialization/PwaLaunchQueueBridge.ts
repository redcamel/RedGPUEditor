import { isLocalFileHandleLike, type LocalFileHandleLike } from './LocalSceneFileBridge';

export interface LaunchParamsLike {
  files?: unknown[];
}

export interface LaunchQueueLike {
  setConsumer: (consumer: (params: LaunchParamsLike) => void) => void;
}

export interface LaunchQueueWindow {
  launchQueue?: LaunchQueueLike;
}

export function attachPwaLaunchQueue(
  onLaunchFile: (handle: LocalFileHandleLike) => void,
  win?: LaunchQueueWindow | null
): boolean {
  const target =
    win !== undefined
      ? win
      : typeof window !== 'undefined'
        ? (window as LaunchQueueWindow)
        : null;

  if (!target?.launchQueue || typeof target.launchQueue.setConsumer !== 'function') {
    return false;
  }

  target.launchQueue.setConsumer((params) => {
    const files = params?.files;
    if (!Array.isArray(files) || files.length === 0) return;
    for (let i = 0; i < files.length; i += 1) {
      const candidate = files[i];
      if (isLocalFileHandleLike(candidate)) {
        onLaunchFile(candidate);
        return;
      }
    }
  });
  return true;
}
