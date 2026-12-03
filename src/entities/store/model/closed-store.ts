// A store closed in 1C has its name starting with «ЯЯЯ»: it is not offered anywhere on the site — not in the choice of
// the store, not in the pickers of the admin, not in the equipment (RMS leaves it out of the plans of sales too).
export const isClosedStore = (name: string) => /^\s*ЯЯЯ/i.test(name);
export const openStores = <T extends { name: string }>(stores: T[]) => stores.filter(s => !isClosedStore(s.name));
