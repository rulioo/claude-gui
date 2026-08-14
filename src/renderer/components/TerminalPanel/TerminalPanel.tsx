import React, { useEffect, useRef, useCallback } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';

interface TerminalPanelProps {
  projectId: string;
  projectDir: string;
  visible?: boolean;
  onTerminalCreated?: (terminalId: string) => void;
}

const DARK_ANSI = {
  black: '#000000',
  red: '#cd3131',
  green: '#0dbc79',
  yellow: '#e5e510',
  blue: '#2472c8',
  magenta: '#bc3fbc',
  cyan: '#11a8cd',
  white: '#e5e5e5',
  brightBlack: '#666666',
  brightRed: '#f14c4c',
  brightGreen: '#23d18b',
  brightYellow: '#f5f543',
  brightBlue: '#3b8eea',
  brightMagenta: '#d670d6',
  brightCyan: '#29b8db',
  brightWhite: '#ffffff',
};

const LIGHT_ANSI = {
  black: '#000000',
  red: '#c62828',
  green: '#2e7d32',
  yellow: '#b8860b',
  blue: '#0a6cd6',
  magenta: '#8e24aa',
  cyan: '#00838f',
  white: '#3a3a3a',
  brightBlack: '#7a7a7a',
  brightRed: '#d63447',
  brightGreen: '#0d9e6e',
  brightYellow: '#a87900',
  brightBlue: '#0a84ff',
  brightMagenta: '#b052c9',
  brightCyan: '#1598a6',
  brightWhite: '#1a1a1a',
};

/** Build the xterm theme from the app's CSS variables so it matches dark/light. */
function buildXtermTheme(): Record<string, string> {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string) => cs.getPropertyValue(n).trim();
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  return {
    background: v('--bg-primary') || '#1e1e1e',
    foreground: v('--text-primary') || '#d4d4d4',
    cursor: v('--text-primary') || '#ffffff',
    selectionBackground: v('--accent-color') || '#264f78',
    ...(isLight ? LIGHT_ANSI : DARK_ANSI),
  };
}

const TerminalPanel: React.FC<TerminalPanelProps> = ({ projectId, projectDir, visible, onTerminalCreated }) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const terminalIdRef = useRef<string | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  const doFit = useCallback(() => {
    if (!fitAddonRef.current || !terminalRef.current) return;
    // Only fit if container has real dimensions
    if (terminalRef.current.clientWidth < 10 || terminalRef.current.clientHeight < 10) return;
    try {
      fitAddonRef.current.fit();
    } catch {
      // fit may fail
    }
  }, []);

  const initTerminal = useCallback(async () => {
    if (!terminalRef.current) return;

    // Clean up previous
    if (cleanupRef.current) cleanupRef.current();
    if (xtermRef.current) xtermRef.current.dispose();

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'bar',
      fontSize: 14,
      fontFamily: 'Consolas, "Courier New", monospace',
      theme: buildXtermTheme(),
      allowProposedApi: true,
      scrollback: 10000,
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    term.open(terminalRef.current);

    xtermRef.current = term;
    fitAddonRef.current = fitAddon;

    // Initial fit attempts — layout may not be ready yet
    requestAnimationFrame(() => doFit());
    setTimeout(() => doFit(), 80);
    setTimeout(() => doFit(), 250);

    try {
      const terminalId = await window.api.terminal.create(projectId, projectDir);
      terminalIdRef.current = terminalId;
      onTerminalCreated?.(terminalId);

      const removeData = window.api.terminal.onData((tId, data) => {
        if (tId === terminalIdRef.current) term.write(data);
      });

      const removeExit = window.api.terminal.onExit((tId, code) => {
        if (tId === terminalIdRef.current) {
          term.write(`\r\n\r\n[进程已退出, 退出码: ${code}]\r\n`);
          term.write('[按 Enter 重新连接...]\r\n');
        }
      });

      cleanupRef.current = () => {
        removeData();
        removeExit();
      };

      term.onData((data) => {
        // Windows shells (PowerShell / cmd) expect BS (\x08) for backspace,
        // while xterm.js sends DEL (\x7f) by default — translate it so the
        // Backspace key actually deletes the character before the cursor.
        const translated = data.replace(/\x7f/g, '\x08');
        window.api.terminal.write(terminalIdRef.current!, translated);
      });

      // Make sure the terminal is focused so keyboard input works immediately
      term.focus();

      // Welcome banner
      term.write('\x1b[1;36m╔════════════════════════════════════════╗\x1b[0m\r\n');
      term.write('\x1b[1;36m║   🖥️  Claude GUI Terminal              ║\x1b[0m\r\n');
      term.write('\x1b[1;36m║   输入 claude 启动 Claude Code         ║\x1b[0m\r\n');
      term.write('\x1b[1;36m╚════════════════════════════════════════╝\x1b[0m\r\n\r\n');
    } catch (err) {
      term.write(`\r\n\x1b[31m终端创建失败: ${err}\x1b[0m\r\n`);
    }
  }, [projectId, projectDir, onTerminalCreated, doFit]);

  useEffect(() => {
    initTerminal();

    // ResizeObserver with debounce — only fires when container has real size.
    // Guarded with clientWidth check to prevent zero-width fit loops.
    let timer: ReturnType<typeof setTimeout>;
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => doFit(), 150);
    });
    if (terminalRef.current) {
      ro.observe(terminalRef.current);
    }

    return () => {
      cleanupRef.current?.();
      if (terminalIdRef.current) {
        window.api.terminal.destroy(terminalIdRef.current);
      }
      xtermRef.current?.dispose();
      ro.disconnect();
      clearTimeout(timer);
    };
  }, [initTerminal, doFit]);

  // Extra fit when tab becomes visible (layout may have been zero-size before)
  useEffect(() => {
    if (visible) {
      requestAnimationFrame(() => doFit());
      setTimeout(() => doFit(), 100);
      setTimeout(() => doFit(), 300);
    }
  }, [visible, doFit]);

  // Keep the terminal colors in sync with the app theme (dark/light switch)
  useEffect(() => {
    const html = document.documentElement;
    const observer = new MutationObserver(() => {
      const term = xtermRef.current;
      if (term) term.options.theme = buildXtermTheme();
    });
    observer.observe(html, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return (
    <div className="terminal-panel">
      <div className="terminal-header">
        <span className="terminal-title">💻 终端 - {projectDir}</span>
        <button className="btn btn-sm btn-secondary" onClick={initTerminal} title="重新连接">
          🔄 重连
        </button>
      </div>
      <div className="terminal-container" ref={terminalRef} />
    </div>
  );
};

export default TerminalPanel;
