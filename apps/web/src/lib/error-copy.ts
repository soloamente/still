/**
 * The line to show someone for a caught error. Sense throws plain `Error`s with
 * written copy; anything the browser throws ("Failed to fetch") gets `fallback`.
 */
export function errorCopy(error: unknown, fallback: string): string {
	const isWritten = error instanceof Error && error.name === "Error";
	return (isWritten && error.message.trim()) || fallback;
}
