export interface EditorCommand {
  name: string;
  mergeKey?: string;
  execute(): void;
  undo(): void;
  canMerge?(next: EditorCommand): boolean;
  merge?(next: EditorCommand): void;
  onEvict?(reason: 'overflow' | 'cleared' | 'redoDiscarded'): void;
}
