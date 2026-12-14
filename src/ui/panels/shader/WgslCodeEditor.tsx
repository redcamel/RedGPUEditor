import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching, indentUnit } from '@codemirror/language';
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
import {
  Annotation,
  EditorState,
  RangeSetBuilder,
  StateEffect,
  StateField,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  WidgetType,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view';
import { useEffect, useRef } from 'react';
import type { WgslDiagnostic } from '../../../editor/core/ShaderTypes';
import { wgslLanguage, wgslStudioTheme, wgslSyntaxHighlighting } from './wgslLanguage';

interface ReadonlyBounds {
  prefixLen: number;
  suffixLen: number;
}

const externalSyncAnnotation = Annotation.define<boolean>();
const setReadonlyBoundsEffect = StateEffect.define<ReadonlyBounds>();
const setInlineErrorsEffect = StateEffect.define<WgslDiagnostic[]>();

class InlineErrorWidget extends WidgetType {
  #message: string;

  constructor(message: string) {
    super();
    this.#message = message;
  }

  eq(other: InlineErrorWidget): boolean {
    return this.#message === other.#message;
  }

  toDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'cm-wgslErrorBadge';
    span.textContent = `⚠ ${this.#message}`;
    return span;
  }
}

class ReadonlyBadgeWidget extends WidgetType {
  #label: string;

  constructor(label: string) {
    super();
    this.#label = label;
  }

  eq(other: ReadonlyBadgeWidget): boolean {
    return this.#label === other.#label;
  }

  toDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'cm-wgslReadonlyBadge';
    span.textContent = this.#label;
    return span;
  }
}

function getHeaderLastLineNumber(doc: EditorState['doc'], bounds: ReadonlyBounds): number {
  if (bounds.prefixLen <= 0) return 0;
  const headerEndPos = Math.min(doc.length, Math.max(0, bounds.prefixLen - 1));
  return doc.lineAt(headerEndPos).number;
}

function getFooterFirstLineNumber(doc: EditorState['doc'], bounds: ReadonlyBounds): number | null {
  if (bounds.suffixLen <= 0) return null;
  // suffix starts with `\n`, so first footer character is at `doc.length - suffixLen + 1`
  const footerStartPos = Math.min(doc.length, Math.max(0, doc.length - bounds.suffixLen + 1));
  return doc.lineAt(footerStartPos).number;
}

function buildReadonlyLineDecorations(
  doc: EditorState['doc'],
  bounds: ReadonlyBounds
): DecorationSet {
  if (bounds.prefixLen <= 0 && bounds.suffixLen <= 0) {
    return Decoration.none;
  }
  const builder = new RangeSetBuilder<Decoration>();
  const baseDeco = Decoration.line({ class: 'cm-wgslReadonlyLine' });
  const headerEndDeco = Decoration.line({ class: 'cm-wgslReadonlyLine cm-wgslReadonlyHeaderEnd' });
  const editableFirstDeco = Decoration.line({ class: 'cm-wgslEditableFirst' });
  const editableLastDeco = Decoration.line({ class: 'cm-wgslEditableLast' });
  const editableSingleDeco = Decoration.line({
    class: 'cm-wgslEditableFirst cm-wgslEditableLast',
  });
  const footerStartDeco = Decoration.line({ class: 'cm-wgslReadonlyLine cm-wgslReadonlyFooter' });
  const headerBadge = Decoration.widget({
    widget: new ReadonlyBadgeWidget('READ-ONLY HEADER'),
    side: 1,
  });
  const footerBadge = Decoration.widget({
    widget: new ReadonlyBadgeWidget('READ-ONLY FOOTER'),
    side: 1,
  });

  const lastHeaderLine = getHeaderLastLineNumber(doc, bounds);
  for (let ln = 1; ln <= lastHeaderLine; ln += 1) {
    const lineObj = doc.line(ln);
    if (ln === lastHeaderLine) {
      builder.add(lineObj.from, lineObj.from, headerEndDeco);
      builder.add(lineObj.to, lineObj.to, headerBadge);
    } else {
      builder.add(lineObj.from, lineObj.from, baseDeco);
    }
  }

  const firstFooterLine = getFooterFirstLineNumber(doc, bounds);
  const editableFirstLineNum = lastHeaderLine + 1;
  const editableLastLineNum = firstFooterLine !== null ? firstFooterLine - 1 : doc.lines;
  if (editableFirstLineNum <= editableLastLineNum && editableFirstLineNum <= doc.lines) {
    if (editableFirstLineNum === editableLastLineNum) {
      const lineObj = doc.line(editableFirstLineNum);
      builder.add(lineObj.from, lineObj.from, editableSingleDeco);
    } else {
      const firstEditable = doc.line(editableFirstLineNum);
      builder.add(firstEditable.from, firstEditable.from, editableFirstDeco);
      const lastEditable = doc.line(editableLastLineNum);
      builder.add(lastEditable.from, lastEditable.from, editableLastDeco);
    }
  }

  if (firstFooterLine !== null) {
    for (let ln = firstFooterLine; ln <= doc.lines; ln += 1) {
      const lineObj = doc.line(ln);
      if (ln === firstFooterLine) {
        builder.add(lineObj.from, lineObj.from, footerStartDeco);
        builder.add(lineObj.to, lineObj.to, footerBadge);
      } else {
        builder.add(lineObj.from, lineObj.from, baseDeco);
      }
    }
  }
  return builder.finish();
}

