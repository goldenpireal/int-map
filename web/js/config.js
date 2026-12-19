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

  // Admin-managed background music tracks (served straight from Cloudflare Pages /music/).
  // Add 2–3 .mp3 files (each under 25 MB) into web/music/ and list them in play order here.
  // Set to [] to hide the Music button completely.
  MUSIC_TRACKS: [
    { title: "calm", src: "/music/calm.mp3" },
  ],
};
