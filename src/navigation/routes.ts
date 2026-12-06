import type { Href } from 'expo-router';

/** Explicit entry routes — avoid casting ambiguous group roots that collide with two indexes. */
export const OPERATIONAL_HOME_HREF = '/' as Href;
export const ELDERLY_HOME_HREF = '/(elderly)/medication' as Href;
export const SELECT_CIRCLE_HREF = '/select-circle' as Href;
