/**
 * Manual chunk groups for the production build (`build.rollupOptions.output.codeSplitting.groups` in
 * vite.config.ts). Kept here so the rules are tested (chunkGroups.test.ts): a group that catches a file the
 * start imports statically pulls the whole group onto the start path without any build error.
 */

export interface ChunkGroup {
  name: string;
  test: RegExp;
  maxModuleSize?: number;
  includeDependenciesRecursively?: boolean;
}

export const CHUNK_GROUPS: ChunkGroup[] = [
  // One stable vendor chunk for the libraries every start needs: its hash only changes with a
  // dependency update, so an app update re-downloads less (before, react-dom shared a chunk with app
  // code). Measured: 2 requests fewer on the critical path, no byte added to a lazy path. The date-fns
  // locale helpers (`locale/_lib`) are shared by the eager German and the lazy English locales: without the
  // group they became a chunk of their own on the critical path.
  {
    name: 'vendor',
    test: /(?:node_modules[\\/](react|react-dom|scheduler|react-router|dexie|dexie-react-hooks|zod|zustand)[\\/])|node_modules[\\/]date-fns[\\/]locale[\\/]_lib[\\/]/,
  },
  // The lazy manifest parts' readers (core/modules/lazyPart.ts) as one file: start and settings page both import
  // them, and alone `core/settings/fields.ts` became an extra request on the start path. `ai/query/schema.ts`
  // already shared a chunk with `ai/scope.ts`; it stays in the list so that chunk is not split anew.
  {
    name: 'lazy-parts',
    test: /[\\/]src[\\/]core[\\/](settings[\\/]fields|modules[\\/]lazyPart|ai[\\/]scope|ai[\\/]query[\\/]schema)\.ts$/,
    includeDependenciesRecursively: false,
  },
  // The settings page (layout, registry, shared pieces) as one file: it left the start bundle and
  // loads right after the start (`preloadSettings` in router.tsx). Without this group its many
  // small shared modules become one file each. The section components stay chunks of their own.
  // Every file of `pages/settings` that router.tsx or the shell imports statically (today `modulePath.ts`
  // and `legacyRoutes.tsx`) must be excluded here, or the whole settings chunk lands on the start path.
  // The modules' assistant schemas (`aiSchema` loaders, core/ai/scope.ts): plain data, loaded together after
  // the first render, so one request instead of one per module.
  {
    name: 'ai-schemas',
    test: /[\\/]src[\\/]modules[\\/][^\\/]+[\\/]ai\.ts$/,
    includeDependenciesRecursively: false,
  },
  // The rows of every module's settings page (`settings.fields` loaders, core/settings/fields.ts) as one file.
  {
    name: 'settings-fields',
    test: /[\\/]src[\\/]modules[\\/][^\\/]+[\\/]settingsFields\.ts$/,
    includeDependenciesRecursively: false,
  },
  {
    name: 'settings',
    test: /[\\/]src[\\/]pages[\\/]settings[\\/](?!modulePath\.ts$|legacyRoutes\.tsx$|[^\\/]*Section\.tsx$)/,
    includeDependenciesRecursively: false,
  },
  // Small sections (a switch or two) in one file as well; the large ones keep their own chunk.
  {
    name: 'settings-small',
    test: /[\\/]src[\\/]pages[\\/]settings[\\/][^\\/]*Section\.tsx$/,
    maxModuleSize: 6144,
    includeDependenciesRecursively: false,
  },
];

/** The first group whose test matches a module id (as the bundler assigns it, size limits aside). */
export const chunkGroupOf = (moduleId: string): string | undefined =>
  CHUNK_GROUPS.find((g) => g.test.test(moduleId))?.name;
