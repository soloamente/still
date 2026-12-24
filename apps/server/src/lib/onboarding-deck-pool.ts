/**
 * Titles onboarding offers to rate: widely seen, across genres and years, so
 * most people know a good share of them. Order matters: the first ones are the
 * most widely seen, and the client only reorders by taste after a few scores.
 */

/** TMDb film ids. */
export const ONBOARDING_DECK_MOVIE_IDS = [
	27205, 155, 157336, 496243, 680, 603, 129, 550, 278, 13, 238, 438631, 872585,
	120, 245891, 76341, 346698, 313369, 98, 105, 244786, 419430, 354912, 335984,
	120467, 274, 424, 372058, 106646, 37165, 807, 11, 769, 194, 862, 475557, 1422,
	493922, 16869, 24, 152601, 4935, 77, 569094, 263115, 14160, 1124, 49026, 12,
	299536, 508442, 10681, 530385,
] as const;

/** TMDb series ids. */
export const ONBOARDING_DECK_TV_IDS = [
	1396, 1399, 66732, 1668, 2316, 87108, 95396, 94605, 93405, 246, 100088, 76331,
	42009, 60059, 136315, 1429, 70523, 1398, 19885, 60574, 60625, 67070, 13916,
	97546, 46648, 94997, 1438, 85937, 71912, 62560, 31911, 105248, 1104, 60622,
	37854, 30984,
] as const;

/** IGDB game ids. */
export const ONBOARDING_DECK_GAME_IDS = [
	135400, 1020, 1942, 119133, 7346, 25076, 1009, 472, 17000, 72, 113112, 1877,
	19560, 26758, 14593, 119171, 109462, 1905, 11198, 135243, 233, 538, 7334,
	75235, 26226, 125174, 12517, 2155, 114283, 26472, 74, 11737, 76882, 132181,
] as const;
