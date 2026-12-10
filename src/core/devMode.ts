/**
 * Developer tools (FPS panel, frame diagnostics) are hidden from normal players: they
 * exist only in dev builds or when the page is opened with `?dev` in the address.
 */
export const DEV_MODE: boolean = import.meta.env.DEV || /[?&]dev(=1|=true)?(&|$)/.test(location.search);
