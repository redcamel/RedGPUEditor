import { Check, Copy, Loader2, Plug } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  MCP_BRIDGE_STATE,
  type McpBridgePeerInfo,
  type McpBridgeState,
} from '../../../editor/mcp/McpTypes';
import { copyTextToClipboard } from '../../../editor/core/systemDiagnosticsInfo';
import { useEditorApp } from '../../EditorAppContext';
import { ICON_SIZE } from '../../iconSizes';
import styles from './McpStatusPopover.module.css';

const MCP_JSON_SNIPPET = `{
  "mcpServers": {
    "redgpu-editor": {
      "command": "npx",
      "args": ["-y", "redgpu-editor-mcp@latest"]
    }
  }
}`;

const MCP_CODEX_TOML_SNIPPET = `[mcp_servers.redgpu-editor]
command = "npx"
args = ["-y", "redgpu-editor-mcp@latest"]`;

const MCP_CLIENT_PRESETS = [
  {
    id: 'antigravity',
    label: 'Antigravity',
    configPath: '~/.gemini/config/mcp_config.json',
    copyLabel: 'Copy JSON',
    snippet: MCP_JSON_SNIPPET,
  },
  {
    id: 'claude',
    label: 'Claude',
    configPath: 'claude_desktop_config.json / .mcp.json',
    copyLabel: 'Copy JSON',
    snippet: MCP_JSON_SNIPPET,
  },
  {
    id: 'codex',
    label: 'Codex (GPT)',
    configPath: '~/.codex/config.toml',
    copyLabel: 'Copy TOML',
    snippet: MCP_CODEX_TOML_SNIPPET,
  },
  {
    id: 'ide',
    label: 'Cursor / IDE',
    configPath: '.cursor/mcp.json · Windsurf · VS Code',
    copyLabel: 'Copy JSON',
    snippet: MCP_JSON_SNIPPET,
  },
] as const;

type McpClientPresetId = (typeof MCP_CLIENT_PRESETS)[number]['id'];

