import { execSync } from 'node:child_process';

/**
 * Reads the local Supabase URL and keys from `supabase status` and passes them to the tests, so no
 * `.env` file is needed. The secret key is the local stack's well-known development key, used only
 * to set up test data. Fails fast with a hint when local Supabase is not running.
 * @param {import('vitest/node').TestProject} project
 */
export default function setup(project) {
  let status;
  try {
    status = JSON.parse(execSync('npx supabase status --output-format json', { encoding: 'utf8' }));
  } catch (error) {
    throw new Error('Local Supabase is not running. Start it with `npx supabase start`.', {
      cause: error,
    });
  }
  project.provide('supabaseUrl', status.API_URL);
  project.provide('supabasePublishableKey', status.PUBLISHABLE_KEY);
  project.provide('supabaseSecretKey', status.SECRET_KEY);
}
