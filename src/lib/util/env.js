export const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || '';
export const ORS_API_KEY = import.meta.env.VITE_ORS_API_KEY || '';

export const hasMapbox = () => Boolean(MAPBOX_TOKEN);
export const hasORS = () => Boolean(ORS_API_KEY);