export function McpStatusPopover() {
  const app = useEditorApp();
  const [open, setOpen] = useState(false);
  const [mcpState, setMcpState] = useState<McpBridgeState>(() => app.mcp.state);
  const [mcpEnabled, setMcpEnabled] = useState<boolean>(() => app.mcp.enabled);
  const [peerInfo, setPeerInfo] = useState<McpBridgePeerInfo | null>(() => app.mcp.peerInfo);
  const [selectedClientId, setSelectedClientId] = useState<McpClientPresetId>('antigravity');
  const [copied, setCopied] = useState(false);
  const [activeToolName, setActiveToolName] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activePreset =
    MCP_CLIENT_PRESETS.find((item) => item.id === selectedClientId) ?? MCP_CLIENT_PRESETS[0];

  useEffect(() => {
    setMcpState(app.mcp.state);
    setMcpEnabled(app.mcp.enabled);
    setPeerInfo(app.mcp.peerInfo);
    const unsubState = app.mcp.subscribe((nextState, nextEnabled) => {
      setMcpState(nextState);
      setMcpEnabled(nextEnabled);
      setPeerInfo(app.mcp.peerInfo);
    });
    const unsubActivity = app.mcp.subscribeActivity((event) => {
      if (activityTimerRef.current !== null) {
        clearTimeout(activityTimerRef.current);
        activityTimerRef.current = null;
      }
      setActiveToolName(event.toolName);
      setIsBusy(true);
      if (event.phase !== 'start' && event.activeCount === 0) {
        activityTimerRef.current = setTimeout(() => {
          activityTimerRef.current = null;
          setIsBusy(false);
          setActiveToolName(null);
        }, 4500);
      }
    });
    return () => {
      unsubState();
      unsubActivity();
      if (activityTimerRef.current !== null) {
        clearTimeout(activityTimerRef.current);
        activityTimerRef.current = null;
      }
    };
  }, [app]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(activePreset.snippet);
    if (!ok) return;
    setCopied(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, 1500);
  };

  const dotClass = isBusy
    ? styles.dotBusy
    : mcpState === MCP_BRIDGE_STATE.CONNECTED
      ? styles.dotConnected
      : mcpState === MCP_BRIDGE_STATE.CONNECTING
        ? styles.dotConnecting
        : styles.dotOff;

  const peerDisplayName = peerInfo?.clientName
    ? peerInfo.clientVersion
      ? `${peerInfo.clientName} (${peerInfo.clientVersion})`
      : peerInfo.clientName
    : null;

  const statusLabel =
    mcpState === MCP_BRIDGE_STATE.CONNECTED
      ? isBusy && activeToolName
        ? `Working (${activeToolName})`
        : isBusy
          ? 'Working...'
          : 'Connected'
      : mcpState === MCP_BRIDGE_STATE.CONNECTING
        ? 'Waiting...'
        : 'Off';

  const triggerTooltip =
    mcpState === MCP_BRIDGE_STATE.CONNECTED && peerDisplayName
      ? `MCP Bridge (Connected · ${peerDisplayName}) — Click to configure`
      : `MCP Bridge (${statusLabel}) — Click to configure`;

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button
        type="button"
        className={`${styles.triggerBtn} ${mcpEnabled || open ? styles.triggerBtnActive : ''} ${isBusy ? styles.triggerBtnBusy : ''}`}
        data-testid="status-mcp-toggle"
        title={triggerTooltip}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={dotClass} aria-hidden="true" />
        {isBusy ? (
          <Loader2 size={ICON_SIZE.XS} className={styles.workingSpinner} aria-hidden="true" />
        ) : (
          <Plug size={ICON_SIZE.XS} />
        )}
        <span>
          {isBusy
            ? 'Working'
            : mcpState === MCP_BRIDGE_STATE.CONNECTING
              ? 'MCP...'
              : 'MCP'}
        </span>
        {isBusy && activeToolName && (
          <span className={styles.toolBadge} data-testid="mcp-active-tool">
            · {activeToolName}
          </span>
        )}
      </button>

      {open && (
        <div className={styles.popover} data-testid="mcp-status-popover">
          <div className={styles.headerRow}>
            <div className={styles.titleGroup}>
              <span className={dotClass} aria-hidden="true" />
              <span>MCP Bridge</span>
              <span className={styles.statusText}>({statusLabel})</span>
            </div>
            <button
              type="button"
              className={`${styles.toggleBtn} ${mcpEnabled ? styles.toggleBtnOn : ''}`}
              data-testid="mcp-connect-switch"
              onClick={() => {
                app.mcp.toggle();
              }}
            >
              {mcpEnabled ? 'Disconnect' : 'Connect'}
            </button>
          </div>

          {mcpState === MCP_BRIDGE_STATE.CONNECTED && peerInfo && (
            <div className={styles.peerCard} data-testid="mcp-peer-info">
              <div className={styles.peerPrimary}>
                <span className={styles.peerLabel}>Client</span>
                <span className={styles.peerName} title={peerDisplayName ?? 'Unknown client'}>
                  {peerDisplayName ?? 'Connected (awaiting handshake)'}
                </span>
              </div>
              {peerInfo.bridgeVersion && (
                <span className={styles.peerMeta}>v{peerInfo.bridgeVersion}</span>
              )}
            </div>
          )}

          <p className={styles.subtitle}>
            Connect your AI agent to build, style, and control this 3D scene directly.
          </p>

          <div className={styles.clientTabs} role="tablist" aria-label="MCP Client">
            {MCP_CLIENT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                role="tab"
                aria-selected={preset.id === activePreset.id}
                className={`${styles.clientTab} ${
                  preset.id === activePreset.id ? styles.clientTabActive : ''
                }`}
                onClick={() => {
                  setSelectedClientId(preset.id);
                  setCopied(false);
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className={styles.section}>
            <div className={styles.sectionHeader}>
              <span className={styles.configPath} title={activePreset.configPath}>
                {activePreset.configPath}
              </span>
              <button
                type="button"
                className={`${styles.copyBtn} ${copied ? styles.copyBtnDone : ''}`}
                onClick={() => {
                  void handleCopy();
                }}
              >
                {copied ? (
                  <>
                    <Check size={ICON_SIZE.XS} />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={ICON_SIZE.XS} />
                    <span>{activePreset.copyLabel}</span>
                  </>
                )}
              </button>
            </div>
            <pre className={styles.codeBlock}>{activePreset.snippet}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
