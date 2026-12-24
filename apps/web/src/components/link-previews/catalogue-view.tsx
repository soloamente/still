"use client";

import { type FormEvent, useEffect, useState } from "react";

import { EditableLabel } from "@/components/link-previews/editable-label";
import { ScaledFrame } from "@/components/link-previews/scaled-frame";
import { Segmented } from "@/components/link-previews/segmented";
import {
	cardFromGame,
	cardFromMovie,
	cardFromPerson,
	cardFromTv,
	catalogueColors,
	catalogueLabel,
	OG_CATALOGUE_KINDS,
	OG_CATALOGUE_LABEL_MAX,
	type OgCardData,
	type OgCatalogueConfig,
	type OgCatalogueKind,
	type OgCatalogueTheme,
} from "@/lib/og/og-catalogue-card";
import {
	ogPersonPath,
	ogTitleGamePath,
	ogTitleMoviePath,
	ogTitleTvPath,
} from "@/lib/og/og-image-metadata";
import { OgPlateCard } from "@/lib/og/og-plate-card";

/**
 * Generated share cards (films, series, games, people) are drawn on request by the
 * `/og/*` routes from `og-catalogue.json`. This view edits those settings live: click a
 * label to rename the category, switch theme and detail, then Save.
 */

interface KindInfo {
	name: string;
	sampleId: string;
	api: (id: string) => string;
	map: (raw: unknown) => OgCardData | null;
	imagePath: (id: string) => string;
	pagePath: (id: string) => string;
}

const KIND_INFO: Record<OgCatalogueKind, KindInfo> = {
	movie: {
		name: "Film",
		sampleId: "27205",
		api: (id) => `/api/movies/${id}`,
		map: cardFromMovie,
		imagePath: ogTitleMoviePath,
		pagePath: (id) => `/movies/${id}`,
	},
	tv: {
		name: "Series",
		sampleId: "1399",
		api: (id) => `/api/tv/${id}`,
		map: cardFromTv,
		imagePath: ogTitleTvPath,
		pagePath: (id) => `/tv/${id}`,
	},
	game: {
		name: "Game",
		sampleId: "1025",
		api: (id) => `/api/games/${id}`,
		map: cardFromGame,
		imagePath: ogTitleGamePath,
		pagePath: (id) => `/games/${id}`,
	},
	person: {
		name: "Person",
		sampleId: "525",
		api: (id) => `/api/people/${id}`,
		map: cardFromPerson,
		imagePath: ogPersonPath,
		pagePath: (id) => `/people/${id}`,
	},
};

const NUMERIC_ID = /^\d{1,12}$/;

type CardState =
	| { status: "loading" }
	| { status: "missing" }
	| { status: "ready"; card: OgCardData };

function useCardData(kind: OgCatalogueKind, id: string): CardState {
	const [state, setState] = useState<CardState>({ status: "loading" });
	useEffect(() => {
		const controller = new AbortController();
		const info = KIND_INFO[kind];
		setState({ status: "loading" });
		fetch(info.api(id), { signal: controller.signal })
			.then((res) => (res.ok ? res.json() : null))
			.then((raw: unknown) => {
				const card = raw ? info.map(raw) : null;
				setState(card ? { status: "ready", card } : { status: "missing" });
			})
			.catch((error: unknown) => {
				if (error instanceof DOMException && error.name === "AbortError")
					return;
				setState({ status: "missing" });
			});
		return () => controller.abort();
	}, [kind, id]);
	return state;
}

type CatalogueCardProps = {
	kind: OgCatalogueKind;
	config: OgCatalogueConfig;
	pngVersion: number;
	onLabel: (label: string) => void;
};

