import { Pause, Play, Square } from 'lucide-react';
import { PLAYBACK_STATE } from '../../editor/core/RuntimeSimulationTypes';
import { useEditorApp } from '../EditorAppContext';
import { usePlaybackState } from '../hooks/useEditorState';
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
      <button
        type="button"
        className={
          playback.state === PLAYBACK_STATE.PLAYING
            ? `${styles.button} ${styles.buttonPlayActive}`
            : styles.button
        }
        onClick={() => void app.playSimulation()}
        title="Play Simulation"
        aria-label="Play Simulation"
      >
        <Play size={12} />
        <span>Play</span>
      </button>
      <button
        type="button"
        className={
          playback.state === PLAYBACK_STATE.PAUSED
            ? `${styles.button} ${styles.buttonPauseActive}`
            : styles.button
        }
        disabled={playback.state === PLAYBACK_STATE.EDIT}
        onClick={() => app.pauseSimulation()}
        title="Pause Simulation"
        aria-label="Pause Simulation"
      >
        <Pause size={12} />
      </button>
      <button
        type="button"
        className={styles.button}
        disabled={playback.state === PLAYBACK_STATE.EDIT}
        onClick={() => app.stopSimulation()}
        title="Stop & Restore Initial Scene"
        aria-label="Stop Simulation"
      >
        <Square size={11} />
      </button>
      {playback.state !== PLAYBACK_STATE.EDIT ? (
        <span className={styles.timer} data-testid="playback-timer">
          {playback.elapsedSec.toFixed(1)}s
        </span>
      ) : null}
    </div>
  );
}
