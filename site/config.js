/* SellerOne public configuration. The publishable key is meant to be public (it ships to every browser);
   what it can do is limited by the Row Level Security rules in supabase-setup.sql. Never put a secret / service-role key here. */
window.SELLERONE_CONFIG = {
  supabaseUrl: 'https://gigccgfamgkujeirwgol.supabase.co',
  supabaseKey: 'sb_publishable_WTVwYxT6PODQOgRcIH8-2Q_BTmogms1',
  googleClientId: '760028147325-sq2a9b5hrdkshjidt4h36hbksrffu51d.apps.googleusercontent.com', // public by design (shown to Google; the secret stays in Supabase)
  bucket: 'label-uploads',
  maxUploadBytes: 50 * 1024 * 1024, // matches the bucket's file size limit
};
