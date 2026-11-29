/**
 * A file dropped where no page takes it must never open in the app window: the browser (and the desktop webview,
 * whose own drop handling is off so pages get HTML5 drops – finance's import) would navigate to the file and the app
 * would be gone. Every file drag is cancelled here; a page that takes files (finance) handles them itself.
 */
const carriesFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

export function installFileDropGuard(target: Pick<Window, 'addEventListener'> = window): void {
  const cancel = (e: DragEvent) => {
    if (carriesFiles(e)) e.preventDefault();
  };
  target.addEventListener('dragover', cancel);
  target.addEventListener('drop', cancel);
}