const readonlyBoundsField = StateField.define<ReadonlyBounds>({
  create() {
    return { prefixLen: 0, suffixLen: 0 };
  },
  update(value, tr) {
    for (let i = 0; i < tr.effects.length; i += 1) {
      const eff = tr.effects[i];
      if (eff.is(setReadonlyBoundsEffect)) {
        return eff.value;
      }
    }
    return value;
  },
});

const readonlyLineDecorationsField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    let boundsChanged = false;
    for (let i = 0; i < tr.effects.length; i += 1) {
      if (tr.effects[i].is(setReadonlyBoundsEffect)) {
        boundsChanged = true;
        break;
      }
    }
    if (boundsChanged || tr.docChanged) {
      return buildReadonlyLineDecorations(tr.state.doc, tr.state.field(readonlyBoundsField));
    }
    return decorations;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const readonlyGuardFilter = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged) return tr;
  if (tr.annotation(externalSyncAnnotation)) return tr;

  const bounds = tr.startState.field(readonlyBoundsField);
  if (bounds.prefixLen <= 0 && bounds.suffixLen <= 0) return tr;

  const editableFrom = bounds.prefixLen;
  const editableTo = Math.max(editableFrom, tr.startState.doc.length - bounds.suffixLen);

  let blocked = false;
  tr.changes.iterChangedRanges((fromA, toA) => {
    if (fromA < editableFrom || toA > editableTo) {
      blocked = true;
    }
  });
  return blocked ? [] : tr;
});

