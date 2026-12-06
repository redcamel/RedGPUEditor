import { useSyncExternalStore } from 'react';
import { getPresetRevision, subscribePresetStore } from '../../editor/core/PresetStore';

export function usePresetRevision(): number {
  return useSyncExternalStore(subscribePresetStore, getPresetRevision, getPresetRevision);
}
