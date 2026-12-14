import type { EditorState } from '../EditorState';
import type { EditorCommand } from './EditorCommand';

export class SetSceneNameCommand implements EditorCommand {
  name = 'Rename Scene';
  #state: EditorState;
  #prevName: string;
  #nextName: string;

  constructor(state: EditorState, prevName: string, nextName: string) {
    this.#state = state;
    this.#prevName = prevName;
    this.#nextName = nextName;
  }

  execute(): void {
    this.#state.setSceneName(this.#nextName);
  }

  undo(): void {
    this.#state.setSceneName(this.#prevName);
  }
}
