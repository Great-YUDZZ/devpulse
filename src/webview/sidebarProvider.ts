import { randomBytes } from 'crypto';
import * as vscode from 'vscode';
import { DashboardData, DayDetail, ExtensionToWebview, WebviewToExtension } from './protocol';

export interface SidebarCallbacks {
  loadDashboard: () => Promise<DashboardData>;
  loadDayDetail: (date: string) => Promise<DayDetail>;
  togglePause: () => Promise<void>;
  syncNow: () => Promise<void>;
}

/**
 * Provider untuk satu WebviewView di sidebar.
 * Extension host mengirim data jadi; webview hanya merender dan mengirim aksi pengguna.
 */
export class SidebarProvider implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly callbacks: SidebarCallbacks
  ) {}

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this.view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.extensionUri, 'media'),
        vscode.Uri.joinPath(this.extensionUri, 'out', 'src', 'webview'),
      ],
    };
    webviewView.webview.html = this.getHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (message: WebviewToExtension) => {
      switch (message.type) {
        case 'ready':
        case 'refresh':
          await this.refresh();
          break;
        case 'selectDay':
          await this.sendDayDetail(message.date);
          break;
        case 'togglePause':
          await this.callbacks.togglePause();
          await this.refresh();
          break;
        case 'syncNow':
          await this.callbacks.syncNow();
          await this.refresh();
          break;
      }
    });

    webviewView.onDidDispose(() => {
      this.view = undefined;
    });
    webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) {
        void this.refresh();
      }
    });
  }

  async refresh(): Promise<void> {
    if (!this.view) {
      return;
    }
    try {
      const data = await this.callbacks.loadDashboard();
      this.post({ type: 'dashboard', data });
    } catch (error) {
      console.error('DevPulse: gagal memuat dashboard', error);
    }
  }

  async sendDayDetail(date: string): Promise<void> {
    try {
      const detail = await this.callbacks.loadDayDetail(date);
      this.post({ type: 'dayDetail', detail });
    } catch (error) {
      console.error('DevPulse: gagal memuat detail hari', error);
    }
  }

  private post(message: ExtensionToWebview): void {
    void this.view?.webview.postMessage(message);
  }

  private getHtml(webview: vscode.Webview): string {
    const cssUri = webview.asWebviewUri(vscode.Uri.joinPath(this.extensionUri, 'media', 'sidebar.css'));
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'out', 'src', 'webview', 'sidebar.js')
    );
    const nonce = randomBytes(16).toString('base64');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="${cssUri}" rel="stylesheet">
  <title>DevPulse</title>
</head>
<body>
  <main id="app" class="app"><p class="muted">Memuat DevPulse...</p></main>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}
