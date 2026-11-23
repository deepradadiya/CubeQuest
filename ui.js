// Player UI (DOM): level / streak HUD, daily challenge button, result card, profile and sign-in sheets.
// All state lives in CQApp (app.js); this file only renders it and forwards taps.
( () => {

  'use strict';

  const App = window.CQApp;
  const P = window.CQProfile;
  const game = window.game;

  if ( ! App || ! P || ! game ) return;

  // ---- Tiny DOM helper -----------------------------------------------------------------------------

  function h( tag, props, ...children ) {

    const node = document.createElement( tag );

    Object.keys( props || {} ).forEach( key => {

      const value = props[ key ];

      if ( key === 'class' ) node.className = value;
      else if ( key === 'text' ) node.textContent = value;
      else if ( key === 'html' ) node.innerHTML = value;
      else if ( key === 'on' ) Object.keys( value ).forEach( type => node.addEventListener( type, value[ type ] ) );
      else if ( value === true ) node.setAttribute( key, '' );
      else if ( value !== false && value != null ) node.setAttribute( key, value );

    } );

    children.flat().forEach( child => {

      if ( child == null || child === false ) return;
      node.appendChild( typeof child === 'string' ? document.createTextNode( child ) : child );

    } );

    return node;

  }

  // Material icons (Apache 2.0)
  const ICONS = {
    flame: 'M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z',
    person: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
    check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  };

  const icon = name => h( 'span', { html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[ name ] + '"/></svg>' } );

  const fmtTime = ms => {

    const s = Math.floor( ms / 1000 );
    return Math.floor( s / 60 ) + ':' + ( s % 60 < 10 ? '0' : '' ) + ( s % 60 );

  };

  function untilMidnight() {

    const now = new Date();
    const ms = new Date( now.getFullYear(), now.getMonth(), now.getDate() + 1 ) - now;
    const hours = Math.floor( ms / 3600000 );
    const minutes = Math.floor( ( ms % 3600000 ) / 60000 );

    return ( hours > 0 ? hours + 'H ' : '' ) + minutes + 'M';

  }

  const accountName = user => user ? ( user.email || user.phoneNumber || 'Account' ) : 'Guest';
  const accountInitial = user => ( user && ( user.email || user.phoneNumber || '?' ).replace( /^\+/, '' )[ 0 ] || '' ).toUpperCase();

  // ---- Root + toast ---------------------------------------------------------------------------------

  const root = h( 'div', { id: 'cq-root' } );
  document.body.appendChild( root );

  // The game blocks touchmove on the document (no page scrolling); let our own panels scroll.
  root.addEventListener( 'touchmove', event => event.stopPropagation(), { passive: true } );

  const toastEl = h( 'div', { class: 'cq-toast' } );
  let toastTimer = 0;

  function toast( text ) {

    toastEl.textContent = text;
    toastEl.classList.add( 'is-on' );
    clearTimeout( toastTimer );
    toastTimer = setTimeout( () => toastEl.classList.remove( 'is-on' ), 2600 );

  }

  // ---- Menu HUD: level, streak, daily button -------------------------------------------------------------

  const levelNum = h( 'div', { class: 'cq-badge' } );
  const levelTitle = h( 'div', { class: 'cq-chip__title' } );
  const levelFill = h( 'i' );

  const levelChip = h( 'button', { class: 'cq-chip cq-chip--level', 'aria-label': 'Profile', on: { click: () => openProfile() } },
    levelNum,
    h( 'div', { class: 'cq-chip__text' }, levelTitle, h( 'div', { class: 'cq-bar cq-chip__bar' }, levelFill ) )
  );

  const streakNum = h( 'b' );
  const streakChip = h( 'button', { class: 'cq-chip cq-chip--streak', 'aria-label': 'Daily streak', on: { click: () => openProfile() } },
    icon( 'flame' ), streakNum
  );

  const hud = h( 'div', { class: 'cq-hud' }, levelChip, streakChip );

  const dailyTitle = h( 'div', { class: 'cq-daily__title' } );
  const dailySub = h( 'div', { class: 'cq-daily__sub' } );
  const daily = h( 'button', { class: 'cq-daily', on: { click: () => onDailyTap() } }, dailyTitle, dailySub );

  function renderHud() {

    const level = App.level();
    const status = App.dailyStatus();

    levelNum.textContent = level.level;
    levelTitle.textContent = level.title;
    levelFill.style.width = Math.round( level.progress * 100 ) + '%';

    streakNum.textContent = status.streak;
    streakChip.classList.toggle( 'is-off', status.streak === 0 );

    daily.classList.toggle( 'is-done', status.done );
    daily.classList.toggle( 'is-new', ! status.done && ! status.inProgress );

    if ( status.done ) {

      dailyTitle.textContent = 'Daily done';
      dailySub.textContent = 'Next in ' + untilMidnight();

    } else if ( status.inProgress ) {

      dailyTitle.textContent = 'Continue daily';
      dailySub.textContent = 'Puzzle in progress';

    } else {

      dailyTitle.textContent = 'Daily challenge';
      dailySub.textContent = status.streak > 0 ? 'Keep your ' + status.streak + ' day streak' : 'A new puzzle every day';

    }

  }

  function onDailyTap() {

    const result = App.startDaily();

    if ( result.ok ) return;

    if ( result.reason === 'done' ) {

      toast( 'Done for today. New challenge in ' + untilMidnight() );

    } else if ( result.reason === 'confirm' ) {

      confirmDialog( {
        title: 'Start the daily?',
        body: 'Your game in progress will be lost.',
        ok: 'Start daily',
        cancel: 'Keep playing',
      } ).then( yes => { if ( yes ) App.startDaily( { confirmed: true } ); } );

    }

  }

  // ---- Sheets ------------------------------------------------------------------------------------------

  const backdrop = h( 'div', { class: 'cq-backdrop', on: { click: event => { if ( event.target === backdrop ) closeSheet(); } } } );
  let sheetName = null;

  function openSheet( name, content ) {

    backdrop.textContent = '';
    backdrop.appendChild( h( 'div', { class: 'cq-panel', role: 'dialog' },
      h( 'button', { class: 'cq-close', 'aria-label': 'Close', on: { click: () => closeSheet() } }, icon( 'close' ) ),
      content
    ) );

    sheetName = name;
    backdrop.classList.add( 'is-open' );

  }

  function closeSheet() {

    if ( document.activeElement && document.activeElement.blur ) document.activeElement.blur();

    sheetName = null;
    backdrop.classList.remove( 'is-open' );

  }

  // Small yes/no dialog layered above everything. Resolves true / false.
  const confirmBackdrop = h( 'div', { class: 'cq-backdrop', style: 'z-index:2' } );
  let answerConfirm = null;

  function confirmDialog( { title, body, ok, cancel, danger = false } ) {

    return new Promise( resolve => {

      const done = value => { answerConfirm = null; confirmBackdrop.classList.remove( 'is-open' ); resolve( value ); };

      answerConfirm = done;

      confirmBackdrop.textContent = '';
      confirmBackdrop.appendChild( h( 'div', { class: 'cq-panel' },
        h( 'div', { class: 'cq-h', text: title } ),
        h( 'p', { class: 'cq-p', style: 'margin-bottom:18px', text: body } ),
        h( 'button', { class: 'cq-btn', style: danger ? 'background:#ef3923' : '', text: ok, on: { click: () => done( true ) } } ),
        h( 'button', { class: 'cq-btn cq-btn--ghost', text: cancel, on: { click: () => done( false ) } } )
      ) );

      confirmBackdrop.classList.add( 'is-open' );

    } );

  }

  // ---- Profile sheet -----------------------------------------------------------------------------------

  const SYNC_TEXT = {
    idle: '',
    syncing: 'Syncing...',
    ok: 'Saved to your account',
    offline: 'Offline. Will sync when connected',
  };

  function dayDots( count, doneMap, today ) {

    const dots = [];

    for ( let i = count - 1; i >= 0; i -- ) {

      const key = P.addDays( today, - i );
      const done = doneMap[ key ] !== undefined;

      dots.push( h( 'div', { class: 'cq-day' + ( done ? ' is-done' : '' ) + ( i === 0 ? ' is-today' : '' ) }, done ? icon( 'check' ) : null ) );

    }

    return dots;

  }

  function renderProfile() {

    const level = App.level();
    const profile = App.profile;
    const status = App.dailyStatus();
    const user = App.user;
    const cloudReady = !! ( App.cloud && App.cloud.available );

    const identity = h( 'div', { class: 'cq-who' },
      h( 'div', { class: 'cq-badge', style: 'background:' + ( user ? 'var(--blue)' : 'rgba(7,13,21,.2)' ) }, user ? accountInitial( user ) : icon( 'person' ) ),
      h( 'div', null,
        h( 'div', { class: 'cq-who__name' + ( user ? ' is-id' : '' ), text: user ? accountName( user ) : 'Guest' } ),
        h( 'div', { class: 'cq-small cq-who__sub', text: user ? ( SYNC_TEXT[ App.sync ] || 'Signed in' ) : 'Playing without an account' } )
      )
    );

    const levelBlock = h( 'div', { class: 'cq-level' },
      h( 'div', { class: 'cq-level__row' }, h( 'span', { text: 'Level ' + level.level + '  ' + level.title } ), h( 'span', { class: 'cq-small', text: level.xpIntoLevel + ' / ' + level.xpForNext + ' XP' } ) ),
      h( 'div', { class: 'cq-bar' }, h( 'i', { style: 'width:' + Math.round( level.progress * 100 ) + '%' } ) )
    );

    const stat = ( value, label, flame ) => h( 'div', { class: 'cq-stat' }, h( 'b', null, flame ? icon( 'flame' ) : null, String( value ) ), h( 'span', { class: 'cq-small', text: label } ) );

    const stats = h( 'div', { class: 'cq-stats' },
      stat( status.streak, 'Current streak', true ),
      stat( profile.bestStreak, 'Best streak' ),
      stat( Object.keys( profile.daily ).length, 'Dailies solved' ),
      stat( profile.solves, 'Total solves' )
    );

    const week = h( 'div', null,
      h( 'div', { class: 'cq-small', text: 'Last 14 days' } ),
      h( 'div', { class: 'cq-days', style: 'grid-template-columns:repeat(7,1fr)' }, dayDots( 14, profile.daily, status.date ) )
    );

    const actions = [];

    if ( user ) {

      actions.push(
        h( 'button', { class: 'cq-btn cq-btn--ghost', text: 'Sign out', on: { click: onSignOut } } ),
        h( 'button', { class: 'cq-btn cq-btn--danger', text: 'Delete account', on: { click: onDeleteAccount } } )
      );

    } else if ( cloudReady ) {

      actions.push(
        h( 'p', { class: 'cq-p', style: 'margin-bottom:12px', html: 'Sign in to <b>keep your level and streak</b> safe and use them on any device. Your progress so far comes with you.' } ),
        h( 'button', { class: 'cq-btn', text: 'Sign in / Create account', on: { click: () => openAuth() } } )
      );

    } else {

      actions.push( h( 'p', { class: 'cq-banner cq-p', text: 'Sign-in is not available in this build.' } ) );

    }

    return h( 'div', null, h( 'div', { class: 'cq-h', text: 'Profile' } ), identity, levelBlock, stats, week, actions );

  }

  function openProfile() {

    openSheet( 'profile', renderProfile() );

  }

  function refreshProfileSheet() {

    if ( sheetName !== 'profile' ) return;

    const panel = backdrop.querySelector( '.cq-panel' );
    const scroll = panel.scrollTop;

    openSheet( 'profile', renderProfile() );
    backdrop.querySelector( '.cq-panel' ).scrollTop = scroll;

  }

  async function onSignOut() {

    try { await App.signOut(); closeSheet(); toast( 'Signed out' ); }
    catch ( e ) { toast( e.message ); }

  }

  async function onDeleteAccount() {

    const yes = await confirmDialog( {
      title: 'Delete account?',
      body: 'This permanently deletes your account and the level and streak saved in it. This can\'t be undone.',
      ok: 'Delete account',
      cancel: 'Cancel',
      danger: true,
    } );

    if ( ! yes ) return;

    try { await App.deleteAccount(); closeSheet(); toast( 'Account deleted' ); }
    catch ( e ) { toast( e.message ); }

  }

  // ---- Sign-in sheet -----------------------------------------------------------------------------------
  // Built once and then updated in place, so the keyboard never loses focus.

  function openAuth() {

    const cloud = App.cloud;
    const state = { tab: 'email', step: 'number', verificationId: null, busy: false };

    const msg = h( 'div', { class: 'cq-msg' } );

    const email = h( 'input', { type: 'email', inputmode: 'email', autocomplete: 'email', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', placeholder: 'you@example.com' } );
    const password = h( 'input', { type: 'password', autocomplete: 'current-password', placeholder: 'At least 6 characters' } );
    const phone = h( 'input', { type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: '+91 98765 43210' } );
    const code = h( 'input', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '6 digit code' } );

    const field = ( label, input ) => h( 'label', { class: 'cq-field' }, h( 'span', { text: label } ), input );

    const signInBtn = h( 'button', { class: 'cq-btn', text: 'Sign in', on: { click: () => emailAuth( 'in' ) } } );
    const createBtn = h( 'button', { class: 'cq-btn cq-btn--ghost', text: 'Create account', on: { click: () => emailAuth( 'up' ) } } );
    const forgot = h( 'button', { class: 'cq-link', text: 'Forgot password?', on: { click: onForgot } } );

    const sendBtn = h( 'button', { class: 'cq-btn', text: 'Send code', on: { click: () => sendCode( false ) } } );
    const verifyBtn = h( 'button', { class: 'cq-btn', text: 'Verify', on: { click: onVerify } } );
    const resend = h( 'button', { class: 'cq-link', text: 'Resend code', on: { click: () => sendCode( true ) } } );
    const change = h( 'button', { class: 'cq-link', text: 'Use a different number', on: { click: () => setStep( 'number' ) } } );

    const emailPane = h( 'div', null, field( 'Email', email ), field( 'Password', password ), signInBtn, createBtn, forgot );
    const phonePane = h( 'div', null, field( 'Phone number', phone ), sendBtn );
    const codePane = h( 'div', null,
      h( 'p', { class: 'cq-p', style: 'margin-bottom:12px' } ), field( 'Verification code', code ), verifyBtn, resend, change
    );

    const tabEmail = h( 'button', { text: 'Email', on: { click: () => setTab( 'email' ) } } );
    const tabPhone = h( 'button', { text: 'Phone', on: { click: () => setTab( 'phone' ) } } );
    const phoneOk = !! ( cloud && cloud.phoneAvailable );

    const buttons = [ signInBtn, createBtn, sendBtn, verifyBtn ];

    function setMsg( text, type ) {

      msg.textContent = text || '';
      msg.className = 'cq-msg' + ( type ? ' is-' + type : '' );

    }

    function setBusy( busy ) {

      state.busy = busy;
      buttons.forEach( b => { b.disabled = busy; } );

    }

    function render() {

      tabEmail.classList.toggle( 'is-active', state.tab === 'email' );
      tabPhone.classList.toggle( 'is-active', state.tab === 'phone' );

      emailPane.style.display = state.tab === 'email' ? '' : 'none';
      phonePane.style.display = state.tab === 'phone' && state.step === 'number' ? '' : 'none';
      codePane.style.display = state.tab === 'phone' && state.step === 'code' ? '' : 'none';

      codePane.querySelector( 'p' ).textContent = 'We sent a code to ' + phone.value.trim() + '.';

    }

    function setTab( tab ) { state.tab = tab; setMsg( '' ); render(); }
    function setStep( step ) { state.step = step; setMsg( '' ); render(); }

    async function run( work, label ) {

      if ( state.busy ) return;

      setBusy( true );
      setMsg( label || 'Working...', 'info' );

      try { return await work(); }
      catch ( e ) { setMsg( e.message || 'Something went wrong.', 'error' ); }
      finally { setBusy( false ); }

    }

    function succeeded() {

      closeSheet();
      toast( 'Signed in' );

    }

    function emailAuth( mode ) {

      const address = email.value.trim();

      if ( ! /^\S+@\S+\.\S+$/.test( address ) ) return setMsg( 'Enter a valid email address.', 'error' );
      if ( password.value.length < 6 ) return setMsg( 'Password must be at least 6 characters.', 'error' );

      run( async () => {

        await ( mode === 'up' ? cloud.signUpEmail( address, password.value ) : cloud.signInEmail( address, password.value ) );
        succeeded();

      }, mode === 'up' ? 'Creating your account...' : 'Signing in...' );

    }

    function onForgot() {

      const address = email.value.trim();

      if ( ! /^\S+@\S+\.\S+$/.test( address ) ) return setMsg( 'Enter your email above first.', 'error' );

      run( async () => {

        await cloud.resetPassword( address );
        setMsg( 'If an account exists for that email, a reset link is on its way.', 'ok' );

      }, 'Sending...' );

    }

    function sendCode( isResend ) {

      const number = phone.value.trim();

      if ( ! /^\+\d[\d\s()-]{6,}$/.test( number ) ) return setMsg( 'Include your country code, e.g. +91 98765 43210.', 'error' );

      run( async () => {

        const result = await cloud.startPhone( number, isResend );

        if ( result.step === 'done' ) return succeeded();

        state.verificationId = result.verificationId;
        code.value = '';
        setStep( 'code' );
        setMsg( isResend ? 'Code sent again.' : '', 'ok' );

      }, 'Sending code...' );

    }

    function onVerify() {

      if ( ! /^\d{6}$/.test( code.value.trim() ) ) return setMsg( 'Enter the 6 digit code.', 'error' );

      run( async () => {

        await cloud.confirmPhone( state.verificationId, code.value );
        succeeded();

      }, 'Verifying...' );

    }

    const ready = !! ( cloud && cloud.available );

    const content = h( 'div', null,
      h( 'div', { class: 'cq-h', text: 'Sign in' } ),
      ready ? null : h( 'p', { class: 'cq-banner cq-p', text: 'Sign-in isn\'t set up in this build yet.' } ),
      phoneOk ? h( 'div', { class: 'cq-tabs' }, tabEmail, tabPhone ) : null,
      emailPane, phonePane, codePane,
      msg,
      h( 'button', { class: 'cq-link', text: 'Continue as guest', on: { click: () => closeSheet() } } )
    );

    if ( ! ready ) buttons.forEach( b => { b.disabled = true; } );

    render();
    openSheet( 'auth', content );

  }

  // ---- Result card (after a solve) --------------------------------------------------------------------------

  const rewardEl = h( 'div', { class: 'cq-reward' } );
  let rewardOpen = false;
  let rewardToken = 0;

  function showReward( result ) {

    const { info, reward } = result;
    const guest = ! App.user;
    const cloudReady = !! ( App.cloud && App.cloud.available );

    const fill = h( 'i', { style: 'width:' + Math.round( reward.before.progress * 100 ) + '%' } );
    const levelup = h( 'div', { class: 'cq-levelup', text: 'Level up!  You are level ' + reward.after.level } );
    const xpText = h( 'span', { class: 'cq-small', text: reward.after.xpIntoLevel + ' / ' + reward.after.xpForNext + ' XP' } );

    const lines = reward.breakdown.map( item => h( 'div', null, h( 'span', { text: item.label } ), h( 'span', { text: '+' + item.xp } ) ) );

    const rows = [
      h( 'div', { class: 'cq-reward__top' },
        h( 'div', { class: 'cq-reward__head' }, reward.isDaily ? 'Daily complete' : 'Solved', info.best ? h( 'span', { class: 'cq-tag', text: 'Best time' } ) : null )
      ),
      h( 'div', { class: 'cq-reward__time', text: fmtTime( info.time ) } ),
      h( 'div', { class: 'cq-reward__xp' }, h( 'span', { text: 'XP earned' } ), h( 'b', { text: '+' + reward.gained } ) ),
      h( 'div', { class: 'cq-reward__lines' }, lines ),
      h( 'div', { class: 'cq-bar' }, fill ),
      h( 'div', { class: 'cq-level__row' }, h( 'span', { style: 'font-size:12px', text: 'Level ' + reward.after.level + '  ' + reward.after.title } ), xpText ),
      levelup,
    ];

    if ( reward.isDaily ) {

      rows.push(
        h( 'div', { class: 'cq-streakrow' }, icon( 'flame' ), h( 'span', { text: reward.streak + ( reward.streak === 1 ? ' day streak' : ' day streak!' ) } ) ),
        h( 'div', { class: 'cq-days' }, dayDots( 7, App.profile.daily, App.today() ) )
      );

      if ( guest && cloudReady ) {

        rows.push( h( 'button', { class: 'cq-nudge', text: 'Create an account to keep this streak safe, even if you change phones.', on: { click: () => { dismissReward(); openAuth(); } } } ) );

      }

    }

    rows.push( h( 'button', { class: 'cq-btn', text: 'Continue', on: { click: onContinue } } ) );

    rewardEl.textContent = '';
    rows.forEach( row => rewardEl.appendChild( row ) );

    rewardOpen = true;
    document.body.classList.add( 'cq-reward-open' );
    rewardEl.classList.add( 'is-open' );

    // Animate the XP bar (through a level-up if there was one).
    const token = ++ rewardToken;

    setTimeout( () => {

      if ( token !== rewardToken ) return;

      if ( reward.leveledUp ) {

        fill.style.width = '100%';

        setTimeout( () => {

          if ( token !== rewardToken ) return;

          fill.style.transition = 'none';
          fill.style.width = '0';
          fill.offsetWidth;   // reflow
          fill.style.transition = '';
          fill.style.width = Math.round( reward.after.progress * 100 ) + '%';
          levelup.classList.add( 'is-on' );

        }, 700 );

      } else {

        fill.style.width = Math.round( reward.after.progress * 100 ) + '%';

      }

    }, 250 );

  }

  function dismissReward() {

    rewardOpen = false;
    rewardToken ++;
    document.body.classList.remove( 'cq-reward-open' );
    rewardEl.classList.remove( 'is-open' );

  }

  // The game only accepts "next" once its own animations have settled.
  function onContinue() {

    let tries = 0;

    const attempt = () => {

      if ( game.state !== 2 ) return dismissReward();

      if ( game.transition.activeTransitions > 0 && tries ++ < 30 ) return setTimeout( attempt, 150 );

      game.complete( false );
      dismissReward();

    };

    attempt();

  }

  App.on( 'solved', result => {

    setTimeout( () => { if ( game.state === 2 ) showReward( result ); }, 1500 );

  } );

  // Android back button: close the topmost sheet / dialog / result card before the game handles it.
  window.CQUI = {

    back() {

      if ( answerConfirm ) { answerConfirm( false ); return true; }
      if ( sheetName !== null ) { closeSheet(); return true; }
      if ( rewardOpen ) { onContinue(); return true; }

      return false;

    },

  };

  // ---- Wiring ---------------------------------------------------------------------------------------------

  root.append( h( 'div', { class: 'cq-safe' }, hud, daily, rewardEl, toastEl ), backdrop, confirmBackdrop );

  App.on( 'profile', () => { renderHud(); refreshProfileSheet(); } );
  App.on( 'account', refreshProfileSheet );
  App.on( 'sync', refreshProfileSheet );

  renderHud();

  // Show the menu UI only on the main menu (after the game's intro) and not behind a sheet.
  let shownAt = Date.now();
  let lastState = -1;
  let lastDate = App.today();

  setInterval( () => {

    const menu = game.state === 0;

    if ( menu && lastState !== 0 ) shownAt = Date.now();
    lastState = game.state;

    const visible = menu && Date.now() - shownAt > 900;

    hud.classList.toggle( 'is-visible', visible );
    daily.classList.toggle( 'is-visible', visible );

    if ( rewardOpen && game.state !== 2 ) dismissReward();

    if ( App.today() !== lastDate ) { lastDate = App.today(); App.refresh(); }

  }, 150 );

  setInterval( renderHud, 30000 );   // "Next in 5H 12M"

} )();
