/*
 * config.js — single place for site name, Supabase project settings, and music tracks.
 *
 * Fill in SUPABASE_URL and SUPABASE_ANON_KEY from your Supabase dashboard:
 *   Project Settings -> API -> Project URL & anon/public key.
 *
 * The anon key is designed to be public in the browser. All private columns
 * (submitter_email, admin_notes), pending/rejected roadmaps, and write access
 * are protected by Row Level Security and Postgres RPC permissions.
 */
window.ROADKEEP_CONFIG = {
  SITE_NAME: "int map",

  SUPABASE_URL: "https://wnarwhpgleypiemcdzoh.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InduYXJ3aHBnbGV5cGllbWNkem9oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2NzU2NDcsImV4cCI6MjExMzI1MTY0N30.WUEnsKm2GRSNIKPoDPnBuivAuUgoi0_wiPVZm4wtmVY",

  // Background music is managed in /admin/ under "Background music tracks".
  // Files are stored in the Supabase Storage "music" bucket.
  MUSIC_TRACKS: [],
};
