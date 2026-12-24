"use client";

import type { PlanFeatureKey, PlanTierId } from "@still/plans";
import {
	hasPatronFeatureForTier,
	parsePlanFeatureKeys,
	parsePlanTierId,
} from "@still/plans";
import { useRouter } from "next/navigation";
import {
	createContext,
	type FormEvent,
	type ReactNode,
	type RefObject,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";

import { useRegisterMeAccountBarActions } from "@/components/profile/me-account-bar-actions-context";
import {
	clearStoredSettingsDraft,
	readStoredSettingsDraft,
	useMeAccountSession,
	writeStoredSettingsDraft,
} from "@/components/profile/me-account-session-context";
import {
	changedSettingsText,
	readSettingsTextDraft,
	type SettingsTextDraft,
	type SettingsTextField,
	settingsFormIsDirty,
} from "@/components/profile/settings-form-dirty";
import { useSettingsValues } from "@/components/profile/use-settings-values";
import type { ContentVisibility } from "@/components/review/visibility-select";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { errorCopy } from "@/lib/error-copy";
import type { SettingsValueKey, SettingsValues } from "@/lib/settings-values";
import { toast } from "@/lib/toast";
import { uploadProfileMeAsset } from "@/lib/upload-profile-me-asset";

export type SettingsProfile = {
	handle: string;
	displayName: string;
	bio: string | null;
	pronouns: string | null;
	location: string | null;
	website: string | null;
	birthDate?: string | null;
	bannerUrl?: string | null;
	hasAvatar?: boolean;
	isPrivate: boolean;
	isPro?: boolean;
	effectiveTier?: PlanTierId;
	featureGrants?: readonly PlanFeatureKey[];
	subscriptionTier?: PlanTierId;
	planOverride?: PlanTierId | null;
	subscriptionInterval?: "month" | "year" | null;
	subscriptionStatus?: "active" | "past_due" | "canceled" | null;
	polarSubscriptionId?: string | null;
	accentColor?: string | null;
	preferences?: Record<string, unknown> | null;
	defaultVisibility?: ContentVisibility | null;
};

/** Saves the moment it changes. Failures revert and offer Retry. */
export type SetSettingsValue = <Key extends SettingsValueKey>(
	key: Key,
	value: SettingsValues[Key],
	options?: { settleMs?: number },
) => void;

type SettingsFormContextValue = {
	profile: SettingsProfile;
	isPro: boolean;
	effectiveTier: PlanTierId;
	hasFeature: (featureKey: PlanFeatureKey) => boolean;
	/** Settings that save as they change. */
	values: SettingsValues;
	setValue: SetSettingsValue;
	setValues: (changes: Partial<SettingsValues>) => void;
	/** Typed profile text, waiting for Save. */
	draft: SettingsTextDraft;
	setDraftField: (field: SettingsTextField, value: string) => void;
	/** The Profile text form, while that section is open. */
	formRef: RefObject<HTMLFormElement | null>;
	saving: boolean;
	onSubmit: (event: FormEvent) => void;
};

const SettingsFormContext = createContext<SettingsFormContextValue | null>(
	null,
);

const DRAFT_WRITE_DELAY_MS = 280;

export function SettingsFormProvider({
	profile,
	children,
}: {
	profile: SettingsProfile;
	children: ReactNode;
}) {
	const router = useRouter();
	const isPro = Boolean(profile.isPro);
	const effectiveTier = parsePlanTierId(profile.effectiveTier ?? "still");
	const hasFeature = useCallback(
		(featureKey: PlanFeatureKey) =>
			hasPatronFeatureForTier({
				effectiveTier,
				grants: parsePlanFeatureKeys(profile.featureGrants ?? []),
				featureKey,
			}),
		[effectiveTier, profile.featureGrants],
	);
	const { values, setValue, setValues } = useSettingsValues(profile, isPro);

	const {
		syncSettingsDirty,
		syncCustomizationDirty,
		pendingBanner,
		pendingAvatar,
		setPendingBanner,
		setPendingAvatar,
		revokeAllCustomizationPending,
	} = useMeAccountSession();
	const formRef = useRef<HTMLFormElement>(null);
	const [saving, setSaving] = useState(false);
	const fromProfile = useMemo(() => readSettingsTextDraft(profile), [profile]);
	// Text saved in this visit. `profile` stays stale until `router.refresh()` lands.
	const [savedText, setSavedText] = useState<Partial<SettingsTextDraft>>({});
	const baseline = useMemo(
		() => ({ ...fromProfile, ...savedText }),
		[fromProfile, savedText],
	);
	const [draft, setDraft] = useState(fromProfile);
	const setDraftField = useCallback(
		(field: SettingsTextField, value: string) =>
			setDraft((prev) => ({ ...prev, [field]: value })),
		[],
	);

	const didHydrateDraftRef = useRef(false);
	useLayoutEffect(() => {
		if (didHydrateDraftRef.current) return;
		didHydrateDraftRef.current = true;
		const stored = readStoredSettingsDraft();
		if (stored) {
			setDraft((prev) => ({
				displayName: stored.displayName ?? prev.displayName,
				bio: stored.bio ?? prev.bio,
				pronouns: stored.pronouns ?? prev.pronouns,
				location: stored.location ?? prev.location,
				website: stored.website ?? prev.website,
			}));
		}
	}, []);

	const dirty = settingsFormIsDirty(
		draft,
		baseline,
		Boolean(pendingBanner || pendingAvatar),
	);

	useEffect(() => {
		syncSettingsDirty(dirty);
	}, [dirty, syncSettingsDirty]);

	useEffect(() => {
		if (!dirty) {
			clearStoredSettingsDraft();
			return;
		}
		const timeoutId = window.setTimeout(
			() => writeStoredSettingsDraft(draft),
			DRAFT_WRITE_DELAY_MS,
		);
		return () => window.clearTimeout(timeoutId);
	}, [dirty, draft]);

	const discardDraft = useCallback(() => {
		clearStoredSettingsDraft();
		revokeAllCustomizationPending();
		syncCustomizationDirty(false);
		syncSettingsDirty(false);
		setDraft(baseline);
	}, [
		baseline,
		revokeAllCustomizationPending,
		syncCustomizationDirty,
		syncSettingsDirty,
	]);

	const saveDraft = useCallback(async () => {
		if (saving || !dirty) return;
		if (!draft.displayName.trim()) {
			toast.error("Add a name before saving.");
			return;
		}
		setSaving(true);
		try {
			const changes = changedSettingsText(draft, baseline);
			if (Object.keys(changes).length > 0) {
				const res = await api.api.profiles.me.patch(changes);
				if (res.error)
					throw new Error("Couldn't save your profile. Try again.");
				setSavedText((prev) => ({ ...prev, ...changes }));
			}
			if (pendingBanner) {
				await uploadProfileMeAsset(
					"/api/profiles/me/banner",
					pendingBanner.file,
				);
				setPendingBanner(null);
			}
			if (pendingAvatar) {
				await uploadProfileMeAsset(
					"/api/profiles/me/avatar",
					pendingAvatar.file,
				);
				setPendingAvatar(null);
				void authClient.getSession();
			}
			toast.success("Profile saved");
		} catch (error) {
			console.error("[settings] profile save failed", error);
			toast.failed(
				errorCopy(error, "Couldn't save your profile. Try again."),
				() => saveDraftRef.current(),
			);
		} finally {
			setSaving(false);
			router.refresh();
		}
	}, [
		baseline,
		dirty,
		draft,
		pendingAvatar,
		pendingBanner,
		router,
		saving,
		setPendingAvatar,
		setPendingBanner,
	]);
	// Retry saves what is in the form when it is pressed, not when it failed.
	const saveDraftRef = useRef(saveDraft);
	useEffect(() => {
		saveDraftRef.current = saveDraft;
	}, [saveDraft]);

	const onSubmit = useCallback(
		(event: FormEvent) => {
			event.preventDefault();
			void saveDraft();
		},
		[saveDraft],
	);

	useRegisterMeAccountBarActions(
		useMemo(
			() => ({
				// The open form checks its own fields first; elsewhere there is no form.
				onSave: () => {
					if (formRef.current?.offsetParent) formRef.current.requestSubmit();
					else void saveDraft();
				},
				onCancel: discardDraft,
				canSave: dirty,
				saving,
			}),
			[dirty, discardDraft, saveDraft, saving],
		),
	);

	const value = useMemo(
		(): SettingsFormContextValue => ({
			profile,
			isPro,
			effectiveTier,
			hasFeature,
			values,
			setValue,
			setValues,
			draft,
			setDraftField,
			formRef,
			saving,
			onSubmit,
		}),
		[
			profile,
			isPro,
			effectiveTier,
			hasFeature,
			values,
			setValue,
			setValues,
			draft,
			setDraftField,
			saving,
			onSubmit,
		],
	);

	return (
		<SettingsFormContext.Provider value={value}>
			{children}
		</SettingsFormContext.Provider>
	);
}

export function useSettingsForm(): SettingsFormContextValue {
	const ctx = useContext(SettingsFormContext);
	if (!ctx) {
		throw new Error("useSettingsForm must be used under SettingsFormProvider");
	}
	return ctx;
}
