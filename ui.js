// Cube Quest interface (DOM): home and play screens, result card, and the profile, sign-in, stats, settings
// and licenses sheets. Game state lives in window.game (game.js), player state in CQApp (app.js);
// this file only renders them and forwards taps.
( () => {

  'use strict';

  const App = window.CQApp;
  const P = window.CQProfile;
  const game = window.game;

  // ---- Tiny DOM helper -----------------------------------------------------------------------------------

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

    children.flat( 4 ).forEach( child => {

      if ( child == null || child === false ) return;
      node.appendChild( typeof child === 'string' ? document.createTextNode( child ) : child );

    } );

    return node;

  }

  if ( ! game || ! App || ! P ) {

    // The game could not start (no WebGL). Say so instead of showing a blank screen.
    document.body.appendChild( h( 'div', { class: 'cq-fatal' },
      h( 'b', { text: 'Cube Quest can\'t start' } ),
      h( 'p', { text: 'This device doesn\'t support the 3D graphics the game needs.' } )
    ) );
    return;

  }

  // Material Design icons (Apache License 2.0)
  const ICONS = {
    flame: 'M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C5.21 7.51 4 10.62 4 14c0 4.42 3.58 8 8 8s8-3.58 8-8C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z',
    person: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
    check: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    close: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
    undo: 'M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z',
    refresh: 'M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
    play: 'M8 5v14l11-7z',
    chevron: 'M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
    trophy: 'M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z',
    settings: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
  };

  const icon = name => h( 'span', { class: 'cq-icon', html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[ name ] + '"/></svg>' } );

  // ---- Formatting ----------------------------------------------------------------------------------------

  const pad = n => ( n < 10 ? '0' : '' ) + n;

  // 0:07.4  /  12:03.9  /  1:02:03
  function fmtClock( ms ) {

    ms = Math.max( 0, ms || 0 );

    const tenths = Math.floor( ms / 100 ) % 10;
    const s = Math.floor( ms / 1000 );
    const m = Math.floor( s / 60 );

    if ( m >= 60 ) return Math.floor( m / 60 ) + ':' + pad( m % 60 ) + ':' + pad( s % 60 );
    return m + ':' + pad( s % 60 ) + '.' + tenths;

  }

  const fmtTime = ms => ms == null ? '-' : fmtClock( ms );
  const sizeName = n => n + '×' + n;

  function untilMidnight() {

    const now = new Date();
    const ms = new Date( now.getFullYear(), now.getMonth(), now.getDate() + 1 ) - now;
    const hours = Math.floor( ms / 3600000 );
    const minutes = Math.floor( ( ms % 3600000 ) / 60000 );

    return ( hours > 0 ? hours + 'h ' : '' ) + minutes + 'm';

  }

  function dateLabel( key ) {

    const [ y, m, d ] = String( key ).split( '-' ).map( Number );

    try { return new Date( y, m - 1, d ).toLocaleDateString( undefined, { month: 'short', day: 'numeric' } ); }
    catch ( e ) { return key; }

  }

  const accountName = user => user ? ( user.email || user.phoneNumber || 'Account' ) : 'Guest';
  const accountInitial = user => ( user && ( user.email || user.phoneNumber || '?' ).replace( /^\+/, '' )[ 0 ] || '' ).toUpperCase();

  // ---- Root + toast ----------------------------------------------------------------------------------------

  const root = h( 'div', { id: 'cq-root' } );
  document.body.appendChild( root );

  const toastEl = h( 'div', { class: 'cq-toast', role: 'status' } );
  let toastTimer = 0;

  function toast( text ) {

    toastEl.textContent = text;
    toastEl.classList.add( 'is-on' );
    clearTimeout( toastTimer );
    toastTimer = setTimeout( () => toastEl.classList.remove( 'is-on' ), 2600 );

  }

  // ---- Home screen ------------------------------------------------------------------------------------------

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

  const sizeButtons = game.sizes.map( n => h( 'button', { text: sizeName( n ), 'aria-label': sizeName( n ) + ' cube', on: { click: () => game.selectSize( n ) } } ) );

  const playTitle = h( 'div', { class: 'cq-play__title' } );
  const playSub = h( 'div', { class: 'cq-play__sub' } );
  const playBtn = h( 'button', { class: 'cq-play', on: { click: () => game.play() } }, icon( 'play' ), h( 'div', null, playTitle, playSub ) );

  const dailyTitle = h( 'div', { class: 'cq-daily__title' } );
  const dailySub = h( 'div', { class: 'cq-daily__sub' } );
  const dailyMark = h( 'span', { class: 'cq-daily__mark' } );
  const dailyEnd = h( 'span', { class: 'cq-daily__end' } );
  const dailyBtn = h( 'button', { class: 'cq-daily', on: { click: () => onDailyTap() } },
    dailyMark, h( 'div', { class: 'cq-daily__text' }, dailyTitle, dailySub ), dailyEnd
  );

  const navButton = ( name, label, open ) => h( 'button', { class: 'cq-nav__btn', on: { click: open } }, icon( name ), h( 'span', { text: label } ) );

  const homeSlot = h( 'div', { class: 'cq-slot' } );

  const home = h( 'section', { class: 'cq-screen cq-home' },
    h( 'div', { class: 'cq-top' }, levelChip, streakChip ),
    h( 'h1', { class: 'cq-title' }, h( 'span', { text: 'Cube' } ), h( 'span', { text: 'Quest' } ) ),
    homeSlot,
    h( 'div', { class: 'cq-dock' },
      h( 'div', { class: 'cq-sizes' }, sizeButtons ),
      playBtn,
      dailyBtn,
      h( 'nav', { class: 'cq-nav' },
        navButton( 'trophy', 'Stats', () => openStats() ),
        navButton( 'settings', 'Settings', () => openSettings() ),
        navButton( 'person', 'Profile', () => openProfile() )
      )
    )
  );

  function renderHome() {

    const prefs = game.prefs;
    const saved = game.savedGame( prefs.size );

    sizeButtons.forEach( ( button, i ) => button.classList.toggle( 'is-active', game.sizes[ i ] === prefs.size ) );

    playTitle.textContent = saved ? 'Continue' : 'Play';
    playSub.textContent = saved
      ? sizeName( prefs.size ) + '  ·  ' + fmtClock( saved.elapsed ).replace( /\.\d$/, '' ) + '  ·  ' + saved.moves + ( saved.moves === 1 ? ' move' : ' moves' )
      : 'New ' + sizeName( prefs.size ) + ' puzzle';

  }

  function renderHud() {

    const level = App.level();
    const status = App.dailyStatus();

    levelNum.textContent = level.level;
    levelTitle.textContent = level.title;
    levelFill.style.width = Math.round( level.progress * 100 ) + '%';

    streakNum.textContent = status.streak;
    streakChip.classList.toggle( 'is-off', status.streak === 0 );

    dailyBtn.classList.toggle( 'is-done', status.done );
    dailyBtn.classList.toggle( 'is-new', ! status.done && ! status.inProgress );

    dailyMark.textContent = '';
    dailyMark.appendChild( icon( status.done ? 'check' : 'flame' ) );
    dailyEnd.textContent = '';
    if ( ! status.done ) dailyEnd.appendChild( icon( 'chevron' ) );

    if ( status.done ) {

      dailyTitle.textContent = 'Daily done';
      dailySub.textContent = 'Next puzzle in ' + untilMidnight();

    } else if ( status.inProgress ) {

      dailyTitle.textContent = 'Continue daily';
      dailySub.textContent = 'Today\'s puzzle is waiting';

    } else {

      dailyTitle.textContent = 'Daily challenge';
      dailySub.textContent = status.streak > 0 ? 'Keep your ' + status.streak + ' day streak alive' : 'A new 3×3 every day';

    }

  }

  function onDailyTap() {

    const result = App.startDaily();

    if ( ! result.ok && result.reason === 'done' ) toast( 'Done for today. Next puzzle in ' + untilMidnight() );

  }

  // ---- Play screen --------------------------------------------------------------------------------------------

  const playLabel = h( 'div', { class: 'cq-clock__label' } );
  const timerEl = h( 'div', { class: 'cq-clock__time' } );
  const movesEl = h( 'b' );

  const homeBtn = h( 'button', { class: 'cq-round', 'aria-label': 'Home', on: { click: () => game.goHome() } }, icon( 'back' ) );

  const undoBtn = h( 'button', { class: 'cq-tool', on: { click: () => game.undo() } }, icon( 'undo' ), h( 'span', { text: 'Undo' } ) );
  const newBtn = h( 'button', { class: 'cq-tool', on: { click: () => onNewGame() } }, icon( 'refresh' ), h( 'span', { text: 'New' } ) );

  const hint = h( 'div', { class: 'cq-hint' },
    h( 'b', { text: 'Swipe a row' } ), ' to turn it.  ', h( 'b', { text: 'Swipe outside' } ), ' the cube to look around.'
  );

  const playSlot = h( 'div', { class: 'cq-slot' } );

  const playScreen = h( 'section', { class: 'cq-screen cq-playscreen' },
    h( 'div', { class: 'cq-topbar' },
      homeBtn,
      h( 'div', { class: 'cq-clock' }, playLabel, timerEl ),
      h( 'div', { class: 'cq-moves' }, movesEl, h( 'span', { text: 'moves' } ) )
    ),
    playSlot,
    hint,
    h( 'div', { class: 'cq-tools' }, undoBtn, newBtn )
  );

  let timerLoop = 0;

  function renderPlay() {

    const daily = game.mode === 'daily';

    playLabel.textContent = daily ? 'Daily  ·  ' + dateLabel( game.dailyDate ) : sizeName( game.size );
    playScreen.classList.toggle( 'is-daily', daily );
    movesEl.textContent = game.moves;
    timerEl.textContent = fmtClock( game.elapsed() );

    undoBtn.disabled = ! game.canUndo;
    newBtn.disabled = game.busy || game.state !== game.PLAY;
    newBtn.style.display = daily ? 'none' : '';

    hint.classList.toggle( 'is-on', game.state === game.PLAY && ! game.busy && ! game.started && ! game.prefs.tutorial );

    const ticking = game.state === game.PLAY;

    if ( ticking && ! timerLoop ) timerLoop = setInterval( () => { timerEl.textContent = fmtClock( game.elapsed() ); }, 100 );
    if ( ! ticking && timerLoop ) { clearInterval( timerLoop ); timerLoop = 0; }

  }

  function onNewGame() {

    if ( ! game.started ) return game.newGame();

    confirmDialog( {
      title: 'New puzzle?',
      body: 'Your progress on this cube will be lost.',
      ok: 'New puzzle',
      cancel: 'Keep playing',
    } ).then( yes => { if ( yes ) game.newGame(); } );

  }

  // ---- Screens + where the cube goes ------------------------------------------------------------------------------

  let lastState = - 1;

  function renderScreens() {

    const state = game.state;

    home.classList.toggle( 'is-active', state === game.HOME );
    playScreen.classList.toggle( 'is-active', state !== game.HOME );
    playScreen.classList.toggle( 'is-solved', state === game.SOLVED );
    playScreen.classList.toggle( 'is-busy', game.busy );

    if ( state === game.HOME ) { renderHome(); renderHud(); }

    renderPlay();

    if ( state !== game.SOLVED && rewardOpen ) dismissReward();

    if ( state !== lastState ) {

      const first = lastState === - 1;
      lastState = state;
      requestAnimationFrame( () => updateFocus( first ? 0 : 450 ) );

    }

  }

  // The cube is drawn on a full-screen canvas behind the UI and fitted into the empty "slot" of the screen.
  function updateFocus( duration = 0 ) {

    const slot = game.state === game.HOME ? homeSlot : playSlot;
    const rect = slot.getBoundingClientRect();
    let bottom = rect.bottom;

    // Lift the cube above the result card (unless that would leave it too little room, e.g. in landscape).
    // Uses the card's layout position, not its on-screen one, which is offset while it slides in.
    if ( rewardOpen ) {

      const cardTop = rewardEl.offsetParent.getBoundingClientRect().top + rewardEl.offsetTop - 6;
      if ( cardTop - rect.top > 200 ) bottom = Math.min( bottom, cardTop );

    }

    game.setFocus( rect.top, Math.max( rect.top + 80, bottom ), duration );

  }

  // ---- Sheets ------------------------------------------------------------------------------------------------------

  const backdrop = h( 'div', { class: 'cq-backdrop', on: { click: event => { if ( event.target === backdrop ) closeSheet(); } } } );
  let sheetName = null;

  function openSheet( name, content ) {

    backdrop.textContent = '';
    backdrop.appendChild( h( 'div', { class: 'cq-panel', role: 'dialog', 'aria-modal': 'true' },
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

  // Re-render the open sheet in place (keeps the scroll position).
  function refreshSheet( name, render ) {

    if ( sheetName !== name ) return;

    const scroll = backdrop.querySelector( '.cq-panel' ).scrollTop;
    openSheet( name, render() );
    backdrop.querySelector( '.cq-panel' ).scrollTop = scroll;

  }

  // Small yes/no dialog layered above everything. Resolves true / false.
  const confirmBackdrop = h( 'div', { class: 'cq-backdrop cq-backdrop--top' } );
  let answerConfirm = null;

  function confirmDialog( { title, body, ok, cancel, danger = false } ) {

    return new Promise( resolve => {

      const done = value => { answerConfirm = null; confirmBackdrop.classList.remove( 'is-open' ); resolve( value ); };

      answerConfirm = done;

      confirmBackdrop.textContent = '';
      confirmBackdrop.appendChild( h( 'div', { class: 'cq-panel cq-panel--dialog', role: 'alertdialog' },
        h( 'div', { class: 'cq-h', text: title } ),
        h( 'p', { class: 'cq-p', style: 'margin-bottom:18px', text: body } ),
        h( 'button', { class: 'cq-btn' + ( danger ? ' cq-btn--red' : '' ), text: ok, on: { click: () => done( true ) } } ),
        h( 'button', { class: 'cq-btn cq-btn--ghost', text: cancel, on: { click: () => done( false ) } } )
      ) );

      confirmBackdrop.classList.add( 'is-open' );

    } );

  }

  const segmented = ( options, active, pick ) => h( 'div', { class: 'cq-seg' },
    options.map( ( [ value, label ] ) => h( 'button', { class: value === active ? 'is-active' : '', text: label, on: { click: () => pick( value ) } } ) )
  );

  // ---- Profile sheet ---------------------------------------------------------------------------------------------------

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
      h( 'div', { class: 'cq-badge' + ( user ? '' : ' is-guest' ) }, user ? accountInitial( user ) : icon( 'person' ) ),
      h( 'div', null,
        h( 'div', { class: 'cq-who__name', text: user ? accountName( user ) : 'Guest' } ),
        h( 'div', { class: 'cq-small', text: user ? ( SYNC_TEXT[ App.sync ] || 'Signed in' ) : 'Playing without an account' } )
      )
    );

    const levelBlock = h( 'div', { class: 'cq-level' },
      h( 'div', { class: 'cq-level__row' }, h( 'b', { text: 'Level ' + level.level + '  ·  ' + level.title } ), h( 'span', { class: 'cq-small', text: level.xpIntoLevel + ' / ' + level.xpForNext + ' XP' } ) ),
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
      h( 'div', { class: 'cq-days' }, dayDots( 14, profile.daily, status.date ) )
    );

    const actions = [];

    if ( user ) {

      actions.push(
        h( 'button', { class: 'cq-btn cq-btn--ghost', text: 'Sign out', on: { click: onSignOut } } ),
        h( 'button', { class: 'cq-btn cq-btn--danger', text: 'Delete account', on: { click: onDeleteAccount } } )
      );

    } else if ( cloudReady ) {

      actions.push(
        h( 'p', { class: 'cq-p', style: 'margin-bottom:14px', html: 'Sign in to <b>keep your level and streak</b> safe and use them on any device. Your progress so far comes with you.' } ),
        h( 'button', { class: 'cq-btn', text: 'Sign in / Create account', on: { click: () => openAuth() } } )
      );

    } else {

      actions.push( h( 'p', { class: 'cq-banner cq-p', text: 'Your progress is saved on this device.' } ) );

    }

    return h( 'div', null, h( 'div', { class: 'cq-h', text: 'Profile' } ), identity, levelBlock, stats, week, actions );

  }

  const openProfile = () => openSheet( 'profile', renderProfile() );
  const refreshProfile = () => refreshSheet( 'profile', renderProfile );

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

  // ---- Sign-in sheet ------------------------------------------------------------------------------------------------------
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
    const codeText = h( 'p', { class: 'cq-p', style: 'margin-bottom:12px' } );
    const codePane = h( 'div', null, codeText, field( 'Verification code', code ), verifyBtn, resend, change );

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

      codeText.textContent = 'We sent a code to ' + phone.value.trim() + '.';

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
      phoneOk ? h( 'div', { class: 'cq-seg', style: 'margin-bottom:18px' }, tabEmail, tabPhone ) : null,
      emailPane, phonePane, codePane,
      msg,
      h( 'button', { class: 'cq-link', text: 'Continue as guest', on: { click: () => closeSheet() } } )
    );

    if ( ! ready ) buttons.forEach( b => { b.disabled = true; } );

    render();
    openSheet( 'auth', content );

  }

  // ---- Stats sheet -------------------------------------------------------------------------------------------------------------

  let statsSize = null;

  function renderStats() {

    const size = statsSize;
    const s = game.stats( size );
    const cell = ( value, label ) => h( 'div', { class: 'cq-stat' }, h( 'b', { text: value } ), h( 'span', { class: 'cq-small', text: label } ) );

    return h( 'div', null,
      h( 'div', { class: 'cq-h', text: 'Stats' } ),
      segmented( game.sizes.map( n => [ n, sizeName( n ) ] ), size, n => { statsSize = n; refreshSheet( 'stats', renderStats ); } ),
      h( 'div', { class: 'cq-stats', style: 'margin-top:16px' },
        cell( fmtTime( s.best ), 'Best time' ),
        cell( String( s.count ), 'Solves' ),
        cell( fmtTime( s.ao5 ), 'Average of 5' ),
        cell( fmtTime( s.ao12 ), 'Average of 12' )
      ),
      h( 'p', { class: 'cq-p', text: s.count ? 'Last solve: ' + fmtTime( s.last ) + '. Averages leave out your best and worst time.' : 'No ' + sizeName( size ) + ' solves yet. Your times will show up here.' } )
    );

  }

  function openStats() {

    statsSize = game.prefs.size;
    openSheet( 'stats', renderStats() );

  }

  // ---- Settings + licenses -------------------------------------------------------------------------------------------------------

  let appVersion = '';

  function renderSettings() {

    const prefs = game.prefs;

    const themes = Object.keys( game.themes ).map( key => {

      const theme = game.themes[ key ];
      const hex = n => '#' + ( '00000' + n.toString( 16 ) ).slice( - 6 );

      return h( 'button', { class: 'cq-theme' + ( prefs.theme === key ? ' is-active' : '' ), 'aria-label': theme.name, on: { click: () => { game.setPref( 'theme', key ); refreshSheet( 'settings', renderSettings ); } } },
        h( 'span', { class: 'cq-theme__swatch', style: 'background:' + hex( theme.body ) },
          [ 2, 4, 0, 5, 1, 3 ].map( face => h( 'i', { style: 'background:' + hex( theme.faces[ face ] ) } ) )
        ),
        h( 'span', { text: theme.name } )
      );

    } );

    return h( 'div', null,
      h( 'div', { class: 'cq-h', text: 'Settings' } ),
      h( 'div', { class: 'cq-label', text: 'Turn speed' } ),
      segmented( [ [ 'fast', 'Fast' ], [ 'normal', 'Normal' ], [ 'relaxed', 'Relaxed' ] ], prefs.speed, value => { game.setPref( 'speed', value ); refreshSheet( 'settings', renderSettings ); } ),
      h( 'div', { class: 'cq-label', text: 'Colors' } ),
      h( 'div', { class: 'cq-themes' }, themes ),
      h( 'div', { class: 'cq-label', text: 'How to play' } ),
      h( 'ul', { class: 'cq-howto' },
        h( 'li', { text: 'Swipe across the cube to turn a row or column.' } ),
        h( 'li', { text: 'Swipe outside the cube to rotate the whole cube.' } ),
        h( 'li', { text: 'Make every face a single color. The clock starts with your first turn.' } ),
        h( 'li', { text: 'Solve the daily challenge every day to grow your streak and earn bonus XP.' } )
      ),
      h( 'div', { class: 'cq-about' },
        h( 'span', { text: 'Cube Quest' + ( appVersion ? '  ' + appVersion : '' ) } ),
        h( 'button', { class: 'cq-link', text: 'Open-source licenses', on: { click: () => openSheet( 'licenses', renderLicenses() ) } } )
      )
    );

  }

  const openSettings = () => openSheet( 'settings', renderSettings() );

  const MIT = 'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.';

  function renderLicenses() {

    const item = ( name, notice ) => h( 'div', { class: 'cq-license' }, h( 'b', { text: name } ), h( 'span', { text: notice } ) );

    return h( 'div', null,
      h( 'div', { class: 'cq-h', text: 'Open-source licenses' } ),
      h( 'p', { class: 'cq-p', style: 'margin-bottom:14px', text: 'Cube Quest is built with these open-source projects. Thank you to their authors.' } ),
      item( 'three.js', 'Copyright © 2010-2018 three.js authors. MIT License.' ),
      item( 'Capacitor', 'Copyright (c) 2017-present Drifty Co. MIT License.' ),
      item( 'Capacitor App, Splash Screen', 'Copyright 2020-present Ionic. MIT License.' ),
      item( 'Capacitor Firebase', 'Copyright 2022 Robin Genz. Apache License 2.0.' ),
      item( 'Firebase SDKs', 'Copyright Google LLC. Apache License 2.0.' ),
      item( 'Material Design icons', 'Copyright Google LLC. Apache License 2.0.' ),
      h( 'div', { class: 'cq-label', text: 'MIT License' } ),
      h( 'p', { class: 'cq-legal', text: MIT } ),
      h( 'div', { class: 'cq-label', text: 'Apache License 2.0' } ),
      h( 'p', { class: 'cq-legal', text: 'Licensed under the Apache License, Version 2.0. You may obtain a copy of the License at https://www.apache.org/licenses/LICENSE-2.0. Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.' } )
    );

  }

  // ---- Result card (after a solve) ------------------------------------------------------------------------------------------------

  const rewardEl = h( 'div', { class: 'cq-reward', role: 'dialog' } );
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
      h( 'div', { class: 'cq-reward__head' }, reward.isDaily ? 'Daily complete' : sizeName( info.size ) + ' solved', info.best ? h( 'span', { class: 'cq-tag', text: 'New best' } ) : null ),
      h( 'div', { class: 'cq-reward__time' }, fmtClock( info.time ), h( 'span', { text: info.moves + ( info.moves === 1 ? ' move' : ' moves' ) } ) ),
      h( 'div', { class: 'cq-reward__xp' }, h( 'span', { text: 'XP earned' } ), h( 'b', { text: '+' + reward.gained } ) ),
      h( 'div', { class: 'cq-reward__lines' }, lines ),
      h( 'div', { class: 'cq-bar' }, fill ),
      h( 'div', { class: 'cq-level__row' }, h( 'span', { text: 'Level ' + reward.after.level + '  ·  ' + reward.after.title } ), xpText ),
      levelup,
    ];

    if ( reward.isDaily ) {

      rows.push(
        h( 'div', { class: 'cq-streakrow' }, icon( 'flame' ), h( 'span', { text: reward.streak + ' day streak' + ( reward.streak > 1 ? '!' : '' ) } ) ),
        h( 'div', { class: 'cq-days' }, dayDots( 7, App.profile.daily, App.today() ) )
      );

      if ( guest && cloudReady ) {

        rows.push( h( 'button', { class: 'cq-nudge', text: 'Create an account to keep this streak safe, even if you change phones.', on: { click: () => { dismissReward(); game.goHome(); openAuth(); } } } ) );

      }

      rows.push( h( 'button', { class: 'cq-btn', text: 'Done', on: { click: () => { dismissReward(); game.goHome(); } } } ) );

    } else {

      rows.push( h( 'div', { class: 'cq-row' },
        h( 'button', { class: 'cq-btn cq-btn--ghost', text: 'Home', on: { click: () => { dismissReward(); game.goHome(); } } } ),
        h( 'button', { class: 'cq-btn', text: 'Play again', on: { click: () => { dismissReward(); game.newGame(); } } } )
      ) );

    }

    rewardEl.textContent = '';
    rows.forEach( row => rewardEl.appendChild( row ) );

    rewardOpen = true;
    rewardEl.classList.add( 'is-open' );
    requestAnimationFrame( () => updateFocus( 450 ) );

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

    }, 300 );

  }

  function dismissReward() {

    rewardOpen = false;
    rewardToken ++;
    rewardEl.classList.remove( 'is-open' );

  }

  // The card grows when "Level up" appears: keep the cube above it.
  if ( window.ResizeObserver ) new ResizeObserver( () => { if ( rewardOpen ) updateFocus( 300 ); } ).observe( rewardEl );

  App.on( 'solved', result => {

    // After the cube's celebration spin.
    setTimeout( () => { if ( game.state === game.SOLVED ) showReward( result ); }, 1200 );

  } );

  // Android back button: close the topmost dialog / sheet / result card before the game handles it.
  window.CQUI = {

    back() {

      if ( answerConfirm ) { answerConfirm( false ); return true; }
      if ( sheetName !== null ) { closeSheet(); return true; }
      if ( rewardOpen ) { dismissReward(); game.goHome(); return true; }

      return false;

    },

  };

  // ---- Wiring -----------------------------------------------------------------------------------------------------------------------

  root.append( h( 'div', { class: 'cq-safe' }, home, playScreen, rewardEl, toastEl ), backdrop, confirmBackdrop );

  game.on( 'state', renderScreens );
  game.on( 'move', renderPlay );
  game.on( 'change', () => { renderHome(); refreshSheet( 'settings', renderSettings ); } );
  game.on( 'resize', () => updateFocus( 0 ) );

  App.on( 'profile', () => { renderHud(); refreshProfile(); } );
  App.on( 'account', refreshProfile );
  App.on( 'sync', refreshProfile );

  renderScreens();

  // Daily countdown + the date changing while the app is open.
  let lastDate = App.today();

  setInterval( () => {

    if ( App.today() !== lastDate ) { lastDate = App.today(); App.refresh(); }
    if ( game.state === game.HOME ) renderHud();

  }, 30000 );

  const AppPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;

  if ( AppPlugin && AppPlugin.getInfo && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ) {

    AppPlugin.getInfo().then( info => { appVersion = info.version + ' (' + info.build + ')'; } ).catch( () => {} );

  }

} )();
