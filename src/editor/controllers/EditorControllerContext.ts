import type { AssetImporter } from '../assets/AssetImporter';
import type { AssetRegistry } from '../core/AssetRegistry';
import type { BackgroundTaskTracker } from '../core/BackgroundTaskTracker';
import type { EditorEventBus } from '../core/EditorEventBus';
import type { EditorObjectIdMap } from '../core/EditorObjectIdMap';
import type { EditorState } from '../core/EditorState';
import type { HistoryManager } from '../core/HistoryManager';
import type { SceneNodeMeta } from '../core/SceneNodeMeta';
import type { ViewportBridge } from '../viewport/ViewportBridge';

export interface EditorControllerContext {
  eventBus: EditorEventBus;
  state: EditorState;
  history: HistoryManager;
  idMap: EditorObjectIdMap;
  assetRegistry: AssetRegistry;
  assetImporter: AssetImporter;
  tasks: BackgroundTaskTracker;
  nodeMeta: SceneNodeMeta;
  viewport: ViewportBridge;
  syncAssetUsage: (emitAlways?: boolean) => void;
  handleNodeDetached: (node: object) => void;
  unregisterSubtreeIds: (node: object, explicitId?: string) => void;
  isEffectivelyLocked: (node: object) => boolean;
}
