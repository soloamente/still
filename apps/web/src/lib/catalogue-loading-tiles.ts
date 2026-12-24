/** Columns in a resolved `grid-template-columns` value, e.g. `"120px 120px"`. */
export function gridColumnCount(gridTemplateColumns: string): number {
	const value = gridTemplateColumns.trim();
	return value === "" || value === "none" ? 0 : value.split(/\s+/).length;
}

/**
 * Loading posters to show after `itemCount` real ones: the rest of the last
 * row plus one full row, so the grid never ends on a ragged edge.
 */
export function loadingTileCount(itemCount: number, columns: number): number {
	if (columns <= 0) return 0;
	const gap = (columns - (itemCount % columns)) % columns;
	return gap + columns;
}
