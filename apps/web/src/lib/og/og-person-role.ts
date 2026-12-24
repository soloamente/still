/** TMDb `known_for_department` → the role a reader expects on a share card. */
const DEPARTMENT_ROLE: Record<string, string> = {
	Acting: "Actor",
	Directing: "Director",
	Writing: "Writer",
	Production: "Producer",
	Sound: "Composer",
	Camera: "Cinematographer",
	Editing: "Editor",
	Art: "Production designer",
	"Costume & Make-Up": "Costume designer",
	"Visual Effects": "Visual effects",
	Crew: "Crew",
};

export function personRole(
	department: string | null | undefined,
): string | null {
	if (!department) return null;
	return DEPARTMENT_ROLE[department] ?? department;
}
