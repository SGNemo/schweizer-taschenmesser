// Types for add-headers.mjs (plain ESM so the deploy workflow runs it with node, no build step).
export function inlineScripts(html: string): string[];
export function scriptHashes(bodies: string[]): string[];
export function withHashes(headers: string, hashes: string[]): string;
export function withNoindex(headers: string): string;
