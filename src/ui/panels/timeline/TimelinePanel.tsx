import {
  Activity,
  ChevronDown,
  ChevronRight,
  Circle,
  Diamond,
  Maximize2,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Popover, Slider } from 'radix-ui';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY,
  ANIMATION_PROPERTY_META,
  TANGENT_MODE,
  type AnimationInterpolation,
  type AnimationPropertyPath,
  type AnimationTrack,
  type TangentMode,
} from '../../../editor/core/AnimationTypes';
import { NODE_KIND, is2DNodeKind, isLightNodeKind } from '../../../editor/core/PrimitiveTypes';
import type { KeyframeRef } from '../../../editor/controllers/TimelineController';
import { EditorTooltip } from '../../components/EditorTooltip';
import { SelectInput, type SelectOption } from '../../components/SelectInput';
import { useEditorApp } from '../../EditorAppContext';
import {
  useHierarchyRevision,
  useSelectedIds,
  useTimelinePlayback,
  useTimelineRevision,
} from '../../hooks/useEditorState';
import { getNodeKindUiMeta, NODE_KIND_ICON_TONE } from '../../nodeKindMeta';
import { SCENE_NODE_DRAG_MIME } from '../hierarchy/useHierarchyDragDrop';
import { UI2D_DRAG_MIME } from '../hierarchy/useHierarchyUI2DDragDrop';
import { TimelineCurveEditor } from './TimelineCurveEditor';
import {
  TimelineDopeSheet,
  parseKeyRefKey,
  type TimelineNodeGroupView,
  type TimelinePropertySubGroupView,
} from './TimelineDopeSheet';
import { TimelineRuler } from './TimelineRuler';
import styles from './TimelinePanel.module.css';

const TIMELINE_VIEW_MODE = Object.freeze({
  DOPE_SHEET: 'dopeSheet',
  CURVES: 'curves',
} as const);

type TimelineViewMode = (typeof TIMELINE_VIEW_MODE)[keyof typeof TIMELINE_VIEW_MODE];

const TRANSFORM_PROPERTIES: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.POS_X,
  ANIMATION_PROPERTY.POS_Y,
  ANIMATION_PROPERTY.POS_Z,
  ANIMATION_PROPERTY.ROT_X,
  ANIMATION_PROPERTY.ROT_Y,
  ANIMATION_PROPERTY.ROT_Z,
  ANIMATION_PROPERTY.SCALE_X,
  ANIMATION_PROPERTY.SCALE_Y,
  ANIMATION_PROPERTY.SCALE_Z,
];

const MATERIAL_PROPERTIES: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.MAT_OPACITY,
  ANIMATION_PROPERTY.MAT_ROUGHNESS,
  ANIMATION_PROPERTY.MAT_METALLIC,
  ANIMATION_PROPERTY.MAT_EMISSIVE_STRENGTH,
];

const UI2D_PROPERTIES: AnimationPropertyPath[] = [
  ANIMATION_PROPERTY.UI2D_X,
  ANIMATION_PROPERTY.UI2D_Y,
  ANIMATION_PROPERTY.UI2D_ROT,
  ANIMATION_PROPERTY.UI2D_SCALE_X,
  ANIMATION_PROPERTY.UI2D_SCALE_Y,
  ANIMATION_PROPERTY.UI2D_OPACITY,
];

const FPS_OPTIONS: SelectOption[] = [
  { value: '24', label: '24 fps' },
  { value: '30', label: '30 fps' },
  { value: '60', label: '60 fps' },
];

const INTERPOLATION_OPTIONS: SelectOption<AnimationInterpolation>[] = [
  { value: ANIMATION_INTERPOLATION.BEZIER, label: 'Bezier' },
  { value: ANIMATION_INTERPOLATION.LINEAR, label: 'Linear' },
  { value: ANIMATION_INTERPOLATION.STEP, label: 'Step' },
];

const TANGENT_MODE_OPTIONS: SelectOption<TangentMode>[] = [
  { value: TANGENT_MODE.AUTO, label: 'Auto' },
  { value: TANGENT_MODE.ALIGNED, label: 'Aligned' },
  { value: TANGENT_MODE.BROKEN, label: 'Broken' },
];

function resolveTrackSubGroup(property: AnimationPropertyPath): {
  key: string;
  label: string;
  channelLabel: string;
} {
  switch (property) {
    case ANIMATION_PROPERTY.POS_X:
      return { key: 'position', label: 'Position', channelLabel: 'X' };
    case ANIMATION_PROPERTY.POS_Y:
      return { key: 'position', label: 'Position', channelLabel: 'Y' };
    case ANIMATION_PROPERTY.POS_Z:
      return { key: 'position', label: 'Position', channelLabel: 'Z' };
    case ANIMATION_PROPERTY.ROT_X:
      return { key: 'rotation', label: 'Rotation', channelLabel: 'X' };
    case ANIMATION_PROPERTY.ROT_Y:
      return { key: 'rotation', label: 'Rotation', channelLabel: 'Y' };
    case ANIMATION_PROPERTY.ROT_Z:
      return { key: 'rotation', label: 'Rotation', channelLabel: 'Z' };
    case ANIMATION_PROPERTY.SCALE_X:
      return { key: 'scale', label: 'Scale', channelLabel: 'X' };
    case ANIMATION_PROPERTY.SCALE_Y:
      return { key: 'scale', label: 'Scale', channelLabel: 'Y' };
    case ANIMATION_PROPERTY.SCALE_Z:
      return { key: 'scale', label: 'Scale', channelLabel: 'Z' };
    case ANIMATION_PROPERTY.MAT_OPACITY:
    case ANIMATION_PROPERTY.MAT_ROUGHNESS:
    case ANIMATION_PROPERTY.MAT_METALLIC:
    case ANIMATION_PROPERTY.MAT_EMISSIVE_STRENGTH:
      return {
        key: 'material',
        label: 'Material',
        channelLabel: ANIMATION_PROPERTY_META[property].shortLabel,
      };
    case ANIMATION_PROPERTY.LIGHT_INTENSITY:
    case ANIMATION_PROPERTY.LIGHT_ELEVATION:
    case ANIMATION_PROPERTY.LIGHT_AZIMUTH:
      return {
        key: 'light',
        label: 'Light',
        channelLabel: ANIMATION_PROPERTY_META[property].shortLabel,
      };
    case ANIMATION_PROPERTY.CAMERA_FOV:
      return {
        key: 'camera',
        label: 'Camera',
        channelLabel: ANIMATION_PROPERTY_META[property].shortLabel,
      };
    case ANIMATION_PROPERTY.UI2D_X:
    case ANIMATION_PROPERTY.UI2D_Y:
    case ANIMATION_PROPERTY.UI2D_ROT:
    case ANIMATION_PROPERTY.UI2D_SCALE_X:
    case ANIMATION_PROPERTY.UI2D_SCALE_Y:
    case ANIMATION_PROPERTY.UI2D_OPACITY:
      return {
        key: 'ui2d',
        label: 'UI 2D',
        channelLabel: ANIMATION_PROPERTY_META[property].shortLabel,
      };
  }
}

