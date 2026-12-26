// Fournal settings. Fill these in to turn on logins and cloud storage.
// Both values are safe to publish: the database's row-level security rules
// (supabase/schema.sql) are what keep each person's entries private.
// Leave them empty to run in "this browser only" mode.
window.FOURNAL_CONFIG = {
  supabaseUrl: 'https://wjuvnvjrfwarsiczbsfq.supabase.co', // e.g. 'https://abcd1234.supabase.co'
  googleClientId: '433368506503-pq408d8j2rd8ekkp73t8el832fmm0uj3.apps.googleusercontent.com', // Google Drive backup (public OAuth client ID)
  googleDirect: true, // sign in with Google straight from this site: needs https://<site>/ and https://<site>/connect/ as redirect URIs of that client; false goes through Supabase
  googleCalendar: false, // Google Calendar in Settings > Calendar: true once Google has approved calendar.events.owned.readonly and calendar.app.created for that client; until then only a browser that opened /?gcal=1 has the switch
  supabaseKey: 'sb_publishable_MmY5qAORfy4zyM4XHmBKPw_QjUR6VHr', // the project's publishable (anon) key
};
