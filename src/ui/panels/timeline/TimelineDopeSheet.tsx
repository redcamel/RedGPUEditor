import {
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  ANIMATION_PROPERTY_META,
  type AnimationTrack,
} from '../../../editor/core/AnimationTypes';
import type { NodeKind } from '../../../editor/core/PrimitiveTypes';
import type { KeyframeMoveSpec, KeyframeRef } from '../../../editor/controllers/TimelineController';
import styles from './TimelinePanel.module.css';

export interface TimelinePropertySubGroupView {
  key: string;
  label: string;
  collapsed: boolean;
  tracks: AnimationTrack[];
}

export interface TimelineNodeGroupView {
  nodeId: string;
  nodeName: string;
  nodeKind?: NodeKind;
  missing: boolean;
  collapsed: boolean;
  tracks: AnimationTrack[];
  subGroups: TimelinePropertySubGroupView[];
}

interface SummaryDragRef {
  trackId: string;
  keyframeId: string;
  origTime: number;
}

interface SummaryBucket {
  bucketKey: number;
  refs: SummaryDragRef[];
  partial: boolean;
}

function buildSummaryBuckets(tracks: AnimationTrack[]): SummaryBucket[] {
  const map = new Map<number, { refs: SummaryDragRef[]; trackIds: Set<string> }>();
  for (let t = 0; t < tracks.length; t += 1) {
    const track = tracks[t];
    for (let k = 0; k < track.keyframes.length; k += 1) {
      const kf = track.keyframes[k];
      const bucketKey = Math.round(kf.time * 1000);
      let entry = map.get(bucketKey);
      if (!entry) {
        entry = { refs: [], trackIds: new Set<string>() };
        map.set(bucketKey, entry);
      }
      entry.refs.push({ trackId: track.id, keyframeId: kf.id, origTime: kf.time });
      entry.trackIds.add(track.id);
    }
  }
  const result: SummaryBucket[] = [];
  for (const [bucketKey, entry] of map.entries()) {
    result.push({
      bucketKey,
      refs: entry.refs,
      partial: entry.trackIds.size < tracks.length,
    });
  }
  return result;
}

export interface TimelineDopeSheetProps {
  groups: TimelineNodeGroupView[];
  duration: number;
  fps: number;
  pixelsPerSecond: number;
  scrollTime: number;
  selectedTrackId: string | null;
  selectedKeyKeys: Set<string>;
  onSelectTrack: (trackId: string) => void;
  onSelectKeys: (nextKeys: Set<string>) => void;
  onMoveKeys: (moves: KeyframeMoveSpec[], mergeKey: string, dedupe?: boolean) => void;
  onCommitKeyDrag: (refs: KeyframeRef[], mergeKey: string) => void;
  onDuplicateKeys: (refs: KeyframeRef[], timeOffset: number, mergeKey?: string) => KeyframeRef[];
  onPanScrollTime: (nextScrollTime: number) => void;
  onZoomWheel: (event: ReactWheelEvent<HTMLDivElement>) => void;
  scrollContainerRef?: RefObject<HTMLDivElement | null>;
  onVerticalScroll?: (scrollTop: number) => void;
}

export function makeKeyRefKey(trackId: string, keyframeId: string): string {
  return `${trackId}::${keyframeId}`;
}

export function parseKeyRefKey(key: string): KeyframeRef | null {
  const idx = key.indexOf('::');
  if (idx === -1) return null;
  return { trackId: key.slice(0, idx), keyframeId: key.slice(idx + 2) };
}

