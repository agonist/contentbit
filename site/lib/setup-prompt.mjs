// Plain JavaScript, so scripts/gen-llms.mjs can import it as well as the site.
export const SETUP_GUIDE_URL = 'https://contentbit.dev/setup.md'

// Shell commands wrap it in double quotes, so it holds no ", $, `, \ or !.
export const SETUP_PROMPT = `Set up contentbit in this project. Read ${SETUP_GUIDE_URL} and follow it step by step, then tell me what you changed and what contentbit check still reports.`
