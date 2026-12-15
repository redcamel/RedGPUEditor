import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';

const WGSL_KEYWORDS = new Set([
  'alias',
  'break',
  'case',
  'const',
  'const_assert',
  'continue',
  'continuing',
  'default',
  'diagnostic',
  'discard',
  'else',
  'enable',
  'false',
  'fn',
  'for',
  'if',
  'let',
  'loop',
  'override',
  'requires',
  'return',
  'struct',
  'switch',
  'true',
  'var',
  'while',
]);

const WGSL_TYPES = new Set([
  'array',
  'atomic',
  'bool',
  'f16',
  'f32',
  'i32',
  'u32',
  'mat2x2',
  'mat2x2f',
  'mat2x3',
  'mat2x4',
  'mat3x2',
  'mat3x3',
  'mat3x3f',
  'mat3x4',
  'mat4x2',
  'mat4x3',
  'mat4x4',
  'mat4x4f',
  'ptr',
  'sampler',
  'sampler_comparison',
  'texture_1d',
  'texture_2d',
  'texture_2d_array',
  'texture_3d',
  'texture_cube',
  'texture_depth_2d',
  'vec2',
  'vec2f',
  'vec2i',
  'vec2u',
  'vec3',
  'vec3f',
  'vec3i',
  'vec3u',
  'vec4',
  'vec4f',
  'vec4i',
  'vec4u',
]);

const WGSL_BUILTINS = new Set([
  'abs',
  'acos',
  'all',
  'any',
  'asin',
  'atan',
  'atan2',
  'ceil',
  'clamp',
  'cos',
  'cross',
  'degrees',
  'distance',
  'dot',
  'dpdx',
  'dpdy',
  'exp',
  'exp2',
  'floor',
  'fma',
  'fract',
  'fwidth',
  'inputData',
  'inverseSqrt',
  'length',
  'log',
  'log2',
  'max',
  'min',
  'mix',
  'normalize',
  'pow',
  'radians',
  'reflect',
  'refract',
  'round',
  'saturate',
  'select',
  'sign',
  'sin',
  'smoothstep',
  'sqrt',
  'step',
  'systemUniforms',
  'tan',
  'textureDimensions',
  'textureLoad',
  'textureSample',
  'textureSampleLevel',
  'trunc',
  'uniforms',
]);

interface WgslStreamState {
  inBlockComment: boolean;
}

export const wgslLanguage = StreamLanguage.define<WgslStreamState>({
  startState: () => ({ inBlockComment: false }),
  token(stream, state) {
    if (state.inBlockComment) {
      if (stream.match('*/')) {
        state.inBlockComment = false;
      } else {
        stream.next();
      }
      return 'comment';
    }

    if (stream.eatSpace()) return null;

    if (stream.match('//')) {
      stream.skipToEnd();
      return 'comment';
    }
    if (stream.match('/*')) {
      state.inBlockComment = true;
      return 'comment';
    }
    if (stream.match(/^@[A-Za-z_][A-Za-z0-9_]*/)) {
      return 'meta';
    }
    if (stream.match(/^0[xX][0-9a-fA-F]+[ui]?/) || stream.match(/^\d+(\.\d+)?([eE][+-]?\d+)?[fhiu]?/)) {
      return 'number';
    }
    if (stream.match(/^[A-Za-z_][A-Za-z0-9_]*/)) {
      const word = stream.current();
      if (WGSL_KEYWORDS.has(word)) return 'keyword';
      if (WGSL_TYPES.has(word)) return 'typeName';
      if (WGSL_BUILTINS.has(word)) return 'variableName.standard';
      return 'variableName';
    }
    if (stream.match(/^[+\-*/%=&|^!<>?:~]+/)) {
      return 'operator';
    }
    stream.next();
    return null;
  },
});

const wgslHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: '#c792ea', fontWeight: '600' },
  { tag: tags.typeName, color: '#82aaff' },
  { tag: tags.standard(tags.variableName), color: '#38bdf8' },
  { tag: tags.meta, color: '#ffcb6b' },
  { tag: tags.number, color: '#f78c6c' },
  { tag: tags.comment, color: '#6b7280', fontStyle: 'italic' },
  { tag: tags.operator, color: '#89ddff' },
  { tag: tags.variableName, color: '#e2e8f0' },
]);

