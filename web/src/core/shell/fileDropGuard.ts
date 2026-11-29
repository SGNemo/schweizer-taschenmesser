/**
 * A file dropped where no page takes it must never open in the app window: the browser (and the desktop webview,
 * whose own drop handling is off so pages get HTML5 drops – finance's import) would navigate to the file and the app
 * would be gone. Every file drag is cancelled here; a page that takes files (finance) handles them itself.
 */
const carriesFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

export const onFileInput = (e: Event): boolean =>
  Boolean((e.target as Element | null)?.closest?.('input[type=file]'));

export function installFileDropGuard(target: Pick<Window, 'addEventListener'> = window): void {
  const cancel = (e: DragEvent) => {
    // A native file field takes the dropped file itself (`ui/FileField.tsx`).
    if (carriesFiles(e) && !onFileInput(e)) e.preventDefault();
  };
  target.addEventListener('dragover', cancel);
  target.addEventListener('drop', cancel);
}
