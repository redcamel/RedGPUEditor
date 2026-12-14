import { describe, expect, it, vi } from 'vitest';
import { AutoSaveStore } from '../../../src/editor/serialization/AutoSaveStore';
import {
  isFileSystemAccessSupported,
  isLocalFileHandleLike,
  openLocalSceneFilePicker,
  saveLocalSceneFilePicker,
  stripSceneFileExtension,
  writeToLocalFileHandle,
  type FileSystemPickerWindow,
  type LocalFileHandleLike,
  type LocalFilePermissionState,
} from '../../../src/editor/serialization/LocalSceneFileBridge';

function createMockHandle(options?: {
  name?: string;
  text?: string;
  queryState?: LocalFilePermissionState;
  requestState?: LocalFilePermissionState;
}): {
  handle: LocalFileHandleLike;
  written: string[];
  closedCount: { value: number };
} {
  const written: string[] = [];
  const closedCount = { value: 0 };
  const handle: LocalFileHandleLike = {
    name: options?.name ?? 'showroom.redgpu.json',
    getFile: async () => ({
      text: async () => options?.text ?? '{"schemaVersion":"1.3.0"}',
    }),
    createWritable: async () => ({
      write: async (data: string) => {
        written.push(data);
      },
      close: async () => {
        closedCount.value += 1;
      },
    }),
    queryPermission: async () => options?.queryState ?? 'granted',
    requestPermission: async () => options?.requestState ?? 'granted',
  };
  return { handle, written, closedCount };
}

describe('LocalSceneFileBridge', () => {
  it('detects File System Access API support accurately', () => {
    expect(isFileSystemAccessSupported(null)).toBe(false);
    expect(isFileSystemAccessSupported({})).toBe(false);
    expect(
      isFileSystemAccessSupported({
        showOpenFilePicker: async () => [],
      })
    ).toBe(false);
    expect(
      isFileSystemAccessSupported({
        showOpenFilePicker: async () => [],
        showSaveFilePicker: async () => createMockHandle().handle,
      })
    ).toBe(true);
  });

  it('strips .redgpu.json and .json extensions cleanly', () => {
    expect(stripSceneFileExtension('Showroom.redgpu.json')).toBe('Showroom');
    expect(stripSceneFileExtension('my_scene.JSON')).toBe('my_scene');
    expect(stripSceneFileExtension('PlainName')).toBe('PlainName');
    expect(stripSceneFileExtension('.json')).toBe('.json');
  });

  it('validates file handle duck-typing safely', () => {
    const { handle } = createMockHandle();
    expect(isLocalFileHandleLike(handle)).toBe(true);
    expect(isLocalFileHandleLike(null)).toBe(false);
    expect(isLocalFileHandleLike({ name: 'a.json' })).toBe(false);
  });

  it('opens local scene files and handles unsupported / AbortError gracefully', async () => {
    expect(await openLocalSceneFilePicker({})).toEqual({ status: 'unsupported' });

    const abortErr = new DOMException('User cancelled', 'AbortError');
    const cancelWin: FileSystemPickerWindow = {
      showOpenFilePicker: async () => {
        throw abortErr;
      },
    };
    expect(await openLocalSceneFilePicker(cancelWin)).toEqual({ status: 'cancelled' });

    const { handle } = createMockHandle({ name: 'demo.redgpu.json', text: '{"ok":true}' });
    const okWin: FileSystemPickerWindow = {
      showOpenFilePicker: async () => [handle],
    };
    const res = await openLocalSceneFilePicker(okWin);
    expect(res.status).toBe('ok');
    if (res.status === 'ok') {
      expect(res.name).toBe('demo.redgpu.json');
      expect(res.text).toBe('{"ok":true}');
      expect(res.handle).toBe(handle);
    }
  });

  it('saves via picker and handles unsupported / AbortError gracefully', async () => {
    expect(await saveLocalSceneFilePicker({}, 'scene.redgpu.json', '{}')).toEqual({
      status: 'unsupported',
    });

    const cancelWin: FileSystemPickerWindow = {
      showSaveFilePicker: async () => {
        throw new DOMException('Cancelled', 'AbortError');
      },
    };
    expect(await saveLocalSceneFilePicker(cancelWin, 'scene.redgpu.json', '{}')).toEqual({
      status: 'cancelled',
    });

    const { handle, written, closedCount } = createMockHandle({ name: 'saved.redgpu.json' });
    const okWin: FileSystemPickerWindow = {
      showSaveFilePicker: async () => handle,
    };
    const res = await saveLocalSceneFilePicker(okWin, 'saved.redgpu.json', '{"v":1}');
    expect(res).toEqual({ status: 'ok', handle, name: 'saved.redgpu.json' });
    expect(written).toEqual(['{"v":1}']);
    expect(closedCount.value).toBe(1);
  });

  it('writes directly to an existing handle with permission checks', async () => {
    const granted = createMockHandle({ queryState: 'granted' });
    expect(await writeToLocalFileHandle(granted.handle, 'abc')).toEqual({ status: 'ok' });
    expect(granted.written).toEqual(['abc']);
    expect(granted.closedCount.value).toBe(1);

    const promptThenGrant = createMockHandle({ queryState: 'prompt', requestState: 'granted' });
    const reqSpy = vi.spyOn(promptThenGrant.handle, 'requestPermission' as never);
    expect(await writeToLocalFileHandle(promptThenGrant.handle, 'def')).toEqual({ status: 'ok' });
    expect(reqSpy).toHaveBeenCalledTimes(1);
    expect(promptThenGrant.written).toEqual(['def']);

    const denied = createMockHandle({ queryState: 'prompt', requestState: 'denied' });
    expect(await writeToLocalFileHandle(denied.handle, 'ghi')).toEqual({ status: 'denied' });
    expect(denied.written).toEqual([]);
  });

  it('persists and clears file handles in AutoSaveStore', async () => {
    const store = new AutoSaveStore();
    const { handle } = createMockHandle({ name: 'persisted.redgpu.json' });
    expect(await store.loadFileHandle()).toBeNull();
    await store.saveFileHandle(handle);
    expect(await store.loadFileHandle()).toBe(handle);
    await store.clearFileHandle();
    expect(await store.loadFileHandle()).toBeNull();
  });
});
