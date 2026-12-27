/** Signal « les données ont changé » : les écrans qui lisent l'API se rechargent (fausse ou vraie). */
export const CHANGE_EVENT = 'em-db-changed';
export const emitChange = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT)); };
