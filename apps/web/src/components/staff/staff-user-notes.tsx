"use client";

import { Button } from "@still/ui/components/button";
import { Textarea } from "@still/ui/components/textarea";
import { useState } from "react";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/staff-error-message";
import { roleLabel } from "@/lib/staff-role-labels";
import { toast } from "@/lib/toast";

export type StaffUserNote = {
	id: string;
	userId: string;
	authorId: string;
	body: string;
	createdAt: string | Date | null;
	authorDisplayName: string;
	authorRole: string;
};

function formatDate(value: string | Date | null): string {
	if (!value) return "";
	const d = value instanceof Date ? value : new Date(value);
	return Number.isNaN(d.getTime()) ? "" : d.toLocaleString();
}

/**
 * Internal staff notes for a single user: newest-first list plus a composer
 * for staff with `user:note`. Only rendered when the viewer holds `user:note`
 * (Owner + Admin per the access-control matrix).
 */
export function StaffUserNotes({
	userId,
	notes,
	canNote,
	onNoteAdded,
}: {
	userId: string;
	notes: StaffUserNote[];
	canNote: boolean;
	onNoteAdded: (note: StaffUserNote) => void;
}) {
	const [body, setBody] = useState("");
	const [submitting, setSubmitting] = useState(false);

	async function handleSubmit() {
		const trimmed = body.trim();
		if (!trimmed) return;
		setSubmitting(true);
		try {
			const res = await api.api.staff.users({ id: userId }).notes.post({
				body: trimmed,
			});
			if (res.error) {
				toast.error(errorMessage(res.error.value, "Couldn't add note"));
				return;
			}
			const data = res.data as { note: StaffUserNote } | null;
			if (data?.note) {
				onNoteAdded(data.note);
				setBody("");
				toast.success("Note added");
			}
		} catch (err) {
			toast.error(errorMessage(err, "Couldn't add note"));
		} finally {
			setSubmitting(false);
		}
	}

	if (!canNote) return null;

	return (
		<div className="space-y-3">
			<h4 className="font-medium text-sm">Staff notes</h4>
			{notes.length === 0 ? (
				<p className="text-muted-foreground text-xs">No notes yet.</p>
			) : (
				<ul className="space-y-2">
					{notes.map((note) => (
						<li
							key={note.id}
							className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm"
						>
							<p className="whitespace-pre-wrap">{note.body}</p>
							<p className="mt-1 text-muted-foreground text-xs">
								{note.authorDisplayName} · {roleLabel(note.authorRole)} ·{" "}
								{formatDate(note.createdAt)}
							</p>
						</li>
					))}
				</ul>
			)}
			<div className="space-y-2">
				<Textarea
					value={body}
					onChange={(e) => setBody(e.target.value)}
					placeholder="Add an internal note about this account…"
					rows={3}
					maxLength={2000}
				/>
				<Button
					type="button"
					size="sm"
					disabled={submitting || !body.trim()}
					onClick={handleSubmit}
				>
					{submitting ? "Adding…" : "Add note"}
				</Button>
			</div>
		</div>
	);
}
