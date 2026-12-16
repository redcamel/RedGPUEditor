import { ICON_SIZE } from '../../iconSizes';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ASSET_KIND, type AssetEntry } from '../../../editor/core/AssetRegistry';
import type { ShaderUniformEntry, ShaderUniformKind } from '../../../editor/core/ShaderTypes';
import {
  colorFloatArrayToHex,
  createDefaultUniformEntry,
  hexToColorFloatRgba,
  isValidWgslIdentifier,
} from '../../../editor/core/ShaderUniformUtils';
import { AssetSlot } from '../../components/inputs/AssetSlot';
import { ColorInput } from '../../components/inputs/ColorInput';
import { EditorTooltip } from '../../components/overlays/EditorTooltip';
import { NumberScrubber } from '../../components/inputs/NumberScrubber';
import { SelectInput, type SelectOption } from '../../components/inputs/SelectInput';
import { SliderInput } from '../../components/inputs/SliderInput';
import styles from './ShaderEditorPanel.module.css';

const UNIFORM_KIND_OPTIONS: SelectOption<ShaderUniformKind>[] = [
  { value: 'float', label: 'Float' },
  { value: 'vec2', label: 'Vec2' },
  { value: 'vec3', label: 'Vec3' },
  { value: 'vec4', label: 'Vec4' },
  { value: 'color', label: 'Color' },
  { value: 'texture', label: 'Texture' },
];

const VEC_LABELS = ['X', 'Y', 'Z', 'W'] as const;

export interface ShaderUniformListProps {
  targetId: string;
  uniforms: ShaderUniformEntry[];
  textureAssets: AssetEntry[];
  onUpdateValue: (
    name: string,
    nextVal: number | number[] | string | null,
    mergeKey?: string
  ) => void;
  onReplaceUniforms: (nextUniforms: ShaderUniformEntry[], requiresRecompile: boolean) => void;
}

function getVecLength(kind: ShaderUniformKind): number {
  if (kind === 'vec2') return 2;
  if (kind === 'vec3') return 3;
  if (kind === 'vec4') return 4;
  return 0;
}

function readVecArray(value: number | number[] | string | null, len: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < len; i += 1) {
    const raw = Array.isArray(value) ? value[i] : 0;
    out.push(typeof raw === 'number' && Number.isFinite(raw) ? raw : 0);
  }
  return out;
}

