/**
 * Every route in one place.
 *
 * The site is two products behind one origin: a public site anyone can read,
 * and the application, which lives under /app and needs a session. Writing
 * the prefix by hand in thirty components is how the two drift apart, so the
 * prefix exists exactly once — here.
 */
export const APP = '/app'

export const paths = {
  // public
  landing: '/',
  login: '/login',
  register: '/register',

  // the application
  app: APP,
  workflows: `${APP}/workflows`,
  newWorkflow: `${APP}/workflows/new`,
  workflow: (id) => `${APP}/workflows/${id}`,
  services: `${APP}/services`,
  runs: `${APP}/runs`,
  runsFor: (id) => `${APP}/runs?workflow=${id}`,
  settings: `${APP}/settings`,
}

/**
 * The sections of the public page, as anchors.
 *
 * The nav scrolls to these, so an id that does not exist is a dead link. They
 * are listed here so the nav and the sections cannot disagree.
 */
export const SECTIONS = {
  product: 'product',
  features: 'features',
  how: 'how-it-works',
  integrations: 'integrations',
  start: 'get-started',
}
