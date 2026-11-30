/* SellerOne · keeps a copy of the PDFs a visitor uploads in Supabase Storage.
   Runs quietly in the background: it never blocks the tool, never shows an error, and the original file is what is saved.
   Files are write-only for visitors (see docs/supabase-setup.sql): nobody with the public key can list or read them. */
(function () {
  var C = window.SELLERONE_CONFIG || {},
    client = null,
    queue = [],
    busy = false,
    seen = {};
  function sb() {
    if (client) return client;
    if (!window.supabase || !C.supabaseUrl || !C.supabaseKey) return null;
    try {
      client = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
    } catch (e) {
      client = null;
    }
    return client;
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 3) | 8).toString(16);
    });
  }
  function clientId() {
    // anonymous per-browser id, lets us group one visitor's uploads later (e.g. a "my files" page)
    try {
      var k = 's1_client',
        v = localStorage.getItem(k);
      if (!v) {
        v = uuid();
        localStorage.setItem(k, v);
      }
      return v;
    } catch (e) {
      return 'anon';
    }
  }
  function next() {
    if (busy || !queue.length) return;
    var job = queue.shift(),
      c = sb();
    if (!c) {
      return next();
    }
    busy = true;
    var d = new Date(),
      id = uuid(),
      path =
        clientId() + '/' + d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + id + '.pdf';
    c.storage
      .from(C.bucket)
      .upload(path, job.file, { contentType: 'application/pdf', upsert: false, cacheControl: '3600' })
      .then(function (r) {
        if (r.error) throw r.error;
        return c.from('label_uploads').insert({
          client_id: clientId(),
          object_path: path,
          file_name: String(job.file.name).slice(0, 200),
          size_bytes: job.file.size,
          task: job.task,
        });
      })
      .catch(function () {
        /* silent by design */
      })
      .then(function () {
        busy = false;
        next();
      });
  }
  function save(file, task) {
    try {
      if (!file || !file.size || file.size > (C.maxUploadBytes || 52428800)) return;
      var key = file.name + '|' + file.size + '|' + file.lastModified;
      if (seen[key]) return;
      seen[key] = 1; // same file added twice in one visit is stored once
      queue.push({ file: file, task: task || '' });
      next();
    } catch (e) {}
  }
  window.LabelStore = { save: save };
})();
