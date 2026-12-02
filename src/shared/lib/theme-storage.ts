// The one theme of the whole site is kept in localStorage under this key ("dark" or "light").
export const THEME_STORAGE_KEY = "ecom-orders-theme";

// Applies the stored theme before the first paint (the root layout puts it into <head>), so a dark page does not
// flash light while loading.
export const THEME_BOOT_SCRIPT = `try{document.documentElement.dataset.theme=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})==="dark"?"dark":"light"}catch(e){}`;
