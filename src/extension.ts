import * as vscode from 'vscode';

/**
 * Entry point extension.
 * Tahap 0: registrasi minimal agar scaffold bisa di-compile dan diuji.
 * Modul tracking, git, sidebar, dan sync akan dihubungkan di tahap berikutnya.
 */
export function activate(context: vscode.ExtensionContext): void {
  const showInfo = vscode.commands.registerCommand('devpulse.showInfo', async () => {
    const idleTimeout = vscode.workspace
      .getConfiguration('devpulse')
      .get<number>('idleTimeoutMinutes', 5);
    await vscode.window.showInformationMessage(
      `DevPulse scaffold aktif. Idle timeout: ${idleTimeout} menit.`
    );
  });

  context.subscriptions.push(showInfo);
}

export function deactivate(): void {
  // Tidak ada resource yang perlu dilepas pada tahap scaffold.
}
