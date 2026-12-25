/**
 * Chat models for trip planning.
 * gpt-4 and gpt-3.5-turbo are retired and return 404 from the API.
 * Full plans use gpt-4o. Calls that used to be gpt-3.5-turbo use gpt-4o-mini.
 * The suggestions planner picks routes with Terra, then fills card details with Luna.
 */
export const OPENAI_MODEL = 'gpt-4o';
export const OPENAI_MODEL_MINI = 'gpt-4o-mini';
export const OPENAI_PLANNER_MODEL = 'gpt-6.1-terra';
export const OPENAI_PLANNER_DETAILS_MODEL = 'gpt-6-luna';
/** Low beat none on the Indonesia and Italy route tests. */
export const OPENAI_PLANNER_REASONING: 'none' | 'low' = 'low';