const inlineErrorField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    let next = decorations;
    if (tr.docChanged) {
      next = next.map(tr.changes);
    }
    for (let i = 0; i < tr.effects.length; i += 1) {
      const effect = tr.effects[i];
      if (!effect.is(setInlineErrorsEffect)) continue;
      const items = effect.value;
      if (items.length === 0) {
        return Decoration.none;
      }
      const doc = tr.state.doc;
      const bounds = tr.state.field(readonlyBoundsField);
      const headerLineCount = getHeaderLastLineNumber(doc, bounds);
      const firstFooterLine = getFooterFirstLineNumber(doc, bounds);
      const bodyMaxLine =
        firstFooterLine !== null
          ? Math.max(headerLineCount + 1, firstFooterLine - 1)
          : doc.lines;
      const perLineMessage = new Map<number, string>();
      for (let j = 0; j < items.length; j += 1) {
        const d = items[j];
        const lineNum = Math.max(headerLineCount + 1, Math.min(bodyMaxLine, headerLineCount + d.line));
        if (!perLineMessage.has(lineNum)) {
          perLineMessage.set(lineNum, d.message);
        }
      }
      const sortedLines = Array.from(perLineMessage.keys()).sort((a, b) => a - b);
      const builder = new RangeSetBuilder<Decoration>();
      for (let j = 0; j < sortedLines.length; j += 1) {
        const lineNum = sortedLines[j];
        const lineObj = doc.line(lineNum);
        const msg = perLineMessage.get(lineNum) ?? '';
        builder.add(lineObj.from, lineObj.from, Decoration.line({ class: 'cm-wgslErrorLine' }));
        builder.add(
          lineObj.to,
          lineObj.to,
          Decoration.widget({ widget: new InlineErrorWidget(msg), side: 1 })
        );
      }
      return builder.finish();
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

function composeDocument(
  readonlyHeader: string,
  body: string,
  readonlyFooter: string
): {
  fullDoc: string;
  bounds: ReadonlyBounds;
} {
  const prefix = readonlyHeader ? `${readonlyHeader}\n` : '';
  const suffix = readonlyFooter ? `\n${readonlyFooter}` : readonlyHeader ? '\n}' : '';
  return {
    fullDoc: `${prefix}${body}${suffix}`,
    bounds: { prefixLen: prefix.length, suffixLen: suffix.length },
  };
}

function extractEditableBody(docText: string, bounds: ReadonlyBounds): string {
  const from = Math.min(docText.length, bounds.prefixLen);
  const to = Math.max(from, docText.length - bounds.suffixLen);
  return docText.slice(from, to);
}

export interface WgslCodeEditorProps {
  value: string;
  readonlyHeader?: string;
  readonlyFooter?: string;
  diagnostics?: WgslDiagnostic[];
  insertRequest?: { seq: number; text: string } | null;
  onChange: (nextCode: string) => void;
  onCompileShortcut: () => void;
}

export default function WgslCodeEditor({
  value,
  readonlyHeader = '',
  readonlyFooter = '',
  diagnostics = [],
  insertRequest = null,
  onChange,
  onCompileShortcut,
}: WgslCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onCompileRef = useRef(onCompileShortcut);

  onChangeRef.current = onChange;
  onCompileRef.current = onCompileShortcut;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const { fullDoc, bounds } = composeDocument(readonlyHeader, value, readonlyFooter);

    const compileKeymap = keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          onCompileRef.current();
          return true;
        },
      },
    ]);

    const state = EditorState.create({
      doc: fullDoc,
      extensions: [
        readonlyBoundsField,
        readonlyLineDecorationsField,
        readonlyGuardFilter,
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        bracketMatching(),
        indentUnit.of('  '),
        lintGutter(),
        inlineErrorField,
        wgslLanguage,
        wgslSyntaxHighlighting,
        wgslStudioTheme,
        compileKeymap,
        keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          const isExternal = update.transactions.some((tr) =>
            Boolean(tr.annotation(externalSyncAnnotation))
          );
          if (isExternal) return;
          const activeBounds = update.state.field(readonlyBoundsField);
          onChangeRef.current(extractEditableBody(update.state.doc.toString(), activeBounds));
        }),
        EditorView.contentAttributes.of({
          'aria-label': 'WGSL Fragment Body',
          spellcheck: 'false',
        }),
      ],
    });

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    view.dispatch({
      effects: [
        setReadonlyBoundsEffect.of(bounds),
        ...(bounds.prefixLen > 0
          ? [EditorView.scrollIntoView(bounds.prefixLen, { y: 'center' })]
          : []),
      ],
      selection: { anchor: bounds.prefixLen },
      annotations: externalSyncAnnotation.of(true),
    });

    return () => {
      viewRef.current = null;
      view.destroy();
    };
  }, []);

  // Sync external body, readonlyHeader, or readonlyFooter changes without resetting cursor on own edits
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentBounds = view.state.field(readonlyBoundsField);
    const currentDoc = view.state.doc.toString();
    const currentBody = extractEditableBody(currentDoc, currentBounds);
    const { fullDoc: nextDoc, bounds: nextBounds } = composeDocument(
      readonlyHeader,
      value,
      readonlyFooter
    );

    const headerChanged =
      currentBounds.prefixLen !== nextBounds.prefixLen ||
      currentDoc.slice(0, currentBounds.prefixLen) !== nextDoc.slice(0, nextBounds.prefixLen);
    const footerChanged =
      currentBounds.suffixLen !== nextBounds.suffixLen ||
      currentDoc.slice(currentDoc.length - currentBounds.suffixLen) !==
        nextDoc.slice(nextDoc.length - nextBounds.suffixLen);
    const bodyChanged = currentBody !== value;
    if (!headerChanged && !footerChanged && !bodyChanged) return;

    if (headerChanged && !bodyChanged && !footerChanged) {
      const newPrefix = nextDoc.slice(0, nextBounds.prefixLen);
      const delta = nextBounds.prefixLen - currentBounds.prefixLen;
      const prevAnchor = view.state.selection.main.anchor;
      const nextAnchor = Math.max(nextBounds.prefixLen, prevAnchor + delta);
      view.dispatch({
        changes: { from: 0, to: currentBounds.prefixLen, insert: newPrefix },
        effects: setReadonlyBoundsEffect.of(nextBounds),
        selection: { anchor: Math.min(nextDoc.length - nextBounds.suffixLen, nextAnchor) },
        annotations: externalSyncAnnotation.of(true),
      });
    } else {
      const toggleTurnedOn = currentBounds.prefixLen === 0 && nextBounds.prefixLen > 0;
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: nextDoc },
        effects: [
          setReadonlyBoundsEffect.of(nextBounds),
          ...(toggleTurnedOn
            ? [EditorView.scrollIntoView(nextBounds.prefixLen, { y: 'center' })]
            : []),
        ],
        selection: { anchor: nextBounds.prefixLen },
        annotations: externalSyncAnnotation.of(true),
      });
    }
  }, [value, readonlyHeader, readonlyFooter]);

  // Sync WebGPU & WGSL parser diagnostics to CodeMirror lint gutter, wavy underline, line highlight & inline badge
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const doc = view.state.doc;
    const bounds = view.state.field(readonlyBoundsField);
    const headerLineCount = getHeaderLastLineNumber(doc, bounds);
    const firstFooterLine = getFooterFirstLineNumber(doc, bounds);
    const bodyMaxLine =
      firstFooterLine !== null
        ? Math.max(headerLineCount + 1, firstFooterLine - 1)
        : doc.lines;

    const cmDiagnostics: Diagnostic[] = [];
    let firstErrorPos: number | null = null;
    for (let i = 0; i < diagnostics.length; i += 1) {
      const d = diagnostics[i];
      const clampedLine = Math.max(
        headerLineCount + 1,
        Math.min(bodyMaxLine, headerLineCount + d.line)
      );
      const lineObj = doc.line(clampedLine);
      const from = Math.min(lineObj.to, lineObj.from + Math.max(0, d.col - 1));
      const to = Math.min(lineObj.to, Math.max(from + 1, from + Math.max(1, d.length)));
      if (firstErrorPos === null) {
        firstErrorPos = lineObj.from;
      }
      cmDiagnostics.push({
        from,
        to: Math.max(from, to),
        severity: 'error',
        message: d.message,
      });
    }
    const lintTx = setDiagnostics(view.state, cmDiagnostics);
    const effects = [
      ...(Array.isArray(lintTx.effects) ? lintTx.effects : lintTx.effects ? [lintTx.effects] : []),
      setInlineErrorsEffect.of(diagnostics),
      ...(firstErrorPos !== null ? [EditorView.scrollIntoView(firstErrorPos, { y: 'center' })] : []),
    ];
    view.dispatch({ effects });
  }, [diagnostics, readonlyHeader, readonlyFooter]);

  // Insert a clicked input/systemUniform snippet inside the editable body region
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !insertRequest || !insertRequest.text) return;
    const bounds = view.state.field(readonlyBoundsField);
    const editableFrom = bounds.prefixLen;
    const editableTo = Math.max(editableFrom, view.state.doc.length - bounds.suffixLen);
    const sel = view.state.selection.main;
    const isInsideEditable = sel.from >= editableFrom && sel.to <= editableTo;
    const from = isInsideEditable ? sel.from : editableTo;
    const to = isInsideEditable ? sel.to : editableTo;
    const nextCursor = from + insertRequest.text.length;
    view.dispatch({
      changes: { from, to, insert: insertRequest.text },
      selection: { anchor: nextCursor },
    });
    view.focus();
  }, [insertRequest]);

  return (
    <div
      ref={hostRef}
      style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}
      data-testid="wgsl-code-editor"
    />
  );
}
