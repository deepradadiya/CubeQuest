// Controller: owns the player profile and connects the game, the cloud (accounts) and the UI.
//
//  guest        -> profile in localStorage ('cq_profile_guest'), works fully offline
//  signed in    -> profile cached in localStorage ('cq_profile_<uid>') and synced to Firestore users/<uid>
//
// First sign-in folds the guest's progress into the account (once). Sign-out wipes the cached
// account data from the device and goes back to an empty guest profile.
( () => {

  'use strict';

  const P = window.CQProfile;
  const KEY_GUEST = 'cq_profile_guest';
  const keyFor = uid => 'cq_profile_' + uid;
  const pendingKey = uid => 'cq_pending_' + uid;

  const listeners = {};
  const emit = ( name, data ) => ( listeners[ name ] || [] ).forEach( cb => {

    try { cb( data ); } catch ( e ) { console.error( e ); }

  } );

  const store = {
    get: key => { try { return localStorage.getItem( key ); } catch ( e ) { return null; } },
    set: ( key, value ) => { try { localStorage.setItem( key, value ); } catch ( e ) {} },
    del: key => { try { localStorage.removeItem( key ); } catch ( e ) {} },
  };

  const app = {

    game: null,
    cloud: null,
    owner: 'guest',                 // 'guest' or a Firebase uid
    user: null,                     // { uid, email, phoneNumber } when signed in
    profile: P.emptyProfile(),
    sync: 'idle',                   // 'idle' | 'syncing' | 'ok' | 'offline'
    lastResult: null,

    on( name, cb ) { ( listeners[ name ] = listeners[ name ] || [] ).push( cb ); },

    today: () => P.dateKey(),
    level: () => P.levelInfo( app.profile.xp ),

    dailyStatus() {

      const today = app.today();
      const done = app.profile.daily[ today ] !== undefined;
      const game = app.game;

      return {
        date: today,
        done,
        ms: app.profile.daily[ today ],
        inProgress: !! ( game && game.saved && game.mode === 'daily' && game.dailyDate === today ),
        streak: P.currentStreak( app.profile.daily, today ),
      };

    },

    // Returns { ok } or { ok: false, reason: 'done' | 'confirm' | 'busy' }.
    // 'confirm' = a normal game is in progress; call again with { confirmed: true } to discard it.
    startDaily( { confirmed = false } = {} ) {

      const game = app.game;
      const status = app.dailyStatus();

      if ( status.done ) return { ok: false, reason: 'done' };

      if ( ! status.inProgress ) {

        if ( game.saved && ! confirmed ) return { ok: false, reason: 'confirm' };

        // Whatever is in progress (a normal game, or a daily from an earlier day) is discarded.

      }

      const started = game.startDaily( status.date, P.dailyScramble( status.date ) );

      return started ? { ok: true } : { ok: false, reason: 'busy' };

    },

    // Called on launch and whenever the app comes back: a daily left over from an earlier day is dropped.
    refresh() {

      const game = app.game;

      if ( game && game.mode === 'daily' && game.dailyDate !== app.today() && game.state === 0 ) game.discardDaily();

      emit( 'profile' );

    },

    // ---- Accounts -------------------------------------------------------------------------------

    get signedIn() { return !! app.user; },

    async signOut() {

      await app.cloud.signOut();   // the auth listener then calls adoptUser( null )

    },

    async deleteAccount() {

      const uid = app.owner;

      await app.cloud.deleteAccount();

      store.del( keyFor( uid ) );
      store.del( pendingKey( uid ) );

    },

    // ---- Sync -----------------------------------------------------------------------------------

    async push() {

      if ( ! app.user || ! app.cloud ) return;

      const uid = app.user.uid;

      setSync( 'syncing' );

      try {

        await app.cloud.push( uid, app.profile );
        store.del( pendingKey( uid ) );
        if ( app.owner === uid ) setSync( 'ok' );

      } catch ( e ) {

        store.set( pendingKey( uid ), '1' );
        if ( app.owner === uid ) setSync( 'offline' );

      }

    },

    // Pull the cloud copy and merge it in (also retries a failed upload). Safe to call any time.
    async pull() {

      if ( ! app.user || ! app.cloud ) return;

      const uid = app.user.uid;

      setSync( 'syncing' );

      try {

        const remote = await app.cloud.pull( uid );

        if ( app.owner !== uid ) return;   // signed out / switched while waiting

        app.profile = P.mergeProfiles( app.profile, remote || P.emptyProfile() );
        persistLocal();
        emit( 'profile' );

        await app.push();

      } catch ( e ) {

        if ( app.owner === uid ) setSync( 'offline' );

      }

    },

  };

  function setSync( status ) {

    app.sync = status;
    emit( 'sync', status );

  }

  function persistLocal() {

    P.save( app.owner === 'guest' ? KEY_GUEST : keyFor( app.owner ), app.profile );

  }

  // ---- A puzzle was solved -----------------------------------------------------------------------

  function handleSolved( info ) {

    const { profile, reward } = P.recordSolve( app.profile, {
      mode: info.mode,
      size: info.size,
      ms: info.time,
      date: info.date,
      today: app.today(),
    } );

    app.profile = profile;
    persistLocal();

    app.lastResult = { info, reward };

    emit( 'profile' );
    emit( 'solved', app.lastResult );

    app.push();

  }

  // ---- Signed in / out -----------------------------------------------------------------------------

  let adopting = Promise.resolve();

  function adoptUser( user ) {

    // Serialise: sign-in events can arrive back to back and each one does async work.
    adopting = adopting.then( () => adoptUserNow( user ) ).catch( e => console.error( e ) );
    return adopting;

  }

  async function adoptUserNow( user ) {

    if ( ! user ) {

      const previous = app.owner;

      app.user = null;
      app.owner = 'guest';

      if ( previous !== 'guest' ) {

        // Shared devices: don't leave the previous account's data behind.
        store.del( keyFor( previous ) );
        store.del( pendingKey( previous ) );

      }

      app.profile = P.load( KEY_GUEST );
      setSync( 'idle' );
      emit( 'account' );
      emit( 'profile' );

      return;

    }

    if ( app.user && app.user.uid === user.uid ) {

      app.user = user;          // same account, details changed
      emit( 'account' );
      return;

    }

    app.user = user;
    app.owner = user.uid;

    app.profile = P.load( keyFor( user.uid ) );    // cached copy shows immediately
    emit( 'account' );
    emit( 'profile' );

    setSync( 'syncing' );

    let remote = null;

    try { remote = await app.cloud.pull( user.uid ); }
    catch ( e ) { /* offline: work from the cached copy, sync later */ }

    if ( app.owner !== user.uid ) return;   // signed out again while we were waiting

    let merged = P.mergeProfiles( app.profile, remote || P.emptyProfile() );

    // First time on this account from this device: the guest's progress is added, exactly once.
    const guest = P.load( KEY_GUEST );

    if ( ! P.isEmpty( guest ) ) {

      merged = P.mergeProfiles( merged, guest, { sumXp: true } );
      store.del( KEY_GUEST );

    }

    app.profile = merged;
    persistLocal();
    emit( 'profile' );

    await app.push();

  }

  // ---- Start ---------------------------------------------------------------------------------------

  app.init = function ( game ) {

    app.game = game;
    app.cloud = window.CQCloud || null;

    app.profile = P.load( KEY_GUEST );

    game.onSolved = handleSolved;

    app.refresh();

    if ( app.cloud ) {

      app.cloud.onChange( ( user, changed ) => { if ( changed || user ) adoptUser( user ); } );
      app.cloud.init();

    }

    const resume = () => {

      app.refresh();
      app.pull();

    };

    document.addEventListener( 'visibilitychange', () => { if ( ! document.hidden ) resume(); } );

    const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if ( App ) App.addListener( 'appStateChange', state => { if ( state.isActive ) resume(); } );

    emit( 'ready' );

  };

  window.CQApp = app;

  if ( window.game ) app.init( window.game );

} )();
