/**
 * Whether a file URI names something inside a directory.
 *
 * Decides what the import may move or delete, so anything unclear counts as outside.
 * No imports, so scripts/tests/ can compile it on its own.
 */
export function isInsideDirectory(uri: string, directory: string | null | undefined): boolean {
    if (!directory) return false;
    const path = toPath(uri);
    const parent = toPath(directory.endsWith("/") ? directory : `${directory}/`);
    if (path == null || parent == null) return false;
    if (path.split("/").includes("..")) return false;
    return path.length > parent.length && path.startsWith(parent);
}

/** iOS names the same folder both /var/... and /private/var/... */
function toPath(uri: string): string | null {
    if (!uri.startsWith("file://")) return null;
    try {
        return decodeURIComponent(uri.slice("file://".length)).replace(/^\/private(?=\/var\/)/, "");
    } catch {
        return null;
    }
}