export const wgslSyntaxHighlighting = syntaxHighlighting(wgslHighlightStyle);

export const wgslStudioTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      backgroundColor: 'var(--ed-bg-0)',
      color: 'var(--ed-text-primary)',
      fontFamily: 'var(--ed-font-mono)',
      fontSize: 'var(--ed-text-md)',
    },
    '.cm-scroller': {
      overflow: 'auto',
      fontFamily: 'var(--ed-font-mono)',
      lineHeight: '1.5',
    },
    '.cm-content': {
      caretColor: 'var(--ed-accent-secondary)',
      padding: '8px 0',
    },
    '.cm-gutters': {
      backgroundColor: 'var(--ed-bg-1)',
      color: 'var(--ed-text-muted)',
      borderRight: '1px solid var(--ed-border)',
      minWidth: '38px',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(148, 163, 184, 0.08)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(148, 163, 184, 0.14)',
      color: 'var(--ed-text-primary)',
    },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
      backgroundColor: 'rgba(56, 189, 248, 0.24)',
    },
    '.cm-cursor': {
      borderLeftColor: 'var(--ed-accent-secondary)',
      borderLeftWidth: '2px',
    },
    '.cm-lintRange-error': {
      backgroundImage: 'none',
      textDecoration: 'underline wavy var(--ed-status-err)',
      textUnderlineOffset: '2px',
    },
    '.cm-tooltip': {
      backgroundColor: 'var(--ed-bg-2)',
      border: '1px solid var(--ed-border-strong)',
      color: 'var(--ed-text-primary)',
      borderRadius: 'var(--ed-radius-sm)',
      fontSize: 'var(--ed-text-xs)',
    },
    '.cm-diagnostic-error': {
      borderLeft: '3px solid var(--ed-status-err)',
      padding: '4px 8px',
    },
    '.cm-wgslErrorLine': {
      backgroundColor: 'rgba(239, 68, 68, 0.14)',
      boxShadow: 'inset 2px 0 0 var(--ed-status-err)',
    },
    '.cm-wgslErrorBadge': {
      display: 'inline-block',
      marginLeft: '14px',
      padding: '0 6px',
      borderRadius: '3px',
      backgroundColor: 'rgba(239, 68, 68, 0.18)',
      color: 'var(--ed-status-err)',
      fontSize: 'var(--ed-text-2xs)',
      fontStyle: 'italic',
      pointerEvents: 'none',
      userSelect: 'none',
    },
    '.cm-wgslReadonlyLine': {
      backgroundColor: 'rgba(148, 163, 184, 0.08)',
      boxShadow: 'inset 2px 0 0 rgba(148, 163, 184, 0.32)',
      opacity: '0.45',
    },
    '.cm-wgslReadonlyHeaderEnd': {
      borderBottom: '1px dashed var(--ed-border-strong)',
      paddingBottom: '6px',
    },
    '.cm-wgslEditableFirst': {
      paddingTop: '12px',
    },
    '.cm-wgslEditableLast': {
      paddingBottom: '12px',
    },
    '.cm-wgslReadonlyFooter': {
      borderTop: '1px dashed var(--ed-border-strong)',
      paddingTop: '6px',
    },
    '.cm-wgslReadonlyBadge': {
      display: 'inline-block',
      marginLeft: '12px',
      padding: '0 6px',
      borderRadius: '3px',
      border: '1px solid var(--ed-border-strong)',
      backgroundColor: 'var(--ed-bg-2)',
      color: 'var(--ed-text-muted)',
      fontFamily: 'var(--ed-font-sans)',
      fontSize: 'var(--ed-text-3xs)',
      fontWeight: '600',
      letterSpacing: '0.05em',
      textTransform: 'uppercase',
      verticalAlign: 'middle',
      pointerEvents: 'none',
      userSelect: 'none',
    },
  },
  { dark: true }
);
