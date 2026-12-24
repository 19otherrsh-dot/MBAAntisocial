/** The invented college that `seed:volume` makes and `load-test` signs in to. */
export const LOAD_CAMPUS = 'Load Test College';
export const LOAD_DOMAIN = 'load.example';
/** Set LOAD_PASSWORD, the same for both scripts, when the database is not on this machine. */
export const LOAD_PASSWORD = process.env.LOAD_PASSWORD || 'load-test-only-123';
/** What the office’s authenticator app would hold. */
export const LOAD_AUTHENTICATOR = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
