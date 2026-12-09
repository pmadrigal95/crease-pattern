/**
 * `fill()` for the site. It lives in worker/template.ts, since the deploy job bundles the Worker
 * from worker/ alone and the Worker's emails need it too.
 */
export { fill } from '../../worker/template';