export function ShaderUniformList({
  targetId,
  uniforms,
  textureAssets,
  onUpdateValue,
  onReplaceUniforms,
}: ShaderUniformListProps) {
  const [addKind, setAddKind] = useState<ShaderUniformKind>('float');
  const [editingName, setEditingName] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);

  const handleAddUniform = () => {
    const existingNames = uniforms.map((u) => u.name);
    const entry = createDefaultUniformEntry(addKind, existingNames);
    onReplaceUniforms([...uniforms, entry], true);
  };

  const handleDeleteUniform = (name: string) => {
    onReplaceUniforms(
      uniforms.filter((u) => u.name !== name),
      true
    );
  };

  const startRename = (name: string) => {
    if (name === 'uTime') return;
    setEditingName(name);
    setRenameDraft(name);
    setRenameError(null);
  };

  const commitRename = () => {
    if (!editingName) return;
    const trimmed = renameDraft.trim();
    if (trimmed === editingName) {
      setEditingName(null);
      setRenameError(null);
      return;
    }
    if (!isValidWgslIdentifier(trimmed)) {
      setRenameError('Invalid WGSL identifier');
      return;
    }
    if (uniforms.some((u) => u.name === trimmed)) {
      setRenameError('Duplicate uniform name');
      return;
    }
    const next = uniforms.map((u) => (u.name === editingName ? { ...u, name: trimmed } : u));
    setEditingName(null);
    setRenameError(null);
    onReplaceUniforms(next, true);
  };

  return (
    <div className={styles.uniformsCol} data-testid="shader-uniform-list">
      <div className={styles.uniformsHeader}>
        <span>Uniforms</span>
        <div className={styles.uniformAddBar}>
          <SelectInput
            variant="compact"
            menuMinWidth={88}
            ariaLabel="New Uniform Type"
            value={addKind}
            options={UNIFORM_KIND_OPTIONS}
            onChange={setAddKind}
          />
          <EditorTooltip content={`Add ${addKind} uniform`}>
            <button
              type="button"
              className={styles.miniBtn}
              aria-label="Add Uniform"
              data-testid="shader-add-uniform-btn"
              onClick={handleAddUniform}
            >
              <Plus size={12} />
            </button>
          </EditorTooltip>
        </div>
      </div>

      {renameError ? <div className={styles.statusErr}>{renameError}</div> : null}

      {uniforms.map((entry) => {
        const vecLen = getVecLength(entry.kind);
        const isEditing = editingName === entry.name;

        return (
          <div key={entry.name} className={styles.uniformRow} data-testid={`shader-uniform-${entry.name}`}>
            <div className={styles.uniformRowHeader}>
              {isEditing ? (
                <input
                  type="text"
                  className={styles.uniformRenameInput}
                  value={renameDraft}
                  autoFocus
                  aria-label={`Rename uniform ${entry.name}`}
                  onChange={(event) => {
                    setRenameDraft(event.target.value);
                    setRenameError(null);
                  }}
                  onBlur={commitRename}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      commitRename();
                    } else if (event.key === 'Escape') {
                      event.preventDefault();
                      setEditingName(null);
                      setRenameError(null);
                    }
                  }}
                />
              ) : (
                <span
                  className={styles.uniformName}
                  title={entry.name === 'uTime' ? 'Auto-driven time uniform' : 'Double-click to rename'}
                  onDoubleClick={() => startRename(entry.name)}
                >
                  {entry.name} <span className={styles.uniformKindTag}>({entry.kind})</span>
                </span>
              )}
              {entry.name !== 'uTime' ? (
                <EditorTooltip content={`Delete ${entry.name}`}>
                  <button
                    type="button"
                    className={styles.uniformDeleteBtn}
                    aria-label={`Delete uniform ${entry.name}`}
                    onClick={() => handleDeleteUniform(entry.name)}
                  >
                    <Trash2 size={ICON_SIZE.XS} />
                  </button>
                </EditorTooltip>
              ) : null}
            </div>

            {entry.kind === 'color' ? (
              <ColorInput
                value={colorFloatArrayToHex(entry.value)}
                mergeKeyPrefix={`shader-${targetId}-${entry.name}`}
                ariaLabel={`Uniform ${entry.name}`}
                onChange={(hex, mk) => onUpdateValue(entry.name, hexToColorFloatRgba(hex), mk)}
              />
            ) : entry.name === 'uTime' ? (
              <span className={styles.statusMuted}>Auto-driven (sec)</span>
            ) : entry.kind === 'texture' ? (
              <AssetSlot
                acceptKind={ASSET_KIND.TEXTURE}
                assetId={typeof entry.value === 'string' ? entry.value : null}
                assets={textureAssets}
                placeholder="Default UV"
                onChange={(assetId) => onUpdateValue(entry.name, assetId)}
              />
            ) : vecLen > 0 ? (
              <div className={vecLen === 2 ? styles.vec2Grid : styles.vecGrid}>
                {readVecArray(entry.value, vecLen).map((comp, idx) => (
                  <NumberScrubber
                    key={VEC_LABELS[idx]}
                    label={VEC_LABELS[idx]}
                    value={comp}
                    step={0.05}
                    onChange={(val) => {
                      const nextVec = readVecArray(entry.value, vecLen);
                      nextVec[idx] = val;
                      onUpdateValue(entry.name, nextVec, `shader-${targetId}-${entry.name}-${idx}`);
                    }}
                  />
                ))}
              </div>
            ) : (
              <SliderInput
                value={typeof entry.value === 'number' ? entry.value : 1}
                min={0}
                max={25}
                hardMax={200}
                step={0.1}
                mergeKeyPrefix={`shader-${targetId}-${entry.name}`}
                ariaLabel={`Uniform ${entry.name}`}
                onChange={(val, mk) => onUpdateValue(entry.name, val, mk)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
