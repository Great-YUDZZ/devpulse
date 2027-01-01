import * as path from 'path';
import * as vscode from 'vscode';
import { ActivityIncrement } from '../core/types';
import { ActivitySession, SessionContext } from './activitySession';
import { matchesAnyPattern } from './glob';

export interface TrackerCallbacks {
  onIncrement: (increment: ActivityIncrement) => void;
  onStateChange: () => void;
}

export interface TrackerOptions {
  deviceId: string;
  idleTimeoutMs: number;
  heartbeatMs: number;
  excludePatterns: string[];
  getTodayMinutes: () => number;
  goalMinutesPerDay: number;
}

export function formatDuration(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes);
  if (rounded < 60) {
    return `${rounded}m`;
  }
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

/**
 * Adapter VS Code untuk ActivitySession.
 * Semua keputusan "dihitung atau tidak" berada di sesi murni;
 * kelas ini hanya menerjemahkan event editor menjadi panggilan sesi.
 */
export class ActivityTracker implements vscode.Disposable {
  private readonly session: ActivitySession;
  private readonly statusBar: vscode.StatusBarItem;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly heartbeat: NodeJS.Timeout;
  private excludePatterns: string[];
  private goalMinutesPerDay: number;

  constructor(private readonly options: TrackerOptions, private readonly callbacks: TrackerCallbacks) {
    this.session = new ActivitySession({
      idleTimeoutMs: options.idleTimeoutMs,
      deviceId: options.deviceId,
    });
    this.excludePatterns = options.excludePatterns;
    this.goalMinutesPerDay = options.goalMinutesPerDay;

    this.statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 99);
    this.statusBar.command = 'devpulse.togglePause';
    this.updateStatusBar();

    this.registerEvents();
    this.heartbeat = setInterval(() => this.onHeartbeat(), options.heartbeatMs);
  }

  updateSettings(idleTimeoutMs: number, excludePatterns: string[], goalMinutesPerDay: number): void {
    this.session.setIdleTimeout(idleTimeoutMs);
    this.excludePatterns = excludePatterns;
    this.goalMinutesPerDay = goalMinutesPerDay;
    this.updateStatusBar();
  }

  togglePause(): boolean {
    const next = !this.session.isPaused();
    this.session.setPaused(next, Date.now());
    this.updateStatusBar();
    this.callbacks.onStateChange();
    return next;
  }

  isPaused(): boolean {
    return this.session.isPaused();
  }

  refreshStatusBar(): void {
    this.updateStatusBar();
  }

  dispose(): void {
    clearInterval(this.heartbeat);
    for (const disposable of this.disposables) {
      disposable.dispose();
    }
    this.statusBar.dispose();
  }

  private registerEvents(): void {
    const push = (disposable: vscode.Disposable) => this.disposables.push(disposable);

    push(
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        if (editor) {
          this.touchDocument(editor.document);
        }
        this.updateStatusBar();
      })
    );

    push(
      vscode.workspace.onDidChangeTextDocument((event) => {
        const active = vscode.window.activeTextEditor;
        if (!active || event.document !== active.document) {
          return;
        }
        const context = this.contextForDocument(event.document);
        if (!context) {
          this.session.recordActivity(Date.now(), null);
          return;
        }
        const edit = this.session.recordEdit(Date.now(), context);
        if (edit) {
          this.callbacks.onIncrement(edit);
        }
      })
    );

    push(
      vscode.workspace.onDidSaveTextDocument((document) => {
        const context = this.contextForDocument(document);
        this.session.recordActivity(Date.now(), context);
      })
    );

    push(
      vscode.window.onDidChangeTextEditorSelection(() => {
        this.session.recordActivity(Date.now());
      })
    );

    push(
      vscode.window.onDidChangeWindowState((state) => {
        this.session.setFocused(state.focused, Date.now());
        this.updateStatusBar();
      })
    );

    const active = vscode.window.activeTextEditor;
    if (active) {
      this.touchDocument(active.document);
    }
  }

  private touchDocument(document: vscode.TextDocument): void {
    const context = document.uri.scheme === 'file' || document.uri.scheme === 'untitled'
      ? this.contextForDocument(document)
      : null;
    this.session.recordActivity(Date.now(), context);
  }

  private onHeartbeat(): void {
    for (const increment of this.session.tick(Date.now())) {
      this.callbacks.onIncrement(increment);
    }
    this.updateStatusBar();
  }

  private updateStatusBar(): void {
    if (this.session.isPaused()) {
      this.statusBar.text = 'DevPulse paused';
      this.statusBar.tooltip = 'DevPulse sedang pause. Klik untuk melanjutkan tracking.';
    } else {
      const today = formatDuration(this.options.getTodayMinutes());
      this.statusBar.text = `DevPulse ${today} today`;
      this.statusBar.tooltip = `Waktu coding hari ini ${today} dari goal ${formatDuration(this.goalMinutesPerDay)}. Klik untuk pause.`;
    }
    this.statusBar.show();
  }

  /**
   * Context sesi untuk satu dokumen, atau null bila dokumen dikecualikan.
   * Hanya path relatif dan nama folder project yang disimpan, tidak pernah path absolut.
   */
  private contextForDocument(document: vscode.TextDocument): SessionContext | null {
    if (document.uri.scheme !== 'file' && document.uri.scheme !== 'untitled') {
      return null;
    }
    const workspaceFolder = vscode.workspace.getWorkspaceFolder(document.uri);
    const project = workspaceFolder?.name ?? 'No Workspace';
    const relativePath = workspaceFolder
      ? vscode.workspace.asRelativePath(document.uri, false)
      : path.basename(document.uri.fsPath || document.fileName);
    const candidates = [relativePath, path.basename(relativePath)];
    if (matchesAnyPattern(candidates, this.excludePatterns)) {
      return null;
    }
    return {
      project,
      language: document.languageId || 'plaintext',
      file: relativePath.replace(/\\/g, '/'),
    };
  }
}
