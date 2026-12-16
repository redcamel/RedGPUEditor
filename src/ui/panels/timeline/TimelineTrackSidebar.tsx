import { ICON_SIZE } from '../../iconSizes';
import { ChevronDown, ChevronRight, Diamond, Plus, Trash2 } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState, type RefObject } from 'react';
import {
  ANIMATION_PROPERTY_META,
  type AnimationPropertyPath,
} from '../../../editor/core/AnimationTypes';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import { getNodeKindUiMeta, NODE_KIND_ICON_TONE } from '../../nodeKindMeta';
import type { TimelineNodeGroupView } from './TimelineDopeSheet';
import {
  formatKeyTooltip,
  getTracksKeyStatus,
  resolveTrackSubGroup,
} from './timelineTrackMeta';
import styles from './TimelinePanel.module.css';

export interface SelectedPrimaryObjectSummary {
  id: string;
  name: string;
  primaryLabel: string;
}

export interface AddPropertySection {
  key: string;
  label: string;
  props: AnimationPropertyPath[];
}

export interface TimelineTrackSidebarProps {
  totalTrackCount: number;
  groups: TimelineNodeGroupView[];
  selectedPrimaryObj: SelectedPrimaryObjectSummary | null;
  groupedAddProperties: AddPropertySection[];
  selectedTrackId: string | null;
  staticTime: number;
  trackListRef: RefObject<HTMLDivElement | null>;
  onScrollTrackList: (scrollTop: number) => void;
  onAddDefaultTracks: (nodeId: string) => void;
  onAddSingleProperty: (nodeId: string, prop: AnimationPropertyPath) => void;
  onToggleNodeCollapsed: (nodeId: string) => void;
  onToggleSubGroupExpanded: (subId: string) => void;
  onSelectTrack: (trackId: string) => void;
  onKeyframeBatch: (nodeId: string, properties: AnimationPropertyPath[]) => void;
  onKeyframeSingle: (nodeId: string, property: AnimationPropertyPath) => void;
  onRemoveTracks: (trackIds: string[]) => void;
}

export function TimelineTrackSidebar({
  totalTrackCount,
  groups,
  selectedPrimaryObj,
  groupedAddProperties,
  selectedTrackId,
  staticTime,
  trackListRef,
  onScrollTrackList,
  onAddDefaultTracks,
  onAddSingleProperty,
  onToggleNodeCollapsed,
  onToggleSubGroupExpanded,
  onSelectTrack,
  onKeyframeBatch,
  onKeyframeSingle,
  onRemoveTracks,
}: TimelineTrackSidebarProps) {
  const [addTrackOpen, setAddTrackOpen] = useState(false);

  return (
    <div className={styles.sidebar}>
      <div className={styles.sidebarHeader}>
        <span>Tracks ({totalTrackCount})</span>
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
              <Plus size={ICON_SIZE.XS} />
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
                      onAddDefaultTracks(selectedPrimaryObj.id);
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
                          if (!selectedPrimaryObj) return;
                          onAddSingleProperty(selectedPrimaryObj.id, prop);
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
        onScroll={(event) => onScrollTrackList(event.currentTarget.scrollTop)}
      >
        {groups.length === 0 ? (
          <div className={styles.emptyState}>
            <span>No animation tracks yet.</span>
            {selectedPrimaryObj ? (
              <button
                type="button"
                className={styles.emptyCtaBtn}
                data-testid="timeline-empty-add-btn"
                onClick={() => onAddDefaultTracks(selectedPrimaryObj.id)}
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
                    onClick={() => onToggleNodeCollapsed(group.nodeId)}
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
                          onKeyframeBatch(
                            group.nodeId,
                            group.tracks.map((tr) => tr.property)
                          );
                        }}
                      >
                        <Diamond
                          size={ICON_SIZE.XS}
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
                          onRemoveTracks(group.tracks.map((tr) => tr.id));
                        }}
                      >
                        <Trash2 size={ICON_SIZE.XS} />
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
                              onClick={() => onToggleSubGroupExpanded(subId)}
                            >
                              {sub.collapsed ? (
                                <ChevronRight size={ICON_SIZE.XS} />
                              ) : (
                                <ChevronDown size={ICON_SIZE.XS} />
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
                                    onKeyframeBatch(
                                      group.nodeId,
                                      sub.tracks.map((tr) => tr.property)
                                    );
                                  }}
                                >
                                  <Diamond
                                    size={ICON_SIZE.XS}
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
                                    onRemoveTracks(sub.tracks.map((tr) => tr.id));
                                  }}
                                >
                                  <Trash2 size={ICON_SIZE.XS} />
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
                                    onClick={() => onSelectTrack(track.id)}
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
                                            onKeyframeSingle(track.nodeId, track.property);
                                          }}
                                        >
                                          <Diamond
                                            size={ICON_SIZE.XS}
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
                                            onRemoveTracks([track.id]);
                                          }}
                                        >
                                          <Trash2 size={ICON_SIZE.XS} />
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
  );
}
