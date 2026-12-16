import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
} from 'react';
import {
  ANIMATION_PROPERTY,
  type AnimationPropertyPath,
} from '../../../editor/core/AnimationTypes';
import { NODE_KIND, is2DNodeKind, isLightNodeKind } from '../../../editor/core/PrimitiveTypes';
import type { KeyframeRef } from '../../../editor/controllers/TimelineController';
import type { SelectOption } from '../../components/inputs/SelectInput';
import { useEditorApp } from '../../EditorAppContext';
import {
  useHierarchyRevision,
  useSelectedIds,
  useTimelinePlayback,
  useTimelineRevision,
} from '../../hooks/useEditorState';
import { SCENE_NODE_DRAG_MIME } from '../hierarchy/useHierarchyDragDrop';
import { UI2D_DRAG_MIME } from '../hierarchy/useHierarchyUI2DDragDrop';
import { TimelineCurveEditor } from './TimelineCurveEditor';
import {
  TimelineDopeSheet,
  parseKeyRefKey,
  type TimelineNodeGroupView,
  type TimelinePropertySubGroupView,
} from './TimelineDopeSheet';
import { TimelineKeyInspectorBar } from './TimelineKeyInspectorBar';
import { TimelineRuler } from './TimelineRuler';
import { TimelineToolbar } from './TimelineToolbar';
import {
  TimelineTrackSidebar,
  type AddPropertySection,
  type SelectedPrimaryObjectSummary,
} from './TimelineTrackSidebar';
import {
  MATERIAL_PROPERTIES,
  TIMELINE_VIEW_MODE,
  TRANSFORM_PROPERTIES,
  UI2D_PROPERTIES,
  resolveTrackSubGroup,
  type TimelineViewMode,
} from './timelineTrackMeta';
import styles from './TimelinePanel.module.css';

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
  const [isNodeDropActive, setIsNodeDropActive] = useState(false);
  const [staticTime, setStaticTime] = useState(() => app.timeline.currentTime);

  const dragDepthRef = useRef(0);
  const panelRootRef = useRef<HTMLDivElement | null>(null);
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
  }, [app, clip.tracks, collapsedNodes, expandedSubGroups, hierarchyRev]);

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

  const groupedAddProperties = useMemo<AddPropertySection[]>(() => {
    const sections: AddPropertySection[] = [];
    const byKey = new Map<string, AddPropertySection>();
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

  const selectedPrimaryObj = useMemo<SelectedPrimaryObjectSummary | null>(() => {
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

  useEffect(() => {
    const rootEl = panelRootRef.current;
    if (!rootEl) return;
    const handleNativeWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      const canvasEl = canvasAreaRef.current;
      const rect = canvasEl?.getBoundingClientRect();
      const curPps = ppsRef.current;
      const curScroll = scrollTimeRef.current;
      const cursorX = rect ? Math.max(0, event.clientX - rect.left) : 0;
      const anchorTime = curScroll + cursorX / curPps;
      const factor = event.deltaY < 0 ? 1.18 : 1 / 1.18;
      const nextPps = Math.max(24, Math.min(600, curPps * factor));
      const nextScroll = Math.max(0, anchorTime - cursorX / nextPps);
      setPixelsPerSecond(nextPps);
      setScrollTime(nextScroll);
    };
    rootEl.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      rootEl.removeEventListener('wheel', handleNativeWheel);
    };
  }, []);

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
      ref={panelRootRef}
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
      <TimelineToolbar
        clip={clip}
        clipOptions={clipOptions}
        isPlaying={playback.isPlaying}
        autoKeyEnabled={app.timeline.autoKeyEnabled}
        pixelsPerSecond={pixelsPerSecond}
        viewMode={viewMode}
        timeReadoutRef={timeReadoutRef}
        onSelectClip={(nextId) => {
          app.timeline.setActiveClip(nextId);
          setSelectedTrackId(null);
          setSelectedKeyKeys(new Set());
        }}
        onCreateClip={() => app.timeline.createClip()}
        onJumpAdjacentKey={(dir) => app.timeline.jumpToAdjacentKeyframe(dir)}
        onTogglePlayPause={() => app.timeline.togglePlayPause()}
        onStop={() => app.timeline.stop()}
        onToggleLoop={() => app.timeline.updateClipMeta({ loop: !clip.loop })}
        onToggleAutoKey={() => app.timeline.setAutoKeyEnabled(!app.timeline.autoKeyEnabled)}
        onChangeDuration={(duration) => app.timeline.updateClipMeta({ duration })}
        onChangeFps={(fps) => app.timeline.updateClipMeta({ fps })}
        onChangeZoom={setPixelsPerSecond}
        onFrameAll={handleFrameAll}
        onToggleViewMode={() =>
          setViewMode((prev) =>
            prev === TIMELINE_VIEW_MODE.CURVES
              ? TIMELINE_VIEW_MODE.DOPE_SHEET
              : TIMELINE_VIEW_MODE.CURVES
          )
        }
      />

      <TimelineKeyInspectorBar
        track={primarySelectedKey?.track ?? null}
        keyframe={primarySelectedKey?.kf ?? null}
        selectedCount={selectedKeyKeys.size}
        onUpdateProps={(trackId, keyframeId, patch) =>
          app.timeline.updateKeyframeProps(trackId, keyframeId, patch)
        }
        onDelete={handleDeleteSelectedKeys}
      />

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

        <TimelineTrackSidebar
          totalTrackCount={clip.tracks.length}
          groups={groups}
          selectedPrimaryObj={selectedPrimaryObj}
          groupedAddProperties={groupedAddProperties}
          selectedTrackId={selectedTrackId}
          staticTime={staticTime}
          trackListRef={trackListRef}
          onScrollTrackList={handleTrackListScroll}
          onAddDefaultTracks={addDefaultTracksForNode}
          onAddSingleProperty={(nodeId, prop) =>
            app.timeline.upsertKeyframe(nodeId, prop, app.timeline.currentTime)
          }
          onToggleNodeCollapsed={(nodeId) =>
            setCollapsedNodes((prev) => {
              const next = new Set(prev);
              if (next.has(nodeId)) next.delete(nodeId);
              else next.add(nodeId);
              return next;
            })
          }
          onToggleSubGroupExpanded={(subId) =>
            setExpandedSubGroups((prev) => {
              const next = new Set(prev);
              if (next.has(subId)) next.delete(subId);
              else next.add(subId);
              return next;
            })
          }
          onSelectTrack={setSelectedTrackId}
          onKeyframeBatch={(nodeId, properties) =>
            app.timeline.upsertKeyframesBatch(nodeId, properties, app.timeline.currentTime)
          }
          onKeyframeSingle={(nodeId, property) =>
            app.timeline.upsertKeyframe(nodeId, property, app.timeline.currentTime)
          }
          onRemoveTracks={(trackIds) => app.timeline.removeTracks(trackIds)}
        />

        <div ref={canvasAreaRef} className={styles.canvasArea}>
          <TimelineRuler
            duration={clip.duration}
            pixelsPerSecond={pixelsPerSecond}
            scrollTime={scrollTime}
            widthPx={canvasWidthPx}
            onSeek={(t, scrubbing) => app.timeline.seek(t, { scrubbing })}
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
            />
          )}
        </div>
      </div>
    </div>
  );
}
