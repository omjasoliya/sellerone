/* SellerOne · Google sign-in for pages other than the assistant (the Competitor Analyzer).
   Same login as the assistant: Google's own button, passed to Supabase. window.S1Auth.need() opens the popup and resolves with a login token once the visitor signs in. */
(function () {
  var CFG = window.SELLERONE_CONFIG || {},
    GID = CFG.googleClientId,
    sbc = null,
    modal = document.getElementById('asModal'),
    gisOn = false,
    gisLoading = false,
    nonceRaw = '',
    waiters = [],
    lastFocus = null;
  var $ = function (s) {
    return document.querySelector(s);
  };
  function sb() {
    if (sbc) return sbc;
    if (!window.supabase || !CFG.supabaseUrl || !CFG.supabaseKey) return null;
    try {
      sbc = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: 'pkce',
          storageKey: 's1_auth',
        },
      });
    } catch (e) {
      sbc = null;
    }
    return sbc;
  }
  function token() {
    var c = sb();
    return c
      ? c.auth
          .getSession()
          .then(function (r) {
            return r && r.data && r.data.session ? r.data.session.access_token : '';
          })
          .catch(function () {
            return '';
          })
      : Promise.resolve('');
  }
  function hex(b) {
    return Array.prototype.map
      .call(new Uint8Array(b), function (x) {
        return ('0' + x.toString(16)).slice(-2);
      })
      .join('');
  }
  function loadGis() {
    return new Promise(function (ok, no) {
      if (window.google && google.accounts && google.accounts.id) return ok();
      var s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = function () {
        ok();
      };
      s.onerror = function () {
        no();
      };
      document.head.appendChild(s);
      setTimeout(function () {
        no();
      }, 8000);
    });
  }
  function mountGoogle() {
    var slot = $('#sgGoogle'),
      fb = $('#asSignIn');
    if (!GID || !slot || !window.crypto || !crypto.subtle || gisOn || gisLoading) return;
    gisLoading = true;
    loadGis()
      .then(function () {
        var a = new Uint8Array(16);
        crypto.getRandomValues(a);
        nonceRaw = hex(a);
        return crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonceRaw));
      })
      .then(function (h) {
        google.accounts.id.initialize({
          client_id: GID,
          callback: onGoogle,
          nonce: hex(h),
          auto_select: false,
          use_fedcm_for_prompt: true,
          itp_support: true,
        });
        slot.innerHTML = '';
        slot.hidden = false;
        google.accounts.id.renderButton(slot, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'center',
          width: Math.max(200, Math.min(380, Math.round(slot.clientWidth || 340))),
        });
        fb.hidden = true;
        gisOn = true;
        gisLoading = false;
      })
      .catch(function () {
        gisLoading = false;
        slot.hidden = true;
        fb.hidden = false;
      });
  }
  function onGoogle(resp) {
    var c = sb(),
      st = $('#sgStatus'),
      slot = $('#sgGoogle');
    if (!c || !resp || !resp.credential) return;
    slot.hidden = true;
    st.textContent = 'Signing you in…';
    st.hidden = false;
    var bad = function () {
      st.textContent = 'Sign-in did not work. Please try again.';
      gisOn = false;
      setTimeout(function () {
        st.hidden = true;
        mountGoogle();
      }, 1600);
    };
    c.auth.signInWithIdToken({ provider: 'google', token: resp.credential, nonce: nonceRaw }).then(function (r) {
      if (r && r.error) bad();
    }, bad);
  }
  function open() {
    if (!modal || !modal.hidden) return;
    lastFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('sg-open');
    requestAnimationFrame(function () {
      modal.classList.add('on');
      mountGoogle();
    });
  }
  function close() {
    if (!modal || modal.hidden) return;
    modal.classList.remove('on');
    document.body.classList.remove('sg-open');
    setTimeout(function () {
      modal.hidden = true;
    }, 180);
    try {
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    } catch (e) {}
    var w = waiters;
    waiters = [];
    w.forEach(function (f) {
      f('');
    }); // closed without signing in
  }
  function redirect() {
    var c = sb();
    if (!c) return;
    c.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
    });
  }
  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target.closest('#asSignIn')) redirect();
      else if (e.target.closest('#sgClose') || e.target === modal) close();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) close();
    });
  }
  var c0 = sb();
  if (c0)
    c0.auth.onAuthStateChange(function (ev, s) {
      if (s && s.access_token && modal && !modal.hidden) {
        var w = waiters;
        waiters = [];
        modal.classList.remove('on');
        document.body.classList.remove('sg-open');
        setTimeout(function () {
          modal.hidden = true;
        }, 180);
        w.forEach(function (f) {
          f(s.access_token);
        });
      }
      if (ev === 'SIGNED_IN' && /[?&]code=/.test(location.search)) {
        try {
          history.replaceState(null, '', location.pathname);
        } catch (e) {}
      }
    });
  window.S1Auth = {
    token: token,
    need: function () {
      return token().then(function (t) {
        if (t) return t;
        return new Promise(function (res) {
          waiters.push(res);
          open();
        });
      });
    },
  };
})();
