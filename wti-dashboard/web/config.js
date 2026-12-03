// Hosted mode: the page reads the poller's data straight from Supabase.
// This is the project's *publishable* key (safe to ship in a web page): row-level security makes the
// wti_* tables read-only for it, and only the wti-poll function (server key) can write them.
// The local Python server replaces this file with `window.WTI_CONFIG = null` so it uses /api/* instead.
window.WTI_CONFIG = {
  supabaseUrl: "https://wvkcoyrefwwvwfwqnxsy.supabase.co",
  key: "sb_publishable_9Lx3ulUQUP2nRqsSrNvSvw_fZcKD6cS",
};
