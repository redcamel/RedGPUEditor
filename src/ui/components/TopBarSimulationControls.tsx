import { Pause, Play, Square } from 'lucide-react';
import { PLAYBACK_STATE } from '../../editor/core/RuntimeSimulationTypes';
import { useEditorApp } from '../EditorAppContext';
import { usePlaybackState } from '../hooks/useEditorState';
import { EditorTooltip } from './EditorTooltip';
import styles from './TopBarSimulationControls.module.css';

export function TopBarSimulationControls() {
  const app = useEditorApp();
  const playback = usePlaybackState();

  return (
    <div
      className={styles.transport}
      role="group"
      aria-label="Simulation Playback"
      data-testid="topbar-simulation-controls"
    >
      <EditorTooltip content="Play Simulation">
        <button
          type="button"
          className={
            playback.state === PLAYBACK_STATE.PLAYING
              ? `${styles.button} ${styles.buttonPlayActive}`
              : styles.button
          }
          onClick={() => void app.playSimulation()}
          aria-label="Play Simulation"
        >
          <Play size={14} />
          <span>Play</span>
        </button>
      </EditorTooltip>
      <EditorTooltip content="Pause Simulation">
        <button
          type="button"
          className={
            playback.state === PLAYBACK_STATE.PAUSED
              ? `${styles.button} ${styles.buttonPauseActive}`
              : styles.button
          }
          disabled={playback.state === PLAYBACK_STATE.EDIT}
          onClick={() => app.pauseSimulation()}
          aria-label="Pause Simulation"
        >
          <Pause size={14} />
        </button>
      </EditorTooltip>
      <EditorTooltip content="Stop & Restore Initial Scene">
        <button
          type="button"
          className={styles.button}
          disabled={playback.state === PLAYBACK_STATE.EDIT}
          onClick={() => app.stopSimulation()}
          aria-label="Stop Simulation"
        >
          <Square size={13} />
        </button>
      </EditorTooltip>
      {playback.state !== PLAYBACK_STATE.EDIT ? (
        <span className={styles.timer} data-testid="playback-timer">
          {playback.elapsedSec.toFixed(1)}s
        </span>
      ) : null}
    </div>
  );
}
