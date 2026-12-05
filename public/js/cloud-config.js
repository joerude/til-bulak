// Optional Supabase Cloud Sync configuration (safe public anon key + project URL).
// To enable cross-device sync (iOS PWA <-> Android APK <-> Desktop Web):
//   1. Create a free project at https://supabase.com
//   2. Run supabase/schema.sql in the Supabase SQL Editor
//   3. Paste your Project URL & Publishable/anon key below (or configure inside Settings)

export const DEFAULT_CLOUD_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
};

const CLOUD_OVERRIDE_KEY = 'til-bulak-cloud-config-v1';

export function getCloudConfig() {
  let override = {};
  try {
    const raw = localStorage.getItem(CLOUD_OVERRIDE_KEY);
    if (raw) override = JSON.parse(raw) || {};
  } catch {
    // ignore invalid local override
  }
  const url = String(override.supabaseUrl || DEFAULT_CLOUD_CONFIG.supabaseUrl || '').trim().replace(/\/+$/, '');
  const anonKey = String(override.supabaseAnonKey || DEFAULT_CLOUD_CONFIG.supabaseAnonKey || '').trim();
  return { supabaseUrl: url, supabaseAnonKey: anonKey, configured: Boolean(url && anonKey) };
}

export function saveCloudConfigOverride(supabaseUrl, supabaseAnonKey) {
  const url = String(supabaseUrl || '').trim().replace(/\/+$/, '');
  const key = String(supabaseAnonKey || '').trim();
  if (!url || !key) {
    localStorage.removeItem(CLOUD_OVERRIDE_KEY);
    return;
  }
  localStorage.setItem(CLOUD_OVERRIDE_KEY, JSON.stringify({ supabaseUrl: url, supabaseAnonKey: key }));
}
