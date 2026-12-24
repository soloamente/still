/**
 * Hero intro — plays once per tab session (emil-marketing-pages: no repeat
 * entrance theatre on every visit). Plain module so server components can use
 * the class strings (a `"use client"` export would arrive as a reference).
 */

/** Session flag set by `LandingIntroGate`. */
export const LANDING_INTRO_SEEN_KEY = "still:landing-intro:v2";

/**
 * `data-landing-intro="seen"` on `<html>` switches every intro animation off.
 * An attribute, not a class: the root layout re-syncs `<html>` classes after
 * hydration, which would wipe a class added by the gate script.
 */
export const LANDING_INTRO_SEEN_ATTRIBUTE = "data-landing-intro";

/** Repeat visits render the final state with no animation. */
const SEEN_OFF = "[[data-landing-intro=seen]_&]:animate-none";

/** Text blocks rise + fade in; `fill-mode-both` holds the start frame through the delay. */
export const LANDING_INTRO_RISE_CLASS = `motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-3 motion-safe:duration-700 motion-safe:ease-out motion-safe:fill-mode-both ${SEEN_OFF}`;

/** Inline `animationDelay` for the nth staggered element. */
export function landingIntroDelay(index: number, stepMs = 70, baseMs = 0) {
	return { animationDelay: `${baseMs + index * stepMs}ms` };
}

export function buildLandingIntroGateScript(): string {
	return `try{var k=${JSON.stringify(LANDING_INTRO_SEEN_KEY)};if(sessionStorage.getItem(k)){document.documentElement.setAttribute(${JSON.stringify(LANDING_INTRO_SEEN_ATTRIBUTE)},"seen")}else{sessionStorage.setItem(k,"1")}}catch(e){}`;
}