type KeyAtTimeStatus = 'all' | 'partial' | 'none';

function getTracksKeyStatus(tracks: AnimationTrack[], time: number): KeyAtTimeStatus {
  if (tracks.length === 0) return 'none';
  let keyedCount = 0;
  for (let i = 0; i < tracks.length; i += 1) {
    const kfs = tracks[i].keyframes;
    for (let k = 0; k < kfs.length; k += 1) {
      if (Math.abs(kfs[k].time - time) <= 1e-4) {
        keyedCount += 1;
        break;
      }
    }
  }
  if (keyedCount === 0) return 'none';
  return keyedCount === tracks.length ? 'all' : 'partial';
}

function formatKeyTooltip(label: string, status: KeyAtTimeStatus, time: number): string {
  const t = `${time.toFixed(2)}s`;
  if (status === 'all') return `${label} — Keyed at ${t} (Click to update)`;
  if (status === 'partial') return `${label} — Partially keyed at ${t} (Click to key all)`;
  return `${label} — Set keyframe at ${t}`;
}

export function TimelinePanel() {
  const app = useEditorApp();
  const timelineRev = useTimelineRevision();
  const playback = useTimelinePlayback();
  const hierarchyRev = useHierarchyRevision();
  const selectedNodeIds = useSelectedIds();

  const [viewMode, setViewMode] = useState<TimelineViewMode>(TIMELINE_VIEW_MODE.DOPE_SHEET);
  const [pixelsPerSecond, setPixelsPerSecond] = useState(120);
  const [scrollTime, setScrollTime] = useState(0);
  const [canvasWidthPx, setCanvasWidthPx] = useState(600);
  const [collapsedNodes, setCollapsedNodes] = useState<Set<string>>(() => new Set());
  const [expandedSubGroups, setExpandedSubGroups] = useState<Set<string>>(() => new Set());
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [selectedKeyKeys, setSelectedKeyKeys] = useState<Set<string>>(() => new Set());
  const [addTrackOpen, setAddTrackOpen] = useState(false);
  const [isNodeDropActive, setIsNodeDropActive] = useState(false);
  const dragDepthRef = useRef(0);
  const [staticTime, setStaticTime] = useState(() => app.timeline.currentTime);
  const [durDraft, setDurDraft] = useState(() => String(app.timeline.activeClip.duration));
  const [keyTimeDraft, setKeyTimeDraft] = useState('');
  const [keyValDraft, setKeyValDraft] = useState('');

  const canvasAreaRef = useRef<HTMLDivElement | null>(null);
  const trackListRef = useRef<HTMLDivElement | null>(null);
  const dopeSheetScrollRef = useRef<HTMLDivElement | null>(null);
  const syncingScrollRef = useRef(false);
  const playheadRef = useRef<HTMLDivElement | null>(null);
  const timeReadoutRef = useRef<HTMLSpanElement | null>(null);
  const ppsRef = useRef(pixelsPerSecond);
  const scrollTimeRef = useRef(scrollTime);
  ppsRef.current = pixelsPerSecond;
  scrollTimeRef.current = scrollTime;

  void timelineRev;
  void hierarchyRev;

  const clip = app.timeline.activeClip;
  const clips = app.timeline.clips;

  const syncPlayheadDom = useCallback(
    (time: number, scrubbing = false) => {
      const x = (time - scrollTimeRef.current) * ppsRef.current;
      if (playheadRef.current) {
        playheadRef.current.style.transform = `translate3d(${x}px, 0, 0)`;
        playheadRef.current.style.opacity = x < -4 ? '0' : '1';
      }
      if (timeReadoutRef.current) {
        const frame = Math.round(time * clip.fps);
        timeReadoutRef.current.textContent = `${time.toFixed(2)}s · F${frame}`;
      }
      if (!app.timeline.isPlaying && !scrubbing) {
        setStaticTime(time);
      }
    },
    [app, clip.fps]
  );

  const handleTrackListScroll = useCallback((scrollTop: number) => {
    if (syncingScrollRef.current) return;
    const target = dopeSheetScrollRef.current;
    if (!target || Math.abs(target.scrollTop - scrollTop) < 0.5) return;
    syncingScrollRef.current = true;
    target.scrollTop = scrollTop;
    syncingScrollRef.current = false;
  }, []);

  const handleDopeSheetScroll = useCallback((scrollTop: number) => {
    if (syncingScrollRef.current) return;
    const target = trackListRef.current;
    if (!target || Math.abs(target.scrollTop - scrollTop) < 0.5) return;
    syncingScrollRef.current = true;
    target.scrollTop = scrollTop;
    syncingScrollRef.current = false;
  }, []);

  useEffect(() => {
    syncPlayheadDom(app.timeline.currentTime, false);
    return app.timeline.onTimeUpdate(syncPlayheadDom);
  }, [app, syncPlayheadDom, pixelsPerSecond, scrollTime]);

  useEffect(() => {
    if (!playback.isPlaying) {
      setStaticTime(app.timeline.currentTime);
    }
  }, [app, playback.isPlaying]);

  // Prune stale selected track/keyframe IDs after undo, track removal, or clip switch
  useEffect(() => {
    const validTrackIds = new Set<string>();
    const validKeyRefs = new Set<string>();
    for (let i = 0; i < clip.tracks.length; i += 1) {
      const tr = clip.tracks[i];
      validTrackIds.add(tr.id);
      for (let k = 0; k < tr.keyframes.length; k += 1) {
        validKeyRefs.add(`${tr.id}::${tr.keyframes[k].id}`);
      }
    }
    setSelectedTrackId((prev) => (prev && validTrackIds.has(prev) ? prev : null));
    setSelectedKeyKeys((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      for (const key of prev) {
        if (!validKeyRefs.has(key)) {
          changed = true;
          break;
        }
      }
      if (!changed) return prev;
      const next = new Set<string>();
      for (const key of prev) {
        if (validKeyRefs.has(key)) next.add(key);
      }
      return next;
    });
  }, [clip.id, clip.tracks, timelineRev]);

  useEffect(() => {
    const el = canvasAreaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (typeof w === 'number' && w > 0) setCanvasWidthPx(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const groups = useMemo<TimelineNodeGroupView[]>(() => {
    const byNode = new Map<string, TimelineNodeGroupView>();
    const subMaps = new Map<string, Map<string, TimelinePropertySubGroupView>>();
    for (let i = 0; i < clip.tracks.length; i += 1) {
      const track = clip.tracks[i];
      let group = byNode.get(track.nodeId);
      let subMap = subMaps.get(track.nodeId);
      if (!group || !subMap) {
        const obj = app.idMap.getObject<{ name?: string }>(track.nodeId);
        const nodeMeta = obj ? app.viewport.getNodeMetadata(obj) : null;
        group = {
          nodeId: track.nodeId,
          nodeName: obj?.name || track.nodeId.slice(0, 10),
          nodeKind: nodeMeta?.nodeKind,
          missing: !obj,
          collapsed: collapsedNodes.has(track.nodeId),
          tracks: [],
          subGroups: [],
        };
        subMap = new Map<string, TimelinePropertySubGroupView>();
        byNode.set(track.nodeId, group);
        subMaps.set(track.nodeId, subMap);
      }
      group.tracks.push(track);

      const subInfo = resolveTrackSubGroup(track.property);
      const subId = `${track.nodeId}:${subInfo.key}`;
      let sub = subMap.get(subInfo.key);
      if (!sub) {
        sub = {
          key: subInfo.key,
          label: subInfo.label,
          collapsed: !expandedSubGroups.has(subId),
          tracks: [],
        };
        subMap.set(subInfo.key, sub);
        group.subGroups.push(sub);
      }
      sub.tracks.push(track);
    }
    return Array.from(byNode.values());
  }, [app, clip.tracks, collapsedNodes, expandedSubGroups]);

  const clipOptions = useMemo<SelectOption[]>(
    () => clips.map((c) => ({ value: c.id, label: c.name })),
    [clips]
  );

  const primarySelectedKey = useMemo(() => {
    if (selectedKeyKeys.size !== 1) return null;
    const only = Array.from(selectedKeyKeys)[0];
    const ref = parseKeyRefKey(only);
    if (!ref) return null;
    const track = clip.tracks.find((t) => t.id === ref.trackId);
    const kf = track?.keyframes.find((k) => k.id === ref.keyframeId);
    if (!track || !kf) return null;
    return { track, kf };
  }, [clip.tracks, selectedKeyKeys]);

  useEffect(() => {
    setDurDraft(String(Number(clip.duration.toFixed(3))));
  }, [clip.id, clip.duration]);

  useEffect(() => {
    if (!primarySelectedKey) return;
    setKeyTimeDraft(String(Number(primarySelectedKey.kf.time.toFixed(3))));
    setKeyValDraft(String(Number(primarySelectedKey.kf.value.toFixed(3))));
  }, [
    primarySelectedKey?.track.id,
    primarySelectedKey?.kf.id,
    primarySelectedKey?.kf.time,
    primarySelectedKey?.kf.value,
  ]);

  const availableAddProperties = useMemo<AnimationPropertyPath[]>(() => {
    const targetId = selectedNodeIds[0];
    if (!targetId) return [];
    const obj = app.idMap.getObject(targetId);
    const meta = obj ? app.viewport.getNodeMetadata(obj) : null;
    if (is2DNodeKind(meta?.nodeKind)) {
      return UI2D_PROPERTIES;
    }
    const list: AnimationPropertyPath[] = [...TRANSFORM_PROPERTIES];
    if (meta?.nodeKind === NODE_KIND.CAMERA) {
      list.push(ANIMATION_PROPERTY.CAMERA_FOV);
    } else if (isLightNodeKind(meta?.nodeKind)) {
      list.push(ANIMATION_PROPERTY.LIGHT_INTENSITY);
      if (meta?.nodeKind === NODE_KIND.DIRECTIONAL_LIGHT) {
        list.push(ANIMATION_PROPERTY.LIGHT_ELEVATION, ANIMATION_PROPERTY.LIGHT_AZIMUTH);
      }
    } else if (app.hasMeshMaterial(targetId)) {
      list.push(...MATERIAL_PROPERTIES);
    }
    return list;
  }, [app, selectedNodeIds]);

  const groupedAddProperties = useMemo(() => {
    const sections: Array<{ key: string; label: string; props: AnimationPropertyPath[] }> = [];
    const byKey = new Map<string, { key: string; label: string; props: AnimationPropertyPath[] }>();
    for (let i = 0; i < availableAddProperties.length; i += 1) {
      const prop = availableAddProperties[i];
      const info = resolveTrackSubGroup(prop);
      let section = byKey.get(info.key);
      if (!section) {
        section = { key: info.key, label: info.label, props: [] };
        byKey.set(info.key, section);
        sections.push(section);
      }
      section.props.push(prop);
    }
    return sections;
  }, [availableAddProperties]);

  const selectedPrimaryObj = useMemo(() => {
    const id = selectedNodeIds[0];
    if (!id) return null;
    const obj = app.idMap.getObject<{ name?: string }>(id);
    if (!obj) return null;
    const meta = app.viewport.getNodeMetadata(obj);
    let primaryLabel = '+ Transform (All)';
    if (is2DNodeKind(meta?.nodeKind)) {
      primaryLabel = '+ UI 2D (All)';
    } else if (meta?.nodeKind === NODE_KIND.DIRECTIONAL_LIGHT) {
      primaryLabel = '+ Light (Intensity · Sun)';
    } else if (isLightNodeKind(meta?.nodeKind)) {
      primaryLabel = '+ Position & Intensity';
    } else if (meta?.nodeKind === NODE_KIND.CAMERA) {
      primaryLabel = '+ Transform & FOV';
    }
    return { id, name: obj.name || id.slice(0, 10), primaryLabel };
  }, [app, selectedNodeIds, hierarchyRev]);

  const resolveDefaultTracksForNode = useCallback(
    (nodeId: string): AnimationPropertyPath[] => {
      const obj = app.idMap.getObject(nodeId);
      const meta = obj ? app.viewport.getNodeMetadata(obj) : null;
      if (is2DNodeKind(meta?.nodeKind)) {
        return UI2D_PROPERTIES;
      }
      if (meta?.nodeKind === NODE_KIND.DIRECTIONAL_LIGHT) {
        return [
          ANIMATION_PROPERTY.LIGHT_INTENSITY,
          ANIMATION_PROPERTY.LIGHT_ELEVATION,
          ANIMATION_PROPERTY.LIGHT_AZIMUTH,
        ];
      }
      if (isLightNodeKind(meta?.nodeKind)) {
        return [
          ANIMATION_PROPERTY.POS_X,
          ANIMATION_PROPERTY.POS_Y,
          ANIMATION_PROPERTY.POS_Z,
          ANIMATION_PROPERTY.LIGHT_INTENSITY,
        ];
      }
      if (meta?.nodeKind === NODE_KIND.CAMERA) {
        return [
          ANIMATION_PROPERTY.POS_X,
          ANIMATION_PROPERTY.POS_Y,
          ANIMATION_PROPERTY.POS_Z,
          ANIMATION_PROPERTY.ROT_X,
          ANIMATION_PROPERTY.ROT_Y,
          ANIMATION_PROPERTY.ROT_Z,
          ANIMATION_PROPERTY.CAMERA_FOV,
        ];
      }
      return TRANSFORM_PROPERTIES;
    },
    [app]
  );

  const addDefaultTracksForNode = useCallback(
    (nodeId: string) => {
      const props = resolveDefaultTracksForNode(nodeId);
      if (props.length === 0) return;
      const t = app.timeline.currentTime;
      const ok = app.timeline.upsertKeyframesBatch(nodeId, props, t);
      if (ok) {
        const obj = app.idMap.getObject<{ name?: string }>(nodeId);
        app.notify(
          'info',
          `Added "${obj?.name || nodeId.slice(0, 10)}" to Timeline @ ${t.toFixed(2)}s`,
          'Timeline'
        );
      }
    },
    [app, resolveDefaultTracksForNode]
  );

  const isHierarchyNodeDrag = (event: ReactDragEvent): boolean => {
    const types = event.dataTransfer.types;
    return types.includes(SCENE_NODE_DRAG_MIME) || types.includes(UI2D_DRAG_MIME);
  };

  const handleBodyDragEnter = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!isHierarchyNodeDrag(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsNodeDropActive(true);
  };

  const handleBodyDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!isHierarchyNodeDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  };

  const handleBodyDragLeave = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!isHierarchyNodeDrag(event)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsNodeDropActive(false);
    }
  };

  const handleBodyDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    dragDepthRef.current = 0;
    setIsNodeDropActive(false);
    const nodeId =
      event.dataTransfer.getData(SCENE_NODE_DRAG_MIME) ||
      event.dataTransfer.getData(UI2D_DRAG_MIME);
    if (!nodeId) return;
    event.preventDefault();
    event.stopPropagation();
    addDefaultTracksForNode(nodeId);
  };

  const handleZoomWheel = useCallback(
    (event: ReactWheelEvent<HTMLDivElement>) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const el = canvasAreaRef.current;
      const rect = el?.getBoundingClientRect();
      const cursorX = rect ? Math.max(0, event.clientX - rect.left) : 0;
      const anchorTime = scrollTime + cursorX / pixelsPerSecond;
      const factor = event.deltaY < 0 ? 1.18 : 1 / 1.18;
      const nextPps = Math.max(24, Math.min(800, pixelsPerSecond * factor));
      const nextScroll = Math.max(0, anchorTime - cursorX / nextPps);
      setPixelsPerSecond(nextPps);
      setScrollTime(nextScroll);
    },
    [pixelsPerSecond, scrollTime]
  );

  const handleFrameAll = useCallback(() => {
    const safeWidth = Math.max(240, canvasWidthPx - 24);
    setScrollTime(0);
    setPixelsPerSecond(Math.max(24, Math.min(400, safeWidth / Math.max(0.5, clip.duration))));
  }, [canvasWidthPx, clip.duration]);

  const handleDeleteSelectedKeys = useCallback(() => {
    const refs: KeyframeRef[] = [];
    for (const key of selectedKeyKeys) {
      const parsed = parseKeyRefKey(key);
      if (parsed) refs.push(parsed);
    }
    if (refs.length > 0) {
      app.timeline.removeKeyframes(refs);
      setSelectedKeyKeys(new Set());
    }
  }, [app, selectedKeyKeys]);

  return (
    <div
      className={styles.root}
      data-testid="timeline-panel"
      tabIndex={-1}
      onKeyDown={(event) => {
        const target = event.target;
        if (
          target instanceof HTMLElement &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return;
        }
        if (event.key === 'Delete' || event.key === 'Backspace') {
          if (selectedKeyKeys.size > 0) {
            event.preventDefault();
            event.stopPropagation();
            handleDeleteSelectedKeys();
          }
        }
      }}
    >
      <div className={styles.toolbar}>
        <div className={styles.toolbarGroup}>
          <SelectInput
            value={clip.id}
            options={clipOptions}
            onChange={(nextId) => {
              app.timeline.setActiveClip(nextId);
              setSelectedTrackId(null);
              setSelectedKeyKeys(new Set());
            }}
            ariaLabel="Animation Clip"
            variant="compact"
            menuMinWidth={150}
          />
          <EditorTooltip content="New Animation Clip">
            <button
              type="button"
              className={styles.iconBtn}
              aria-label="New Animation Clip"
              onClick={() => app.timeline.createClip()}
            >
              <Plus size={13} />
            </button>
          </EditorTooltip>

          <span className={styles.divider} />

          <EditorTooltip content="Previous Keyframe (,)">
            <button
              type="button"
              className={styles.iconBtn}
              aria-label="Previous Keyframe"
              onClick={() => app.timeline.jumpToAdjacentKeyframe(-1)}
            >
              <SkipBack size={13} />
            </button>
          </EditorTooltip>
          <EditorTooltip content={playback.isPlaying ? 'Pause (Space)' : 'Play (Space)'}>
            <button
              type="button"
              className={
                playback.isPlaying ? `${styles.iconBtn} ${styles.iconBtnActive}` : styles.iconBtn
              }
              data-testid="timeline-play-btn"
              aria-label={playback.isPlaying ? 'Pause' : 'Play'}
              onClick={() => app.timeline.togglePlayPause()}
            >
              {playback.isPlaying ? <Pause size={13} /> : <Play size={13} />}
            </button>
          </EditorTooltip>
          <EditorTooltip content="Stop & Restore Pose">
            <button
              type="button"
              className={styles.iconBtn}
              data-testid="timeline-stop-btn"
              aria-label="Stop"
              onClick={() => app.timeline.stop()}
            >
              <Square size={12} />
            </button>
          </EditorTooltip>
          <EditorTooltip content="Next Keyframe (.)">
            <button
              type="button"
              className={styles.iconBtn}
              aria-label="Next Keyframe"
              onClick={() => app.timeline.jumpToAdjacentKeyframe(1)}
            >
              <SkipForward size={13} />
            </button>
          </EditorTooltip>
          <EditorTooltip content={clip.loop ? 'Loop: ON' : 'Loop: OFF'}>
            <button
              type="button"
              className={clip.loop ? `${styles.iconBtn} ${styles.iconBtnActive}` : styles.iconBtn}
              aria-label="Toggle Loop"
              aria-pressed={clip.loop}
              onClick={() => app.timeline.updateClipMeta({ loop: !clip.loop })}
            >
              <Repeat size={13} />
            </button>
          </EditorTooltip>

          <span ref={timeReadoutRef} className={styles.timeReadout} data-testid="timeline-readout">
            0.00s · F0
          </span>

          <EditorTooltip content="Auto-Key (Record changes at current time)">
            <button
              type="button"
              className={
                app.timeline.autoKeyEnabled
                  ? `${styles.iconBtn} ${styles.autoKeyActive}`
                  : styles.iconBtn
              }
              data-testid="timeline-autokey-btn"
              aria-pressed={app.timeline.autoKeyEnabled}
              onClick={() => app.timeline.setAutoKeyEnabled(!app.timeline.autoKeyEnabled)}
            >
              <Circle size={10} fill="currentColor" />
              <span>Auto</span>
            </button>
          </EditorTooltip>
        </div>

        <div className={styles.toolbarGroup}>
          <span className={styles.smallLabel}>Dur(s)</span>
          <input
            type="text"
            inputMode="decimal"
            className={styles.numInput}
            aria-label="Clip Duration"
            value={durDraft}
            onChange={(event) => setDurDraft(event.target.value)}
            onBlur={() => {
              const v = Number(durDraft.trim());
              if (Number.isFinite(v) && v >= 0.1) {
                app.timeline.updateClipMeta({ duration: v });
              } else {
                setDurDraft(String(Number(clip.duration.toFixed(3))));
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              } else if (event.key === 'Escape') {
                setDurDraft(String(Number(clip.duration.toFixed(3))));
                event.currentTarget.blur();
              }
            }}
          />
          <SelectInput
            value={String(clip.fps)}
            options={FPS_OPTIONS}
            onChange={(next) => app.timeline.updateClipMeta({ fps: Number(next) })}
            ariaLabel="FPS"
            variant="compact"
            menuMinWidth={88}
          />

          <span className={styles.divider} />

          <div className={styles.zoomGroup}>
            <EditorTooltip content="Zoom Out">
              <button
                type="button"
                className={styles.iconBtn}
                aria-label="Zoom Out"
                onClick={() =>
                  setPixelsPerSecond((prev) => Math.max(24, Math.round(prev / 1.25)))
                }
              >
                <ZoomOut size={15} />
              </button>
            </EditorTooltip>
            <EditorTooltip content="Timeline Zoom (Double-click to Frame All)">
              <Slider.Root
                className={styles.zoomSliderRoot}
                min={24}
                max={600}
                step={4}
                value={[Math.min(600, Math.round(pixelsPerSecond))]}
                aria-label="Timeline Zoom"
                onValueChange={(vals) => {
                  const next = vals[0];
                  if (typeof next === 'number' && Number.isFinite(next)) {
                    setPixelsPerSecond(next);
                  }
                }}
                onDoubleClick={handleFrameAll}
              >
                <Slider.Track className={styles.zoomSliderTrack}>
                  <Slider.Range className={styles.zoomSliderRange} />
                </Slider.Track>
                <Slider.Thumb className={styles.zoomSliderThumb} aria-label="Timeline Zoom" />
              </Slider.Root>
            </EditorTooltip>
            <EditorTooltip content="Zoom In">
              <button
                type="button"
                className={styles.iconBtn}
                aria-label="Zoom In"
                onClick={() =>
                  setPixelsPerSecond((prev) => Math.min(600, Math.round(prev * 1.25)))
                }
              >
                <ZoomIn size={15} />
              </button>
            </EditorTooltip>
            <EditorTooltip content="Frame All">
              <button
                type="button"
                className={styles.iconBtn}
                aria-label="Frame All"
                onClick={handleFrameAll}
              >
                <Maximize2 size={14} />
              </button>
            </EditorTooltip>
          </div>

          <EditorTooltip
            content={
              viewMode === TIMELINE_VIEW_MODE.CURVES
                ? 'Switch to Dope Sheet'
                : 'Switch to Curve Editor'
            }
          >
            <button
              type="button"
              className={
                viewMode === TIMELINE_VIEW_MODE.CURVES
                  ? `${styles.iconBtn} ${styles.iconBtnActive}`
                  : styles.iconBtn
              }
              data-testid="timeline-mode-curves"
              aria-label="Toggle Curve Editor"
              aria-pressed={viewMode === TIMELINE_VIEW_MODE.CURVES}
              onClick={() =>
                setViewMode((prev) =>
                  prev === TIMELINE_VIEW_MODE.CURVES
                    ? TIMELINE_VIEW_MODE.DOPE_SHEET
                    : TIMELINE_VIEW_MODE.CURVES
                )
              }
            >
              <Activity size={12} />
              <span>Curves</span>
            </button>
          </EditorTooltip>
        </div>
      </div>

      {primarySelectedKey ? (
        <div className={styles.keyInspectorBar} data-testid="timeline-key-inspector">
          <span className={styles.smallLabel}>
            {ANIMATION_PROPERTY_META[primarySelectedKey.track.property].label}
          </span>
          <span className={styles.smallLabel}>Time</span>
          <input
            type="text"
            inputMode="decimal"
            className={styles.numInput}
            aria-label="Keyframe Time"
            value={keyTimeDraft}
            onChange={(event) => setKeyTimeDraft(event.target.value)}
            onBlur={() => {
              const v = Number(keyTimeDraft.trim());
              if (Number.isFinite(v)) {
                app.timeline.updateKeyframeProps(primarySelectedKey.track.id, primarySelectedKey.kf.id, {
                  time: v,
                });
              } else {
                setKeyTimeDraft(String(Number(primarySelectedKey.kf.time.toFixed(3))));
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              } else if (event.key === 'Escape') {
                setKeyTimeDraft(String(Number(primarySelectedKey.kf.time.toFixed(3))));
                event.currentTarget.blur();
              }
            }}
          />
          <span className={styles.smallLabel}>Val</span>
          <input
            type="text"
            inputMode="decimal"
            className={styles.numInput}
            aria-label="Keyframe Value"
            value={keyValDraft}
            onChange={(event) => setKeyValDraft(event.target.value)}
            onBlur={() => {
              const v = Number(keyValDraft.trim());
              if (Number.isFinite(v)) {
                app.timeline.updateKeyframeProps(primarySelectedKey.track.id, primarySelectedKey.kf.id, {
                  value: v,
                });
              } else {
                setKeyValDraft(String(Number(primarySelectedKey.kf.value.toFixed(3))));
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              } else if (event.key === 'Escape') {
                setKeyValDraft(String(Number(primarySelectedKey.kf.value.toFixed(3))));
                event.currentTarget.blur();
              }
            }}
          />
          <SelectInput
            value={primarySelectedKey.kf.interpolation}
            options={INTERPOLATION_OPTIONS}
            onChange={(next) => {
              app.timeline.updateKeyframeProps(
                primarySelectedKey.track.id,
                primarySelectedKey.kf.id,
                { interpolation: next }
              );
            }}
            ariaLabel="Interpolation"
            variant="compact"
            menuMinWidth={96}
          />
          {primarySelectedKey.kf.interpolation === ANIMATION_INTERPOLATION.BEZIER ? (
            <SelectInput
              value={primarySelectedKey.kf.tangentMode}
              options={TANGENT_MODE_OPTIONS}
              onChange={(next) => {
                app.timeline.updateKeyframeProps(
                  primarySelectedKey.track.id,
                  primarySelectedKey.kf.id,
                  { tangentMode: next }
                );
              }}
              ariaLabel="Tangent Mode"
              variant="compact"
              menuMinWidth={96}
            />
          ) : null}
          <button
            type="button"
            className={styles.iconBtn}
            title="Delete Selected Keyframe"
            onClick={handleDeleteSelectedKeys}
          >
            <Trash2 size={12} />
          </button>
        </div>
      ) : null}

      <div
        className={`${styles.body} ${styles.bodyDropActive}`}
        onDragEnter={handleBodyDragEnter}
        onDragOver={handleBodyDragOver}
        onDragLeave={handleBodyDragLeave}
        onDrop={handleBodyDrop}
      >
        {isNodeDropActive ? (
          <div className={styles.dropOverlay} data-testid="timeline-drop-overlay">
            Drop object to add tracks to Timeline
          </div>
        ) : null}
        <div className={styles.sidebar}>
          <div className={styles.sidebarHeader}>
            <span>Tracks ({clip.tracks.length})</span>
            <Popover.Root open={addTrackOpen} onOpenChange={setAddTrackOpen}>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  className={styles.addTrackTriggerBtn}
                  data-testid="timeline-add-track-btn"
                  title={
                    selectedPrimaryObj
                      ? `Add Track for ${selectedPrimaryObj.name}`
                      : 'Select an object in Scene first'
                  }
                  disabled={!selectedPrimaryObj}
                >
                  <Plus size={11} />
                  <span>Track</span>
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  className={styles.addTrackPopover}
                  side="top"
                  align="end"
                  sideOffset={6}
                >
                  {selectedPrimaryObj ? (
                    <>
                      <button
                        type="button"
                        className={`${styles.addTrackItem} ${styles.addTrackPrimaryItem}`}
                        data-testid="timeline-add-default-tracks-btn"
                        onClick={() => {
                          addDefaultTracksForNode(selectedPrimaryObj.id);
                          setAddTrackOpen(false);
                        }}
                      >
                        <span>{selectedPrimaryObj.primaryLabel}</span>
                        <span className={styles.smallLabel}>{selectedPrimaryObj.name}</span>
                      </button>
                      <div className={styles.addTrackDivider} />
                    </>
                  ) : null}
                  {groupedAddProperties.map((section, sectionIdx) => (
                    <div key={section.key}>
                      {sectionIdx > 0 ? <div className={styles.addTrackDivider} /> : null}
                      <div className={styles.addTrackGroupLabel}>{section.label}</div>
                      {section.props.map((prop) => {
                        const meta = ANIMATION_PROPERTY_META[prop];
                        return (
                          <button
                            key={prop}
                            type="button"
                            className={styles.addTrackItem}
                            onClick={() => {
                              const nodeId = selectedNodeIds[0];
                              if (!nodeId) return;
                              app.timeline.upsertKeyframe(nodeId, prop, app.timeline.currentTime);
                              setAddTrackOpen(false);
                            }}
                          >
                            <span>{meta.label}</span>
                            <span
                              className={styles.channelDot}
                              style={{ backgroundColor: meta.channelColor }}
                            />
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>

          <div
            ref={trackListRef}
            className={styles.trackList}
            onScroll={(event) => handleTrackListScroll(event.currentTarget.scrollTop)}
          >
            {groups.length === 0 ? (
              <div className={styles.emptyState}>
                <span>No animation tracks yet.</span>
                {selectedPrimaryObj ? (
                  <button
                    type="button"
                    className={styles.emptyCtaBtn}
                    data-testid="timeline-empty-add-btn"
                    onClick={() => addDefaultTracksForNode(selectedPrimaryObj.id)}
                  >
                    <Plus size={12} />
                    <span>Add &ldquo;{selectedPrimaryObj.name}&rdquo;</span>
                  </button>
                ) : (
                  <span>Select an object or drag from Hierarchy.</span>
                )}
              </div>
            ) : (
              groups.map((group) => {
                const nodeKeyStatus = getTracksKeyStatus(group.tracks, staticTime);
                const kindUi = getNodeKindUiMeta(group.nodeKind);
                const NodeKindIcon = kindUi.icon;
                const toneClass =
                  kindUi.iconTone !== NODE_KIND_ICON_TONE.DEFAULT
                    ? styles[`nodeKindIcon_${kindUi.iconTone}`]
                    : '';
                return (
                  <div key={group.nodeId}>
                    <div className={styles.nodeGroupRow}>
                      <button
                        type="button"
                        className={styles.nodeGroupBtn}
                        onClick={() => {
                          setCollapsedNodes((prev) => {
                            const next = new Set(prev);
                            if (next.has(group.nodeId)) next.delete(group.nodeId);
                            else next.add(group.nodeId);
                            return next;
                          });
                        }}
                      >
                        {group.collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                        <NodeKindIcon
                          size={12}
                          className={`${styles.nodeKindIcon} ${toneClass}`}
                          aria-hidden="true"
                        />
                        <span className={styles.nodeGroupName}>{group.nodeName}</span>
                      </button>
                      {group.missing ? <span className={styles.missingTag}>Missing</span> : null}
                      <span className={styles.trackActions}>
                        <EditorTooltip
                          content={formatKeyTooltip(group.nodeName, nodeKeyStatus, staticTime)}
                        >
                          <button
                            type="button"
                            className={[
                              styles.miniBtn,
                              nodeKeyStatus === 'all' ? styles.keyBtnActive : '',
                              nodeKeyStatus === 'partial' ? styles.keyBtnPartial : '',
                              nodeKeyStatus === 'none' ? styles.keyBtnIdle : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            aria-label={`Keyframe ${group.nodeName}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              app.timeline.upsertKeyframesBatch(
                                group.nodeId,
                                group.tracks.map((tr) => tr.property),
                                app.timeline.currentTime
                              );
                            }}
                          >
                            <Diamond
                              size={10}
                              fill={nodeKeyStatus === 'all' ? 'currentColor' : 'none'}
                            />
                          </button>
                        </EditorTooltip>
                        <EditorTooltip content={`Remove all ${group.nodeName} tracks`}>
                          <button
                            type="button"
                            className={styles.miniBtn}
                            aria-label={`Remove ${group.nodeName} tracks`}
                            onClick={(event) => {
                              event.stopPropagation();
                              app.timeline.removeTracks(group.tracks.map((tr) => tr.id));
                            }}
                          >
                            <Trash2 size={11} />
                          </button>
                        </EditorTooltip>
                      </span>
                    </div>

                    {!group.collapsed
                      ? group.subGroups.map((sub) => {
                          const subId = `${group.nodeId}:${sub.key}`;
                          const subKeyStatus = getTracksKeyStatus(sub.tracks, staticTime);
                          return (
                            <div key={subId}>
                              <div className={styles.subGroupRow}>
                                <button
                                  type="button"
                                  className={styles.nodeGroupBtn}
                                  onClick={() => {
                                    setExpandedSubGroups((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(subId)) next.delete(subId);
                                      else next.add(subId);
                                      return next;
                                    });
                                  }}
                                >
                                  {sub.collapsed ? (
                                    <ChevronRight size={11} />
                                  ) : (
                                    <ChevronDown size={11} />
                                  )}
                                  <span className={styles.nodeGroupName}>{sub.label}</span>
                                </button>
                                <span className={styles.trackActions}>
                                  <EditorTooltip
                                    content={formatKeyTooltip(sub.label, subKeyStatus, staticTime)}
                                  >
                                    <button
                                      type="button"
                                      className={[
                                        styles.miniBtn,
                                        subKeyStatus === 'all' ? styles.keyBtnActive : '',
                                        subKeyStatus === 'partial' ? styles.keyBtnPartial : '',
                                        subKeyStatus === 'none' ? styles.keyBtnIdle : '',
                                      ]
                                        .filter(Boolean)
                                        .join(' ')}
                                      aria-label={`Keyframe ${sub.label}`}
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        app.timeline.upsertKeyframesBatch(
                                          group.nodeId,
                                          sub.tracks.map((tr) => tr.property),
                                          app.timeline.currentTime
                                        );
                                      }}
                                    >
                                      <Diamond
                                        size={10}
                                        fill={subKeyStatus === 'all' ? 'currentColor' : 'none'}
                                      />
                                    </button>
                                  </EditorTooltip>
                                  <EditorTooltip content={`Remove ${sub.label} tracks`}>
                                    <button
                                      type="button"
                                      className={styles.miniBtn}
                                      aria-label={`Remove ${sub.label} tracks`}
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        app.timeline.removeTracks(sub.tracks.map((tr) => tr.id));
                                      }}
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  </EditorTooltip>
                                </span>
                              </div>

                              {!sub.collapsed
                                ? sub.tracks.map((track) => {
                                    const meta = ANIMATION_PROPERTY_META[track.property];
                                    const subInfo = resolveTrackSubGroup(track.property);
                                    const isSelected = selectedTrackId === track.id;
                                    const chStatus = getTracksKeyStatus([track], staticTime);
                                    const rowCls = isSelected
                                      ? `${styles.trackRow} ${styles.trackRowSelected}`
                                      : styles.trackRow;
                                    return (
                                      <div
                                        key={track.id}
                                        className={rowCls}
                                        onClick={() => setSelectedTrackId(track.id)}
                                      >
                                        <span className={styles.trackLabelWrap}>
                                          <span
                                            className={styles.channelDot}
                                            style={{ backgroundColor: meta.channelColor }}
                                          />
                                          <span className={styles.trackName}>
                                            {subInfo.channelLabel}
                                          </span>
                                        </span>
                                        <span className={styles.trackActions}>
                                          <EditorTooltip
                                            content={formatKeyTooltip(
                                              meta.label,
                                              chStatus,
                                              staticTime
                                            )}
                                          >
                                            <button
                                              type="button"
                                              className={
                                                chStatus === 'all'
                                                  ? `${styles.miniBtn} ${styles.keyBtnActive}`
                                                  : `${styles.miniBtn} ${styles.keyBtnIdle}`
                                              }
                                              aria-label={`Keyframe ${meta.label}`}
                                              onClick={(event) => {
                                                event.stopPropagation();
                                                app.timeline.upsertKeyframe(
                                                  track.nodeId,
                                                  track.property,
                                                  app.timeline.currentTime
                                                );
                                              }}
                                            >
                                              <Diamond
                                                size={10}
                                                fill={chStatus === 'all' ? 'currentColor' : 'none'}
                                              />
                                            </button>
                                          </EditorTooltip>
                                          <EditorTooltip content="Remove Track">
                                            <button
                                              type="button"
                                              className={styles.miniBtn}
                                              aria-label={`Remove ${meta.label} Track`}
                                              onClick={(event) => {
                                                event.stopPropagation();
                                                app.timeline.removeTrack(track.id);
                                              }}
                                            >
                                              <Trash2 size={11} />
                                            </button>
                                          </EditorTooltip>
                                        </span>
                                      </div>
                                    );
                                  })
                                : null}
                            </div>
                          );
                        })
                      : null}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div ref={canvasAreaRef} className={styles.canvasArea}>
          <TimelineRuler
            duration={clip.duration}
            pixelsPerSecond={pixelsPerSecond}
            scrollTime={scrollTime}
            widthPx={canvasWidthPx}
            onSeek={(t, scrubbing) => app.timeline.seek(t, { scrubbing })}
            onZoomWheel={handleZoomWheel}
          />

          <div ref={playheadRef} className={styles.playheadLine}>
            <div className={styles.playheadHead} />
          </div>

          {viewMode === TIMELINE_VIEW_MODE.DOPE_SHEET ? (
            <TimelineDopeSheet
              groups={groups}
              duration={clip.duration}
              fps={clip.fps}
              pixelsPerSecond={pixelsPerSecond}
              scrollTime={scrollTime}
              selectedTrackId={selectedTrackId}
              selectedKeyKeys={selectedKeyKeys}
              onSelectTrack={setSelectedTrackId}
              onSelectKeys={setSelectedKeyKeys}
              onMoveKeys={(moves, mergeKey, dedupe) =>
                app.timeline.moveKeyframes(moves, mergeKey, dedupe)
              }
              onCommitKeyDrag={(refs, mergeKey) =>
                app.timeline.dedupeKeyframeCollisions(refs, mergeKey)
              }
              onDuplicateKeys={(refs, offset, mergeKey) =>
                app.timeline.duplicateKeyframes(refs, offset, mergeKey)
              }
              onPanScrollTime={setScrollTime}
              onZoomWheel={handleZoomWheel}
              scrollContainerRef={dopeSheetScrollRef}
              onVerticalScroll={handleDopeSheetScroll}
            />
          ) : (
            <TimelineCurveEditor
              tracks={clip.tracks}
              duration={clip.duration}
              fps={clip.fps}
              pixelsPerSecond={pixelsPerSecond}
              scrollTime={scrollTime}
              selectedTrackId={selectedTrackId}
              selectedKeyKeys={selectedKeyKeys}
              onSelectTrack={setSelectedTrackId}
              onSelectKeys={setSelectedKeyKeys}
              onMoveKeys={(moves, mergeKey, dedupe) =>
                app.timeline.moveKeyframes(moves, mergeKey, dedupe)
              }
              onCommitKeyDrag={(refs, mergeKey) =>
                app.timeline.dedupeKeyframeCollisions(refs, mergeKey)
              }
              onUpdateTangent={(trackId, keyframeId, patch, mergeKey) =>
                app.timeline.updateKeyframeProps(trackId, keyframeId, patch, mergeKey)
              }
              onApplyEasingPreset={(refs, preset) => app.timeline.applyEasingPreset(refs, preset)}
              onLivePreviewSeek={() => app.timeline.evaluateAt(app.timeline.currentTime)}
              onPanScrollTime={setScrollTime}
              onZoomWheel={handleZoomWheel}
            />
          )}
        </div>
      </div>
    </div>
  );
}
