import { describe, expect, it } from 'vitest';
import { EDITOR_EVENT, EditorEventBus } from '../../../../src/editor/core/EditorEventBus';
import { HistoryManager } from '../../../../src/editor/core/HistoryManager';
import {
  cloneTextField3DSnapshot,
  createDefaultTextField3DSnapshot,
  encodeTextFieldHtml,
  resolveTextFieldBackgroundCss,
  type TextField3DSnapshot,
} from '../../../../src/editor/core/RuntimeSimulationTypes';
import { SetTextField3DPropertyCommand } from '../../../../src/editor/core/commands/SetTextFieldPropertyCommand';

describe('TextFieldCommands & HTML/style helpers', () => {
  it('encodeTextFieldHtml escapes HTML entities and converts newlines to <br/>', () => {
    expect(encodeTextFieldHtml('Hello\nWorld')).toBe('Hello<br/>World');
    expect(encodeTextFieldHtml('A & B <script>"x"</script>\r\nLine 2')).toBe(
      'A &amp; B &lt;script&gt;&quot;x&quot;&lt;/script&gt;<br/>Line 2'
    );
  });

  it('resolveTextFieldBackgroundCss handles transparent and rgba synthesis', () => {
    expect(resolveTextFieldBackgroundCss('#111827', 0)).toBe('transparent');
    expect(resolveTextFieldBackgroundCss('#111827', 0.75)).toBe('rgba(17, 24, 39, 0.75)');
    expect(resolveTextFieldBackgroundCss('#fff', 0.5)).toBe('rgba(255, 255, 255, 0.5)');
  });

  it('cloneTextField3DSnapshot clamps numeric ranges safely', () => {
    const base = createDefaultTextField3DSnapshot();
    const clamped = cloneTextField3DSnapshot({
      ...base,
      fontSize: 500,
      backgroundOpacity: 2.5,
      padding: -10,
      borderRadius: 999,
      letterSpacing: -20,
      lineHeight: 0.1,
      worldSize: -1,
    });
    expect(clamped.fontSize).toBe(256);
    expect(clamped.backgroundOpacity).toBe(1);
    expect(clamped.padding).toBe(0);
    expect(clamped.borderRadius).toBe(64);
    expect(clamped.letterSpacing).toBe(-4);
    expect(clamped.lineHeight).toBe(0.8);
    expect(clamped.worldSize).toBe(0.01);
  });

  it('SetTextField3DPropertyCommand executes, merges by mergeKey, and undoes/redoes cleanly', () => {
    const bus = new EditorEventBus();
    const history = new HistoryManager(bus);
    const node = {};
    let live: TextField3DSnapshot = createDefaultTextField3DSnapshot();
    const events: string[] = [];
    bus.on(EDITOR_EVENT.PROPERTY_CHANGED, (e) => events.push(`${e.property}:${e.source}`));

    const next1: TextField3DSnapshot = { ...live, text: 'Stage 1\nHall A', fontSize: 40 };
    const next2: TextField3DSnapshot = { ...live, text: 'Stage 2\nHall B', fontSize: 48 };

    history.execute(
      new SetTextField3DPropertyCommand({
        node,
        nodeId: 'text-1',
        prev: live,
        next: next1,
        applyFn: (_n, s) => {
          live = s;
          return true;
        },
        eventBus: bus,
        mergeKey: 'text-edit-1',
      })
    );
    history.execute(
      new SetTextField3DPropertyCommand({
        node,
        nodeId: 'text-1',
        prev: next1,
        next: next2,
        applyFn: (_n, s) => {
          live = s;
          return true;
        },
        eventBus: bus,
        mergeKey: 'text-edit-1',
      })
    );

    expect(history.undoCount).toBe(1);
    expect(live.text).toBe('Stage 2\nHall B');
    expect(live.fontSize).toBe(48);

    history.undo();
    expect(live.text).toBe('Text 3D');
    expect(live.fontSize).toBe(72);

    history.redo();
    expect(live.text).toBe('Stage 2\nHall B');
    expect(events).toContain('textField:inspector');
    expect(events).toContain('textField:history');
  });
});
