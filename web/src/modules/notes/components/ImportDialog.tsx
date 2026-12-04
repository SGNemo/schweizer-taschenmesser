import { useState } from 'react';
import { isHiddenPath } from '@/importers/files';
import { byFolderOrder } from '@/importers/obsidian/parse';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Dialog, FileField } from '@/ui';
import { noteKey, parseImport, TEXT_FILE, type ImportedPage } from '../exchange';
import { nextNotebookOrder } from '../logic';
import { noteRepo, notebookRepo } from '../repo';
import styles from './Dialogs.module.css';
import { tNotes } from '@/strings.notes';

type Result = { pages: ImportedPage[]; fresh: ImportedPage[]; skipped: number };

/** Import `.md` / `.txt` files (several at once) or a folder: the folder becomes a notebook. */
export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [result, setResult] = useState<Result | null>(null);
  const s = tNotes.importMenu;

  const close = () => {
    setResult(null);
    onClose();
  };

  async function read(list: FileList | null) {
    if (!list || list.length === 0) return;
    const picked = await Promise.all(
      [...list].map(async (f) => {
        const path = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
        // Only notes are read; plugins, git objects and pictures of an export only need their path.
        const read = TEXT_FILE.test(path) && !isHiddenPath(path);
        return {
          path,
          text: read ? await f.text() : '',
          ...(f.lastModified > 0 ? { modifiedAt: f.lastModified } : {}),
        };
      }),
    );
    const parsed = parseImport(picked);
    const known = new Set((await noteRepo.active().toArray()).map((n) => noteKey(n.title, n.body)));
    const seen = new Set<string>();
    const fresh = parsed.pages.filter((p) => {
      const key = noteKey(p.title, p.body);
      if (known.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    setResult({ ...parsed, fresh });
  }

  async function run() {
    if (!result) return;
    const books = await notebookRepo.active().toArray();
    const idOf = new Map(books.map((b) => [b.name.trim().toLowerCase(), b.id]));
    let order = nextNotebookOrder(books);
    // Numbered folders (`10_Arbeit`, `20_Privat`) keep their order as notebooks.
    const names = [...new Set(result.fresh.map((p) => p.folder).filter((f): f is string => !!f))];
    names.sort(byFolderOrder);
    for (const name of names) {
      if (idOf.has(name.trim().toLowerCase())) continue;
      const created = await notebookRepo.create({
        name,
        tone: idOf.size % 6,
        icon: 'note',
        order,
      });
      order += 10;
      idOf.set(name.trim().toLowerCase(), created.id);
    }
    await noteRepo.createMany(
      result.fresh.map((p) => ({
        data: {
          title: p.title,
          body: p.body,
          pinned: false,
          notebookId: p.folder ? (idOf.get(p.folder.trim().toLowerCase()) ?? null) : null,
          order: 0,
        },
        // The note keeps its own date (front matter, else the file's): D17, round 5.
        ...(p.dates ? { at: p.dates } : {}),
      })),
    );
    useUiStore.getState().toast(s.done(result.fresh.length));
    close();
  }

  const folders = new Set(result?.fresh.map((p) => p.folder).filter(Boolean)).size;
  const duplicates = result ? result.pages.length - result.fresh.length : 0;
  return (
    <Dialog open={open} onClose={close} title={s.title}>
      <div className={styles.history}>
        <p className={styles.trashMeta}>{s.hint}</p>
        <FileField
          label={s.filesLabel}
          buttonLabel={s.files}
          multiple
          accept=".md,.markdown,.txt,text/markdown,text/plain"
          onFiles={(list) => void read(list)}
        />
        <FileField
          label={s.folderLabel}
          buttonLabel={s.folder}
          directory
          onFiles={(list) => void read(list)}
        />
        {result ? (
          result.fresh.length === 0 ? (
            <p role="status">{duplicates > 0 ? s.duplicates(duplicates) : s.none}</p>
          ) : (
            <>
              <p role="status">{s.summary(result.fresh.length, folders)}</p>
              {duplicates > 0 ? (
                <p className={styles.trashMeta}>{s.duplicates(duplicates)}</p>
              ) : null}
              <div className={styles.actions}>
                <Button onClick={close}>{t.actions.cancel}</Button>
                <Button variant="primary" onClick={() => void run()}>
                  {s.confirm}
                </Button>
              </div>
            </>
          )
        ) : null}
      </div>
    </Dialog>
  );
}