function CatalogueCard({
	kind,
	config,
	pngVersion,
	onLabel,
}: CatalogueCardProps) {
	const info = KIND_INFO[kind];
	const [id, setId] = useState(info.sampleId);
	const [draft, setDraft] = useState(info.sampleId);
	const state = useCardData(kind, id);

	const commit = (event?: FormEvent) => {
		event?.preventDefault();
		const next = draft.trim();
		if (NUMERIC_ID.test(next)) setId(next);
		else setDraft(id);
	};

	return (
		<figure className="lp-card">
			<ScaledFrame>
				{state.status === "ready" ? (
					<OgPlateCard
						label={catalogueLabel(state.card, config)}
						title={state.card.title}
						imageUrl={state.card.imageUrl}
						colors={catalogueColors(config.theme)}
						renderLabel={(_label, style) => (
							<div style={{ ...style, display: "flex" }}>
								<EditableLabel
									value={config.labels[kind]}
									style={{ ...style, display: "block" }}
									ariaLabel={`${info.name} label`}
									maxLength={OG_CATALOGUE_LABEL_MAX}
									onChange={(next) => {
										if (next) onLabel(next);
									}}
								/>
								{config.showDetail && state.card.detail ? (
									<span style={{ whiteSpace: "pre" }}>
										{`  ·  ${state.card.detail}`}
									</span>
								) : null}
							</div>
						)}
					/>
				) : (
					<div className="lp-catalogue-placeholder">
						{state.status === "loading"
							? "Loading…"
							: `No ${info.name.toLowerCase()} with id ${id}.`}
					</div>
				)}
			</ScaledFrame>
			<figcaption className="lp-card-caption lp-catalogue-caption">
				<span className="lp-catalogue-kind">{info.name}</span>
				<form className="lp-catalogue-form" onSubmit={commit}>
					<label className="lp-sr" htmlFor={`lp-catalogue-${kind}`}>
						{info.name} id
					</label>
					<input
						id={`lp-catalogue-${kind}`}
						className="lp-catalogue-input"
						type="text"
						inputMode="numeric"
						value={draft}
						onChange={(event) => setDraft(event.target.value)}
						onBlur={() => commit()}
					/>
				</form>
				<a
					className="lp-catalogue-link"
					href={`${info.imagePath(id)}?v=${pngVersion}`}
					target="_blank"
					rel="noopener noreferrer"
				>
					PNG
				</a>
				<a
					className="lp-catalogue-link"
					href={info.pagePath(id)}
					target="_blank"
					rel="noopener noreferrer"
				>
					Page
				</a>
			</figcaption>
		</figure>
	);
}

type SaveResult =
	| { ok: true; config: OgCatalogueConfig }
	| { ok: false; error: string };

const SAVE_FAILED = "The card settings could not be saved.";

async function saveCatalogue(config: OgCatalogueConfig): Promise<SaveResult> {
	try {
		const res = await fetch("/link-previews/catalogue", {
			method: "POST",
			cache: "no-store",
			headers: { "Content-Type": "application/json", "x-link-previews": "1" },
			body: JSON.stringify(config),
		});
		const body = (await res.json().catch(() => ({}))) as {
			config?: OgCatalogueConfig;
			error?: string;
		};
		if (!res.ok || !body.config) {
			return { ok: false, error: body.error ?? SAVE_FAILED };
		}
		return { ok: true, config: body.config };
	} catch {
		return { ok: false, error: SAVE_FAILED };
	}
}

type CatalogueViewProps = {
	initialConfig: OgCatalogueConfig;
};

export function CatalogueView({ initialConfig }: CatalogueViewProps) {
	const [config, setConfig] = useState(initialConfig);
	const [saved, setSaved] = useState(initialConfig);
	const [isSaving, setIsSaving] = useState(false);
	const [note, setNote] = useState<string | null>(null);
	const [pngVersion, setPngVersion] = useState(0);
	const isDirty = JSON.stringify(config) !== JSON.stringify(saved);

	const save = async () => {
		setIsSaving(true);
		const result = await saveCatalogue(config);
		setIsSaving(false);
		if (!result.ok) {
			setNote(result.error);
			return;
		}
		setSaved(result.config);
		setConfig(result.config);
		setNote("Saved. Shared links pick up the new cards as they refresh.");
		setPngVersion((n) => n + 1);
	};

	return (
		<div className="lp-catalogue">
			<div className="lp-catalogue-intro">
				<p>
					Generated on request for every film, series, game and person. Click a
					label to rename it, set the theme and detail, then save. Type an id to
					preview any title or person. Layout lives in{" "}
					<code>apps/web/src/lib/og/og-plate-card.tsx</code>.
				</p>
			</div>
			<div className="lp-controls">
				<Segmented<OgCatalogueTheme>
					label="Theme"
					value={config.theme}
					options={[
						{ value: "dark", label: "Dark" },
						{ value: "light", label: "Light" },
					]}
					onChange={(theme) => setConfig((c) => ({ ...c, theme }))}
				/>
				<Segmented<"label" | "detail">
					label="Label detail"
					value={config.showDetail ? "detail" : "label"}
					options={[
						{ value: "label", label: "Label only" },
						{ value: "detail", label: "Label · year or role" },
					]}
					onChange={(value) =>
						setConfig((c) => ({ ...c, showDetail: value === "detail" }))
					}
				/>
				{isDirty ? (
					<button
						type="button"
						className="lp-primary"
						disabled={isSaving}
						onClick={() => void save()}
					>
						{isSaving ? "Saving…" : "Save"}
					</button>
				) : null}
				{note ? (
					<span className="lp-note" role="status">
						{note}
					</span>
				) : null}
			</div>
			<div className="lp-grid">
				{OG_CATALOGUE_KINDS.map((kind) => (
					<CatalogueCard
						key={kind}
						kind={kind}
						config={config}
						pngVersion={pngVersion}
						onLabel={(label) =>
							setConfig((c) => ({
								...c,
								labels: { ...c.labels, [kind]: label },
							}))
						}
					/>
				))}
			</div>
		</div>
	);
}
