import {
  Activity,
  ChevronDown,
  ChevronRight,
  Circle,
  Diamond,
  Eye,
  EyeOff,
  List,
  Maximize2,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
} from 'lucide-react';
import { Popover } from 'radix-ui';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  ANIMATION_INTERPOLATION,
  ANIMATION_PROPERTY,
  ANIMATION_PROPERTY_META,
  TANGENT_MODE,
  type AnimationInterpolation,
  type AnimationPropertyPath,
  type TangentMode,
} from '../../../editor/core/AnimationTypes';
import { NODE_KIND, is2DNodeKind, isLightNodeKind } from '../../../editor/core/PrimitiveTypes';
import type { KeyframeRef } from '../../../editor/controllers/TimelineController';
import { EditorTooltip } from '../../components/EditorTooltip';
import { useEditorApp } from '../../EditorAppContext';
import {
  useHierarchyRevision,
  useSelectedIds,
  useTimelinePlayback,
  useTimelineRevision,
} from '../../hooks/useEditorState';
import { TimelineCurveEditor } from './TimelineCurveEditor';
import {
  TimelineDopeSheet,
  parseKeyRefKey,
  type TimelineNodeGroupView,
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
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [selectedKeyKeys, setSelectedKeyKeys] = useState<Set<string>>(() => new Set());
  const [addTrackOpen, setAddTrackOpen] = useState(false);

  const canvasAreaRef = useRef<HTMLDivElement | null>(null);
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
    (time: number) => {
      const x = (time - scrollTimeRef.current) * ppsRef.current;
      if (playheadRef.current) {
        playheadRef.current.style.transform = `translate3d(${x}px, 0, 0)`;
        playheadRef.current.style.opacity = x < -4 ? '0' : '1';
      }
      if (timeReadoutRef.current) {
        const frame = Math.round(time * clip.fps);
        timeReadoutRef.current.textContent = `${time.toFixed(2)}s · F${frame}`;
      }
    },
    [clip.fps]
  );

  useEffect(() => {
    syncPlayheadDom(app.timeline.currentTime);
    return app.timeline.onTimeUpdate(syncPlayheadDom);
  }, [app, syncPlayheadDom, pixelsPerSecond, scrollTime]);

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
    for (let i = 0; i < clip.tracks.length; i += 1) {
      const track = clip.tracks[i];
      let group = byNode.get(track.nodeId);
      if (!group) {
        const obj = app.idMap.getObject<{ name?: string }>(track.nodeId);
        group = {
          nodeId: track.nodeId,
          nodeName: obj?.name || track.nodeId.slice(0, 10),
          missing: !obj,
          collapsed: collapsedNodes.has(track.nodeId),
          tracks: [],
        };
        byNode.set(track.nodeId, group);
      }
      group.tracks.push(track);
    }
    return Array.from(byNode.values());
  }, [app, clip.tracks, collapsedNodes]);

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
          <select
            className={styles.selectCompact}
            aria-label="Animation Clip"
            value={clip.id}
            onChange={(event) => app.timeline.setActiveClip(event.target.value)}
          >
            {clips.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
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
            type="number"
            className={styles.numInput}
            min={0.1}
            max={600}
            step={0.5}
            value={clip.duration}
            onChange={(event) => {
              const v = Number(event.target.value);
              if (Number.isFinite(v) && v >= 0.1) {
                app.timeline.updateClipMeta({ duration: v }, 'tl-dur');
              }
            }}
          />
          <select
            className={styles.selectCompact}
            aria-label="FPS"
            value={clip.fps}
            onChange={(event) => app.timeline.updateClipMeta({ fps: Number(event.target.value) })}
          >
            <option value={24}>24 fps</option>
            <option value={30}>30 fps</option>
            <option value={60}>60 fps</option>
          </select>

          <span className={styles.divider} />

          <EditorTooltip content="Frame All">
            <button
              type="button"
              className={styles.iconBtn}
              aria-label="Frame All"
              onClick={handleFrameAll}
            >
              <Maximize2 size={12} />
            </button>
          </EditorTooltip>

          <button
            type="button"
            className={
              viewMode === TIMELINE_VIEW_MODE.DOPE_SHEET
                ? `${styles.iconBtn} ${styles.iconBtnActive}`
                : styles.iconBtn
            }
            data-testid="timeline-mode-dopesheet"
            onClick={() => setViewMode(TIMELINE_VIEW_MODE.DOPE_SHEET)}
          >
            <List size={12} />
            <span>Dope</span>
          </button>
          <button
            type="button"
            className={
              viewMode === TIMELINE_VIEW_MODE.CURVES
                ? `${styles.iconBtn} ${styles.iconBtnActive}`
                : styles.iconBtn
            }
            data-testid="timeline-mode-curves"
            onClick={() => setViewMode(TIMELINE_VIEW_MODE.CURVES)}
          >
            <Activity size={12} />
            <span>Curves</span>
          </button>
        </div>
      </div>

      {primarySelectedKey ? (
        <div className={styles.keyInspectorBar} data-testid="timeline-key-inspector">
          <span className={styles.smallLabel}>
            {ANIMATION_PROPERTY_META[primarySelectedKey.track.property].label}
          </span>
          <span className={styles.smallLabel}>Time</span>
          <input
            type="number"
            className={styles.numInput}
            step={0.05}
            min={0}
            max={clip.duration}
            value={Number(primarySelectedKey.kf.time.toFixed(3))}
            onChange={(event) => {
              const v = Number(event.target.value);
              if (Number.isFinite(v)) {
                app.timeline.updateKeyframeProps(
                  primarySelectedKey.track.id,
                  primarySelectedKey.kf.id,
                  { time: v },
                  `kf-time:${primarySelectedKey.kf.id}`
                );
              }
            }}
          />
          <span className={styles.smallLabel}>Val</span>
          <input
            type="number"
            className={styles.numInput}
            step={0.1}
            value={Number(primarySelectedKey.kf.value.toFixed(3))}
            onChange={(event) => {
              const v = Number(event.target.value);
              if (Number.isFinite(v)) {
                app.timeline.updateKeyframeProps(
                  primarySelectedKey.track.id,
                  primarySelectedKey.kf.id,
                  { value: v },
                  `kf-val:${primarySelectedKey.kf.id}`
                );
              }
            }}
          />
          <select
            className={styles.selectCompact}
            aria-label="Interpolation"
            value={primarySelectedKey.kf.interpolation}
            onChange={(event) => {
              app.timeline.updateKeyframeProps(
                primarySelectedKey.track.id,
                primarySelectedKey.kf.id,
                { interpolation: event.target.value as AnimationInterpolation }
              );
            }}
          >
            <option value={ANIMATION_INTERPOLATION.BEZIER}>Bezier</option>
            <option value={ANIMATION_INTERPOLATION.LINEAR}>Linear</option>
            <option value={ANIMATION_INTERPOLATION.STEP}>Step</option>
          </select>
          {primarySelectedKey.kf.interpolation === ANIMATION_INTERPOLATION.BEZIER ? (
            <select
              className={styles.selectCompact}
              aria-label="Tangent Mode"
              value={primarySelectedKey.kf.tangentMode}
              onChange={(event) => {
                app.timeline.updateKeyframeProps(
                  primarySelectedKey.track.id,
                  primarySelectedKey.kf.id,
                  { tangentMode: event.target.value as TangentMode }
                );
              }}
            >
              <option value={TANGENT_MODE.AUTO}>Auto</option>
              <option value={TANGENT_MODE.ALIGNED}>Aligned</option>
              <option value={TANGENT_MODE.BROKEN}>Broken</option>
            </select>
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

      <div className={styles.body}>
        <div className={styles.sidebar}>
          <div className={styles.sidebarHeader}>
            <span>Tracks ({clip.tracks.length})</span>
            <Popover.Root open={addTrackOpen} onOpenChange={setAddTrackOpen}>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  className={styles.miniBtn}
                  data-testid="timeline-add-track-btn"
                  title={
                    selectedNodeIds.length > 0
                      ? 'Add Property Track for Selected Object'
                      : 'Select an object in Scene first'
                  }
                  disabled={selectedNodeIds.length === 0}
                >
                  <Plus size={13} />
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  className={styles.addTrackPopover}
                  side="top"
                  align="end"
                  sideOffset={6}
                >
                  {availableAddProperties.map((prop) => {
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
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>

          <div className={styles.trackList}>
            {groups.length === 0 ? (
              <div className={styles.emptyState}>
                <span>No animation tracks yet.</span>
                <span>Select an object and click + or ◆ in Inspector.</span>
              </div>
            ) : (
              groups.map((group) => (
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
                      <span className={styles.nodeGroupName}>{group.nodeName}</span>
                    </button>
                    {group.missing ? <span className={styles.missingTag}>Missing</span> : null}
                  </div>

                  {!group.collapsed
                    ? group.tracks.map((track) => {
                        const meta = ANIMATION_PROPERTY_META[track.property];
                        const isSelected = selectedTrackId === track.id;
                        const rowCls = [
                          styles.trackRow,
                          isSelected ? styles.trackRowSelected : '',
                          !track.enabled ? styles.trackRowMuted : '',
                        ]
                          .filter(Boolean)
                          .join(' ');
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
                              <span className={styles.trackName}>{meta.shortLabel}</span>
                            </span>
                            <span className={styles.trackActions}>
                              <button
                                type="button"
                                className={styles.miniBtn}
                                title="Set Keyframe at Current Time"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  app.timeline.upsertKeyframe(
                                    track.nodeId,
                                    track.property,
                                    app.timeline.currentTime
                                  );
                                }}
                              >
                                <Diamond size={10} />
                              </button>
                              <button
                                type="button"
                                className={styles.miniBtn}
                                title={track.enabled ? 'Mute Track' : 'Unmute Track'}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  app.timeline.toggleTrackEnabled(track.id);
                                }}
                              >
                                {track.enabled ? <Eye size={11} /> : <EyeOff size={11} />}
                              </button>
                              <button
                                type="button"
                                className={styles.miniBtn}
                                title="Remove Track"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  app.timeline.removeTrack(track.id);
                                }}
                              >
                                <Trash2 size={11} />
                              </button>
                            </span>
                          </div>
                        );
                      })
                    : null}
                </div>
              ))
            )}
          </div>
        </div>

        <div ref={canvasAreaRef} className={styles.canvasArea}>
          <TimelineRuler
            duration={clip.duration}
            pixelsPerSecond={pixelsPerSecond}
            scrollTime={scrollTime}
            widthPx={canvasWidthPx}
            onSeek={(t) => app.timeline.seek(t)}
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
              onMoveKeys={(moves, mergeKey) => app.timeline.moveKeyframes(moves, mergeKey)}
              onDuplicateKeys={(refs, offset) => app.timeline.duplicateKeyframes(refs, offset)}
              onPanScrollTime={setScrollTime}
              onZoomWheel={handleZoomWheel}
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
              onMoveKeys={(moves, mergeKey) => app.timeline.moveKeyframes(moves, mergeKey)}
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