interface MarqueeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function TimelineDopeSheet({
  groups,
  duration,
  fps,
  pixelsPerSecond,
  scrollTime,
  selectedTrackId,
  selectedKeyKeys,
  onSelectTrack,
  onSelectKeys,
  onMoveKeys,
  onCommitKeyDrag,
  onDuplicateKeys,
  onPanScrollTime,
  onZoomWheel,
  scrollContainerRef,
  onVerticalScroll,
}: TimelineDopeSheetProps) {
  const internalContainerRef = useRef<HTMLDivElement | null>(null);
  const containerRef = scrollContainerRef ?? internalContainerRef;
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);

  const timeToX = (t: number) => (t - scrollTime) * pixelsPerSecond;

  const snapTime = (t: number, snap: boolean): number => {
    const clamped = Math.max(0, Math.min(duration, t));
    if (!snap) return Math.round(clamped * 1000) / 1000;
    return Math.round(clamped * fps) / fps;
  };

  const startKeyDrag = (
    event: ReactPointerEvent<HTMLElement>,
    initialRefs: Array<{ trackId: string; keyframeId: string; origTime: number }>
  ) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const startX = event.clientX;
    let workingRefs = initialRefs;
    let duplicated = false;
    let movedAny = false;
    const dragMergeKey = `tl-drag:${Date.now()}`;

    const handleMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      if (Math.abs(dx) < 2) return;
      const dt = dx / pixelsPerSecond;

      if (moveEvent.altKey && !duplicated) {
        duplicated = true;
        const created = onDuplicateKeys(
          workingRefs.map((r) => ({ trackId: r.trackId, keyframeId: r.keyframeId })),
          0,
          dragMergeKey
        );
        if (created.length === workingRefs.length) {
          workingRefs = created.map((c, idx) => ({
            trackId: c.trackId,
            keyframeId: c.keyframeId,
            origTime: workingRefs[idx].origTime,
          }));
          const nextSel = new Set<string>();
          for (let i = 0; i < created.length; i += 1) {
            nextSel.add(makeKeyRefKey(created[i].trackId, created[i].keyframeId));
          }
          onSelectKeys(nextSel);
        }
      }

      let didMove = false;
      const moves: KeyframeMoveSpec[] = [];
      for (let i = 0; i < workingRefs.length; i += 1) {
        const ref = workingRefs[i];
        moves.push({
          trackId: ref.trackId,
          keyframeId: ref.keyframeId,
          nextTime: snapTime(ref.origTime + dt, moveEvent.shiftKey),
        });
      }
      didMove = moves.length > 0;
      if (didMove) {
        movedAny = true;
        onMoveKeys(moves, dragMergeKey, false);
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('blur', cleanup);
      if (movedAny) {
        onCommitKeyDrag(
          workingRefs.map((r) => ({ trackId: r.trackId, keyframeId: r.keyframeId })),
          dragMergeKey
        );
      }
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('blur', cleanup);
  };

  const handleBackgroundPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button === 1) {
      event.preventDefault();
      const startX = event.clientX;
      const startScroll = scrollTime;
      const handlePan = (moveEvent: PointerEvent) => {
        const dx = moveEvent.clientX - startX;
        onPanScrollTime(Math.max(0, startScroll - dx / pixelsPerSecond));
      };
      const cleanup = () => {
        window.removeEventListener('pointermove', handlePan);
        window.removeEventListener('pointerup', cleanup);
        window.removeEventListener('pointercancel', cleanup);
        window.removeEventListener('blur', cleanup);
      };
      window.addEventListener('pointermove', handlePan);
      window.addEventListener('pointerup', cleanup);
      window.addEventListener('pointercancel', cleanup);
      window.addEventListener('blur', cleanup);
      return;
    }

    if (event.button !== 0) return;
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startX = event.clientX - rect.left;
    const startY = event.clientY - rect.top + container.scrollTop;

    const handleMove = (moveEvent: PointerEvent) => {
      const curX = moveEvent.clientX - rect.left;
      const curY = moveEvent.clientY - rect.top + container.scrollTop;
      const x = Math.min(startX, curX);
      const y = Math.min(startY, curY);
      const w = Math.abs(curX - startX);
      const h = Math.abs(curY - startY);
      if (w < 4 && h < 4) return;
      setMarquee({ x, y, w, h });

      // Compute intersecting keyframes by row geometry (30px node group + 28px subGroup + 28px track)
      const NODE_ROW_H = 30;
      const TRACK_ROW_H = 28;
      const nextSelected = new Set<string>(moveEvent.ctrlKey || moveEvent.shiftKey ? selectedKeyKeys : []);
      let rowY = 0;
      for (let g = 0; g < groups.length; g += 1) {
        const group = groups[g];
        const nodeCenterY = rowY + NODE_ROW_H * 0.5;
        if (nodeCenterY >= y && nodeCenterY <= y + h) {
          for (let t = 0; t < group.tracks.length; t += 1) {
            const track = group.tracks[t];
            for (let k = 0; k < track.keyframes.length; k += 1) {
              const kf = track.keyframes[k];
              const kx = timeToX(kf.time);
              if (kx >= x && kx <= x + w) {
                nextSelected.add(makeKeyRefKey(track.id, kf.id));
              }
            }
          }
        }
        rowY += NODE_ROW_H;
        if (group.collapsed) continue;
        for (let s = 0; s < group.subGroups.length; s += 1) {
          const sub = group.subGroups[s];
          const subCenterY = rowY + TRACK_ROW_H * 0.5;
          if (subCenterY >= y && subCenterY <= y + h) {
            for (let t = 0; t < sub.tracks.length; t += 1) {
              const track = sub.tracks[t];
              for (let k = 0; k < track.keyframes.length; k += 1) {
                const kf = track.keyframes[k];
                const kx = timeToX(kf.time);
                if (kx >= x && kx <= x + w) {
                  nextSelected.add(makeKeyRefKey(track.id, kf.id));
                }
              }
            }
          }
          rowY += TRACK_ROW_H;
          if (sub.collapsed) continue;
          for (let t = 0; t < sub.tracks.length; t += 1) {
            const track = sub.tracks[t];
            const rowCenterY = rowY + TRACK_ROW_H * 0.5;
            if (rowCenterY >= y && rowCenterY <= y + h) {
              for (let k = 0; k < track.keyframes.length; k += 1) {
                const kf = track.keyframes[k];
                const kx = timeToX(kf.time);
                if (kx >= x && kx <= x + w) {
                  nextSelected.add(makeKeyRefKey(track.id, kf.id));
                }
              }
            }
            rowY += TRACK_ROW_H;
          }
        }
      }
      onSelectKeys(nextSelected);
    };

    const cleanup = () => {
      setMarquee(null);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      window.removeEventListener('blur', cleanup);
    };

    if (!event.ctrlKey && !event.shiftKey) {
      onSelectKeys(new Set());
    }
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
    window.addEventListener('blur', cleanup);
  };

  const durationRightPx = timeToX(duration);

  return (
    <div
      ref={containerRef}
      className={styles.dopeSheet}
      data-testid="timeline-dopesheet"
      onPointerDown={handleBackgroundPointerDown}
      onWheel={onZoomWheel}
      onScroll={(event) => onVerticalScroll?.(event.currentTarget.scrollTop)}
    >
      <div
        className={styles.durationShade}
        style={{ left: Math.max(0, durationRightPx), right: 0 }}
      />

      {groups.map((group) => {
        const nodeSummary = buildSummaryBuckets(group.tracks);

        return (
          <div key={group.nodeId}>
            <div className={styles.sheetGroupRow}>
              {nodeSummary.map(({ bucketKey, refs, partial }) => {
                const isSelected = refs.some((r) =>
                  selectedKeyKeys.has(makeKeyRefKey(r.trackId, r.keyframeId))
                );
                const cls = [
                  styles.summaryDiamond,
                  partial ? styles.summaryDiamondPartial : '',
                  isSelected ? styles.summaryDiamondSelected : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <span
                    key={bucketKey}
                    className={cls}
                    style={{ left: timeToX(bucketKey / 1000) }}
                    title={`${group.nodeName} Summary (${(bucketKey / 1000).toFixed(2)}s · ${refs.length}/${group.tracks.length} channels) — Drag to move all`}
                    onPointerDown={(event) => {
                      const alreadyAllSelected = refs.every((r) =>
                        selectedKeyKeys.has(makeKeyRefKey(r.trackId, r.keyframeId))
                      );
                      let nextSel: Set<string>;
                      if (event.ctrlKey || event.metaKey || event.shiftKey) {
                        nextSel = new Set(selectedKeyKeys);
                        for (let i = 0; i < refs.length; i += 1) {
                          const k = makeKeyRefKey(refs[i].trackId, refs[i].keyframeId);
                          if (alreadyAllSelected) nextSel.delete(k);
                          else nextSel.add(k);
                        }
                      } else if (alreadyAllSelected && selectedKeyKeys.size > refs.length) {
                        nextSel = new Set(selectedKeyKeys);
                      } else {
                        nextSel = new Set<string>();
                        for (let i = 0; i < refs.length; i += 1) {
                          nextSel.add(makeKeyRefKey(refs[i].trackId, refs[i].keyframeId));
                        }
                      }
                      onSelectKeys(nextSel);
                      const dragRefs: SummaryDragRef[] = [];
                      for (let g = 0; g < groups.length; g += 1) {
                        for (let ti = 0; ti < groups[g].tracks.length; ti += 1) {
                          const tr = groups[g].tracks[ti];
                          for (let ki = 0; ki < tr.keyframes.length; ki += 1) {
                            const kItem = tr.keyframes[ki];
                            if (nextSel.has(makeKeyRefKey(tr.id, kItem.id))) {
                              dragRefs.push({
                                trackId: tr.id,
                                keyframeId: kItem.id,
                                origTime: kItem.time,
                              });
                            }
                          }
                        }
                      }
                      startKeyDrag(event, dragRefs.length > 0 ? dragRefs : refs);
                    }}
                  />
                );
              })}
            </div>

            {!group.collapsed
              ? group.subGroups.map((sub) => {
                  const subSummary = buildSummaryBuckets(sub.tracks);
                  return (
                    <div key={`${group.nodeId}:${sub.key}`}>
                      <div className={styles.sheetSubGroupRow}>
                        {subSummary.map(({ bucketKey, refs, partial }) => {
                          const isSelected = refs.some((r) =>
                            selectedKeyKeys.has(makeKeyRefKey(r.trackId, r.keyframeId))
                          );
                          const cls = [
                            styles.summaryDiamond,
                            partial ? styles.summaryDiamondPartial : '',
                            isSelected ? styles.summaryDiamondSelected : '',
                          ]
                            .filter(Boolean)
                            .join(' ');
                          return (
                            <span
                              key={bucketKey}
                              className={cls}
                              style={{ left: timeToX(bucketKey / 1000) }}
                              title={`${sub.label} (${(bucketKey / 1000).toFixed(2)}s · ${refs.length}/${sub.tracks.length} channels) — Drag to move`}
                              onPointerDown={(event) => {
                                const alreadyAllSelected = refs.every((r) =>
                                  selectedKeyKeys.has(makeKeyRefKey(r.trackId, r.keyframeId))
                                );
                                let nextSel: Set<string>;
                                if (event.ctrlKey || event.metaKey || event.shiftKey) {
                                  nextSel = new Set(selectedKeyKeys);
                                  for (let i = 0; i < refs.length; i += 1) {
                                    const k = makeKeyRefKey(refs[i].trackId, refs[i].keyframeId);
                                    if (alreadyAllSelected) nextSel.delete(k);
                                    else nextSel.add(k);
                                  }
                                } else if (alreadyAllSelected && selectedKeyKeys.size > refs.length) {
                                  nextSel = new Set(selectedKeyKeys);
                                } else {
                                  nextSel = new Set<string>();
                                  for (let i = 0; i < refs.length; i += 1) {
                                    nextSel.add(makeKeyRefKey(refs[i].trackId, refs[i].keyframeId));
                                  }
                                }
                                onSelectKeys(nextSel);
                                const dragRefs: SummaryDragRef[] = [];
                                for (let g = 0; g < groups.length; g += 1) {
                                  for (let ti = 0; ti < groups[g].tracks.length; ti += 1) {
                                    const tr = groups[g].tracks[ti];
                                    for (let ki = 0; ki < tr.keyframes.length; ki += 1) {
                                      const kItem = tr.keyframes[ki];
                                      if (nextSel.has(makeKeyRefKey(tr.id, kItem.id))) {
                                        dragRefs.push({
                                          trackId: tr.id,
                                          keyframeId: kItem.id,
                                          origTime: kItem.time,
                                        });
                                      }
                                    }
                                  }
                                }
                                startKeyDrag(event, dragRefs.length > 0 ? dragRefs : refs);
                              }}
                            />
                          );
                        })}
                      </div>

                      {!sub.collapsed
                        ? sub.tracks.map((track) => {
                            const meta = ANIMATION_PROPERTY_META[track.property];
                            const isTrackSelected = selectedTrackId === track.id;
                            return (
                              <div
                                key={track.id}
                                className={
                                  isTrackSelected
                                    ? `${styles.sheetTrackRow} ${styles.sheetTrackRowSelected}`
                                    : styles.sheetTrackRow
                                }
                                onClick={() => onSelectTrack(track.id)}
                              >
                                {track.keyframes.map((kf) => {
                                  const refKey = makeKeyRefKey(track.id, kf.id);
                                  const isSelected = selectedKeyKeys.has(refKey);
                                  return (
                                    <span
                                      key={kf.id}
                                      className={
                                        isSelected
                                          ? `${styles.keyDiamond} ${styles.keyDiamondSelected}`
                                          : styles.keyDiamond
                                      }
                                      style={{
                                        left: timeToX(kf.time),
                                        backgroundColor: meta.channelColor,
                                      }}
                                      title={`${meta.label}: ${kf.value.toFixed(2)} @ ${kf.time.toFixed(2)}s (${kf.interpolation})`}
                                      onPointerDown={(event) => {
                                        onSelectTrack(track.id);
                                        let nextSel = new Set(selectedKeyKeys);
                                        if (event.ctrlKey || event.metaKey || event.shiftKey) {
                                          if (nextSel.has(refKey)) {
                                            nextSel.delete(refKey);
                                          } else {
                                            nextSel.add(refKey);
                                          }
                                        } else if (!nextSel.has(refKey)) {
                                          nextSel = new Set([refKey]);
                                        }
                                        onSelectKeys(nextSel);

                                        // Gather all selected keyframes for batch move
                                        const dragRefs: SummaryDragRef[] = [];
                                        for (let g = 0; g < groups.length; g += 1) {
                                          for (let ti = 0; ti < groups[g].tracks.length; ti += 1) {
                                            const tr = groups[g].tracks[ti];
                                            for (let ki = 0; ki < tr.keyframes.length; ki += 1) {
                                              const kItem = tr.keyframes[ki];
                                              if (nextSel.has(makeKeyRefKey(tr.id, kItem.id))) {
                                                dragRefs.push({
                                                  trackId: tr.id,
                                                  keyframeId: kItem.id,
                                                  origTime: kItem.time,
                                                });
                                              }
                                            }
                                          }
                                        }
                                        startKeyDrag(event, dragRefs);
                                      }}
                                    />
                                  );
                                })}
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
      })}

      {marquee ? (
        <div
          className={styles.marqueeBox}
          style={{
            left: marquee.x,
            top: marquee.y,
            width: marquee.w,
            height: marquee.h,
          }}
        />
      ) : null}
    </div>
  );
}
