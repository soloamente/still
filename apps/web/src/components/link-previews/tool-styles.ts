/**
 * The Link Previews tool's own stylesheet, scoped under `.lp-root`. It takes only the
 * host's interface font (Allo via next/font/local); site element rules are neutralized.
 */

export const LINK_PREVIEWS_TOOL_CSS = `
.lp-root {
	--lp-font: var(--font-allo), system-ui, sans-serif;
	--lp-font-weight: 400;
	--lp-surface: #ffffff;
	--lp-canvas: #f5f5f5;
	--lp-fill: #e8e8e8;
	--lp-selected: #f0f0f0;
	--lp-text: #171717;
	--lp-muted: #737373;
	--lp-hairline: rgba(0, 0, 0, 0.08);
	--lp-thumb: #ffffff;
	--lp-soft-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
	--lp-shadow: 0 8px 28px rgba(0, 0, 0, 0.12);
	--lp-draft: #d9a54a;
	--lp-stale: #d4805f;
	--lp-radius-row: 8px;
	--lp-radius-pill: 999px;
	--lp-radius-canvas: 16px;
	--lp-radius-popover: 20px;
	--lp-sidebar: 240px;
	--lp-inset: 8px;
	--lp-spring: linear(0, 0.0534, 0.1757, 0.3247, 0.4743, 0.6097, 0.7238, 0.8149, 0.8841, 0.9343, 0.9689, 0.9914, 1.0049, 1.012, 1.0148, 1.015, 1.0136, 1.0115, 1.0092, 1.007, 1.0051, 1.0035, 1.0023, 1.0014, 1);
	--lp-spring-duration: 330ms;
	color-scheme: light;

	position: fixed;
	inset: 0;
	z-index: 0;
	display: grid;
	grid-template-columns: var(--lp-sidebar) minmax(0, 1fr);
	height: 100dvh;
	overflow: hidden;
	background: var(--lp-surface);
	color: var(--lp-text);
	font-family: var(--lp-font);
	font-weight: var(--lp-font-weight);
	font-optical-sizing: auto;
	font-size: 14px;
	line-height: 20px;
	letter-spacing: normal;
	text-align: left;
	-webkit-font-smoothing: antialiased;
}
@media (prefers-color-scheme: dark) {
	.lp-root {
		--lp-surface: #171717;
		--lp-canvas: #0f0f0f;
		--lp-fill: #262626;
		--lp-selected: #262626;
		--lp-text: #f5f5f5;
		--lp-muted: #a3a3a3;
		--lp-hairline: rgba(255, 255, 255, 0.1);
		--lp-thumb: #3a3a3a;
		--lp-soft-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
		--lp-shadow: 0 8px 28px rgba(0, 0, 0, 0.6);
		--lp-draft: #c3913a;
		--lp-stale: #c0704f;
		color-scheme: dark;
	}
}
.lp-root *, .lp-root *::before, .lp-root *::after { box-sizing: border-box; }
:where(.lp-root) :where(button, input, select) { margin: 0; font: inherit; color: inherit; letter-spacing: inherit; }
:where(.lp-root) :where(h1, h2, h3, p, ul, ol, li, figure, figcaption, nav, header, main, aside, section, label) {
	margin: 0; padding: 0; border: 0; font: inherit; color: inherit; letter-spacing: inherit;
	text-transform: none; background: none; box-shadow: none;
}
.lp-root :focus-visible { outline: 2px solid var(--lp-text); outline-offset: 2px; }
.lp-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/* sidebar */
.lp-sidebar { min-height: 0; overflow-y: auto; padding: 12px; }
.lp-nav { display: flex; flex-direction: column; }
.lp-row {
	display: flex; width: 100%; height: 32px; align-items: center; gap: 8px; padding: 0 8px;
	border: 0; border-radius: var(--lp-radius-row); background: transparent; color: var(--lp-text);
	font-size: 14px; line-height: 20px; font-weight: var(--lp-font-weight); text-align: left;
	cursor: pointer; transition: font-weight 160ms ease;
}
.lp-row[aria-current="page"] { font-weight: 600; }
.lp-row-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lp-group-label { margin: 24px 0 4px; padding: 0 8px; color: var(--lp-muted); font-size: 12px; line-height: 16px; font-weight: var(--lp-font-weight); }
.lp-dot { flex: none; width: 6px; height: 6px; border-radius: 999px; }
.lp-dot[data-status="draft"] { background: var(--lp-draft); }
.lp-dot[data-status="stale"] { background: var(--lp-stale); }
.lp-dot[data-status="missing"] { background: transparent; box-shadow: inset 0 0 0 1px var(--lp-muted); }

/* canvas */
.lp-canvas {
	position: relative; min-width: 0; min-height: 0; margin: 8px 8px 8px 0; overflow-y: auto;
	border-radius: var(--lp-radius-canvas); background: var(--lp-canvas);
}
.lp-header {
	position: sticky; top: 0; z-index: 2; display: flex; min-height: 52px; align-items: center;
	justify-content: space-between; gap: 16px; padding: 10px 24px; background: var(--lp-canvas);
}
.lp-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; line-height: 20px; font-weight: 600; }
.lp-header-actions { display: flex; min-width: 0; align-items: center; gap: 12px; }
.lp-note { min-width: 0; color: var(--lp-muted); font-size: 13px; line-height: 20px; text-align: right; }
.lp-content { padding: 8px 24px 32px; }

/* controls */
.lp-primary, .lp-quiet {
	display: inline-flex; flex: none; align-items: center; justify-content: center; white-space: nowrap;
	border: 0; cursor: pointer; border-radius: 999px; box-shadow: var(--lp-soft-shadow);
	font-size: 13px; line-height: 20px; font-weight: 500;
}
.lp-primary { height: 32px; padding: 0 14px; gap: 6px; background: var(--lp-text); color: var(--lp-surface); }
.lp-primary:hover { opacity: 0.85; }
.lp-primary:disabled { opacity: 0.6; cursor: default; }
.lp-quiet { height: 36px; padding: 0 16px; gap: 6px; background: var(--lp-thumb); color: var(--lp-text); }
.lp-quiet:hover { background: color-mix(in srgb, var(--lp-thumb), var(--lp-text) 4%); }
.lp-quiet:disabled { opacity: 0.6; cursor: default; }
.lp-segmented {
	position: relative; isolation: isolate; display: inline-flex; align-items: stretch; height: 36px;
	padding: 3px; border-radius: 999px; background: var(--lp-fill);
}
.lp-segmented-thumb {
	position: absolute; top: 3px; bottom: 3px; left: 0; z-index: -1; width: 0; border-radius: 999px;
	background: var(--lp-thumb); box-shadow: var(--lp-soft-shadow); pointer-events: none;
}
.lp-segmented-thumb[data-placed="true"] { transition: transform var(--lp-spring-duration) var(--lp-spring), width var(--lp-spring-duration) var(--lp-spring); }
.lp-segment {
	display: inline-flex; align-items: center; justify-content: center; padding: 0 16px; border: 0;
	border-radius: 999px; background: transparent; color: var(--lp-muted); white-space: nowrap;
	cursor: pointer; transition: color 150ms ease; font-size: 13px; line-height: 20px; font-weight: 500;
}
.lp-segment:hover, .lp-segment[aria-checked="true"] { color: var(--lp-text); }
.lp-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.lp-chevron { flex: none; color: var(--lp-muted); }

/* frames */
.lp-frame { position: relative; width: 100%; aspect-ratio: 1200 / 630; overflow: hidden; outline: 1px solid var(--lp-hairline); }
.lp-frame[data-dropping="true"] { outline: 2px solid var(--lp-text); }
.lp-frame-layer { position: absolute; top: 0; left: 0; width: 1200px; height: 630px; transform-origin: top left; }
.lp-crop { position: absolute; cursor: grab; touch-action: none; }
.lp-crop[data-dragging="true"] { cursor: grabbing; }
.lp-crop:focus-visible { outline: calc(3px / var(--frame-scale)) solid var(--lp-text); outline-offset: calc(-3px / var(--frame-scale)); }
.lp-editable-title { position: relative; z-index: 2; cursor: text; }
.lp-editable-title:focus-visible, .lp-editable-title:focus {
	outline: calc(2px / var(--frame-scale)) solid color-mix(in srgb, var(--lp-text), transparent 60%);
	outline-offset: calc(8px / var(--frame-scale));
}

/* all view */
.lp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 28px 20px; }
.lp-card { position: relative; display: flex; min-width: 0; flex-direction: column; gap: 8px; margin: 0; }
.lp-card-caption { display: flex; align-items: center; gap: 8px; color: var(--lp-muted); font-size: 13px; line-height: 20px; }
.lp-card-path { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lp-card-button { position: absolute; inset: 0; z-index: 1; padding: 0; border: 0; background: transparent; cursor: pointer; }
.lp-card-button:focus-visible { outline: none; }
.lp-card:has(.lp-card-button:focus-visible) { outline: 2px solid var(--lp-text); outline-offset: 4px; }

/* page view */
.lp-workspace { display: flex; flex-direction: column; gap: 16px; width: min(100%, 900px); margin-inline: auto; padding-top: 40px; }
.lp-status { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; min-height: 20px; color: var(--lp-muted); font-size: 13px; line-height: 20px; }
.lp-alert { display: inline-flex; align-items: center; gap: 8px; color: var(--lp-text); }
.lp-alert .lp-dot { background: var(--lp-stale); }
.lp-video { display: flex; align-items: center; gap: 16px; }
.lp-video video { display: block; flex: none; width: auto; max-width: 160px; height: 90px; border-radius: var(--lp-radius-row); background: var(--lp-fill); object-fit: contain; }
.lp-video-meta { display: flex; min-width: 0; flex-direction: column; gap: 2px; color: var(--lp-muted); font-size: 13px; line-height: 20px; }
.lp-video-size { color: var(--lp-text); font-variant-numeric: tabular-nums; }

/* picker */
.lp-picker { position: relative; }
.lp-picker-button {
	display: inline-flex; max-width: 260px; height: 36px; align-items: center; gap: 8px; padding: 0 14px 0 6px;
	border: 0; border-radius: 999px; background: var(--lp-thumb); box-shadow: var(--lp-soft-shadow);
	color: var(--lp-text); cursor: pointer; font-size: 13px; line-height: 20px; font-weight: 500;
}
.lp-picker-thumb { display: block; flex: none; width: 24px; height: 24px; max-width: none; border-radius: 50%; object-fit: cover; background: var(--lp-surface); }
.lp-picker-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lp-popover {
	position: absolute; bottom: calc(100% + 8px); left: 0; z-index: 10; display: flex; flex-direction: column;
	width: min(360px, calc(100vw - 32px)); max-height: min(420px, 70dvh); border-radius: var(--lp-radius-popover);
	background: var(--lp-surface); box-shadow: var(--lp-shadow);
}
.lp-popover-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 12px; overflow-y: auto; }
.lp-option {
	display: flex; flex-direction: column; gap: 4px; padding: 4px; border: 0; border-radius: 12px;
	background: transparent; color: var(--lp-muted); font-size: 12px; line-height: 16px; cursor: pointer; text-align: left;
}
.lp-option:hover, .lp-option[aria-selected="true"] { background: var(--lp-selected); color: var(--lp-text); }
.lp-option img {
	display: block; width: 100%; max-width: none; aspect-ratio: 4 / 3; border-radius: 8px; object-fit: cover;
	background: var(--lp-canvas); outline: 1px solid var(--lp-hairline); outline-offset: -1px;
}
.lp-option-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lp-popover-footer { display: flex; align-items: center; gap: 12px; padding: 4px 12px 12px; color: var(--lp-muted); font-size: 13px; }

/* template view */
.lp-gallery { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 40px 32px; max-width: 1280px; }
@media (max-width: 1180px) { .lp-gallery { grid-template-columns: minmax(0, 1fr); } }
.lp-gallery .lp-card-caption { min-height: 36px; }
.lp-card[data-current="true"] .lp-frame { outline: 2px solid var(--lp-text); outline-offset: 4px; }
.lp-current { color: var(--lp-text); font-weight: 500; }
.lp-card-trailing { display: flex; align-items: center; gap: 10px; }
.lp-color-pill {
	position: relative; z-index: 2; display: inline-flex; height: 36px; align-items: center; gap: 8px;
	padding: 0 14px 0 6px; border-radius: 999px; background: var(--lp-thumb); box-shadow: var(--lp-soft-shadow);
	color: var(--lp-text); font-size: 13px; line-height: 20px; font-weight: 500; font-variant-numeric: tabular-nums; cursor: pointer;
}
.lp-color-pill:has(input:focus-visible) { outline: 2px solid var(--lp-text); outline-offset: 2px; }
.lp-color-dot { flex: none; width: 24px; height: 24px; border-radius: 999px; box-shadow: inset 0 0 0 1px var(--lp-hairline); }
.lp-color-pill input { position: absolute; inset: 0; width: 100%; height: 100%; padding: 0; border: 0; opacity: 0; cursor: pointer; }
.lp-color-pill input:focus-visible { outline: none; }
.lp-prompt-tile {
	position: relative; width: 100%; aspect-ratio: 1200 / 630; display: flex; flex-direction: column; gap: 8px;
	padding: 16px 20px; overflow: hidden; container-type: inline-size; background: var(--lp-surface);
	outline: 1px dashed color-mix(in srgb, var(--lp-text), transparent 75%); outline-offset: -1px;
}
.lp-prompt-text { flex: 1; min-height: 0; overflow-y: auto; white-space: pre-wrap; color: var(--lp-text); font-size: clamp(11px, 2.55cqw, 14px); line-height: 1.45; }
.lp-prompt-slot { background: color-mix(in srgb, var(--lp-draft), transparent 75%); border-radius: 4px; }
.lp-prompt-tile .lp-quiet { align-self: flex-start; }

/* catalogue view */
.lp-catalogue { display: flex; flex-direction: column; gap: 24px; }
.lp-catalogue-intro { display: flex; align-items: center; justify-content: space-between; gap: 16px; max-width: 900px; color: var(--lp-muted); font-size: 13px; line-height: 20px; }
.lp-catalogue-intro code { font-family: ui-monospace, monospace; font-size: 12px; color: var(--lp-text); }
.lp-catalogue-frame { background: var(--lp-fill); }
.lp-catalogue-frame img { display: block; width: 100%; height: 100%; max-width: none; object-fit: cover; }
.lp-catalogue-placeholder { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: var(--lp-fill); color: var(--lp-muted); font-size: 28px; }
.lp-catalogue-error { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--lp-muted); font-size: 13px; }
.lp-catalogue-caption { gap: 10px; }
.lp-catalogue-kind { flex: none; color: var(--lp-text); font-weight: 500; }
.lp-catalogue-form { flex: 1; min-width: 0; display: flex; }
.lp-catalogue-input {
	width: 100%; max-width: 140px; height: 28px; padding: 0 10px; border: 0; border-radius: 999px;
	background: var(--lp-thumb); box-shadow: var(--lp-soft-shadow); color: var(--lp-text);
	font-size: 13px; font-variant-numeric: tabular-nums;
}
.lp-catalogue-link { flex: none; color: var(--lp-muted); text-decoration: underline; text-underline-offset: 3px; }
.lp-catalogue-link:hover { color: var(--lp-text); }

@supports (corner-shape: squircle) {
	.lp-canvas, .lp-popover, .lp-option { corner-shape: squircle; }
}
@media (prefers-reduced-motion: reduce) {
	.lp-row, .lp-segmented-thumb[data-placed="true"] { transition: none; }
}
@media (max-width: 900px) {
	.lp-root { --lp-sidebar: 208px; }
	.lp-header, .lp-content { padding-inline: 16px; }
}
@media (max-width: 600px) {
	.lp-root { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
	.lp-sidebar { max-height: 36dvh; padding: 8px; }
	.lp-canvas { margin: 0 8px 8px; }
}
`;
