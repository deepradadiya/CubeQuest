// Cube Quest game controller: screens (home / playing / solved), touch controls, timer, saved games,
// undo, stats and settings. The rest of the app uses it through window.game (API at the bottom).
//
// Touch controls
//  - Drag across the cube: the row / column under your finger follows it, and snaps to the nearest quarter
//    turn when you let go (a quick flick carries it one more).
//  - Drag outside the cube: rotates the whole cube (sideways = around the vertical axis; up/down on the left
//    or right half = around the axis facing that half). Rotating the whole cube is not counted as a move.
( () => {

  'use strict';

  const C = window.CQCube;
  const View = window.CQView;
  const container = document.getElementById( 'stage' );

  if ( ! C || ! View || ! container ) return;

  const HOME = 0;
  const PLAY = 1;
  const SOLVED = 2;

  const SPEEDS = { fast: 105, normal: 165, relaxed: 250 };   // ms for a quarter turn when a layer snaps
  const KEY = { prefs: 'cq_prefs_v1', games: 'cq_games_v1', stats: 'cq_stats_v1' };
  const HISTORY_MAX = 1000;
  const QUARTER = Math.PI / 2;
  const mod4 = n => ( ( n % 4 ) + 4 ) % 4;

  const store = {
    load( key ) {

      try { const value = JSON.parse( localStorage.getItem( key ) ); return value && typeof value === 'object' ? value : {}; }
      catch ( e ) { return {}; }

    },
    save( key, value ) { try { localStorage.setItem( key, JSON.stringify( value ) ); } catch ( e ) { /* storage full / private mode */ } },
  };

  // ---- Persistent data ---------------------------------------------------------------------------------

  const prefs = Object.assign( { size: 3, speed: 'normal', theme: 'classic', tutorial: false }, store.load( KEY.prefs ) );

  if ( C.SIZES.indexOf( prefs.size ) === - 1 ) prefs.size = 3;
  if ( ! SPEEDS[ prefs.speed ] ) prefs.speed = 'normal';
  if ( ! View.THEMES[ prefs.theme ] ) prefs.theme = 'classic';

  const games = store.load( KEY.games );               // { free: { "3": slot, ... }, daily: slot | null }
  if ( ! games.free || typeof games.free !== 'object' ) games.free = {};
  if ( ! games.daily || typeof games.daily !== 'object' ) games.daily = null;

  const stats = store.load( KEY.stats );                // { "3": { count, best, times: [ last 12 ] } }

  const savePrefs = () => store.save( KEY.prefs, prefs );
  const saveGames = () => store.save( KEY.games, games );

  // ---- Sessions ------------------------------------------------------------------------------------------
  // A session is the cube on screen and its game: { kind: 'free' | 'daily', size, date, cube, orientation,
  // moves, elapsed, started, history, fresh }. A fresh session is a solved cube that hasn't been scrambled yet.

  const validMove = m => Array.isArray( m ) && m.length === 3 && m.every( Number.isInteger ) && m[ 0 ] >= 0 && m[ 0 ] <= 2;

  function fromSlot( kind, slot ) {

    if ( ! slot || typeof slot !== 'object' ) return null;

    const cube = C.restore( slot.size, slot.state );
    if ( ! cube || cube.isSolved() ) return null;

    const orientation = Number.isInteger( slot.orientation ) && slot.orientation >= 0 && slot.orientation < 24 ? slot.orientation : 0;
    const layers = C.layers( slot.size );

    return {
      kind,
      size: slot.size,
      date: kind === 'daily' ? String( slot.date ) : null,
      cube,
      orientation,
      moves: Math.max( 0, Math.floor( + slot.moves || 0 ) ),
      elapsed: Math.max( 0, + slot.elapsed || 0 ),
      started: !! slot.started,
      history: ( Array.isArray( slot.history ) ? slot.history : [] )
        .filter( m => validMove( m ) && layers.indexOf( m[ 1 ] ) !== - 1 )
        .map( m => ( { a: m[ 0 ], l: m[ 1 ], t: mod4( m[ 2 ] ) } ) ),
      fresh: false,
    };

  }

  const freshSession = ( size, kind = 'free', date = null ) => ( {
    kind, size, date, cube: C.create( size ), orientation: 0, moves: 0, elapsed: 0, started: false, history: [], fresh: true,
  } );

  const freeSession = size => fromSlot( 'free', games.free[ size ] ) || freshSession( size );

  function toSlot( s ) {

    return {
      size: s.size,
      date: s.date,
      state: s.cube.serialize(),
      orientation: s.orientation,
      moves: s.moves,
      elapsed: Math.round( elapsedOf( s ) ),
      started: s.started,
      history: s.history.slice( - HISTORY_MAX ).map( m => [ m.a, m.l, m.t ] ),
    };

  }

  function saveSession( s = current ) {

    if ( s.fresh ) return;

    if ( s.kind === 'daily' ) games.daily = toSlot( s );
    else games.free[ s.size ] = toSlot( s );

    saveGames();

  }

  function dropSession( s ) {

    if ( s.kind === 'daily' ) games.daily = null;
    else delete games.free[ s.size ];

    saveGames();

  }

  // ---- State -----------------------------------------------------------------------------------------------

  let view;

  try { view = new View( container ); }
  catch ( e ) { console.error( 'WebGL is not available', e ); return; }

  view.setTheme( prefs.theme );

  let current = freeSession( prefs.size );
  let state = HOME;
  let busy = false;              // scrambling or celebrating: no input
  let paused = false;            // app in the background
  let runningSince = 0;          // performance.now() when the clock last started; 0 = stopped
  let drag = { id: null };

  const listeners = {};
  const emit = ( name, data ) => ( listeners[ name ] || [] ).forEach( cb => { try { cb( data ); } catch ( e ) { console.error( e ); } } );

  const speed = () => SPEEDS[ prefs.speed ];

  function elapsedOf( s ) {

    return s.elapsed + ( s === current && runningSince ? performance.now() - runningSince : 0 );

  }

  function startClock() {

    if ( ! runningSince && current.started && state === PLAY && ! paused ) runningSince = performance.now();

  }

  function stopClock() {

    if ( ! runningSince ) return;
    current.elapsed += performance.now() - runningSince;
    runningSince = 0;

  }

  function setState( next ) {

    state = next;

    if ( next === PLAY ) startClock();
    else stopClock();

    updateIdle();
    emit( 'state' );

  }

  // Show a session's cube. Animations of the previous cube are completed first (exact end states).
  function show( session, pop ) {

    endDrag();
    view.finishAll();

    current = session;
    view.build( session.cube );
    view.setOrientation( session.orientation );

    if ( pop ) {

      const stage = view.stage;
      view.animate( { duration: 320, ease: View.ease.out, update: k => { stage.scale.setScalar( 0.82 + 0.18 * k ); view.invalidate(); } } );

    }

  }

  // ---- Idle sway on the home screen, celebration ------------------------------------------------------------

  let swayStart = 0;

  function sway( time ) {

    if ( ! swayStart ) swayStart = time;

    const t = time - swayStart;
    const amount = Math.min( 1, t / 900 );

    view.stage.rotation.y = Math.sin( t / 2600 ) * 0.34 * amount;
    view.stage.rotation.x = Math.sin( t / 3900 ) * 0.05 * amount;

  }

  function updateIdle() {

    const swaying = state === HOME && ! paused;

    if ( swaying && ! view.idle ) { swayStart = 0; view.idle = sway; view.wake(); }

    if ( ! swaying && view.idle ) {

      view.idle = null;

      const stage = view.stage;
      const y = stage.rotation.y;
      const x = stage.rotation.x;

      view.animate( { duration: 380, ease: View.ease.inOut, update: k => { stage.rotation.y = y * ( 1 - k ); stage.rotation.x = x * ( 1 - k ); view.invalidate(); } } );

    }

  }

  function celebrate( done ) {

    const stage = view.stage;

    view.animate( {
      duration: 1150,
      ease: View.ease.inOut,
      update: k => {

        stage.rotation.y = k * Math.PI * 2;
        stage.scale.setScalar( 1 + Math.sin( k * Math.PI ) * 0.08 );
        view.invalidate();

      },
      done: () => { stage.rotation.y = 0; stage.scale.setScalar( 1 ); done(); },
    } );

  }

  // ---- Moves --------------------------------------------------------------------------------------------------

  // Animate one model move; the model is updated when the animation ends (or is finished early).
  function animateMove( move, duration, done, easing = View.ease.out ) {

    const session = current;
    const ids = session.cube.layer( move.a, move.l );
    const angle = ( move.t === 3 ? - 1 : move.t ) * QUARTER;

    view.beginTurn( move.a, ids );
    view.animate( {
      duration: duration * ( move.t === 2 ? 1.5 : 1 ),
      ease: easing,
      update: k => view.setTurn( angle * k ),
      done: () => {

        view.endTurnVisual();
        session.cube.turn( move );
        view.sync( session.cube, ids );
        if ( done ) done();

      },
    } );

  }

  // Plays a list of moves one after another. Callbacks (not promises) so finishAll() completes it synchronously.
  function runMoves( moves, perMove, done ) {

    let i = 0;

    const next = () => {

      if ( i >= moves.length ) return done();
      animateMove( moves[ i ++ ], perMove, next, View.ease.inOut );

    };

    next();

  }

  function scrambleCurrent( moves ) {

    const session = current;

    busy = true;
    emit( 'state' );

    runMoves( moves, Math.max( 28, Math.min( 90, 2200 / moves.length ) ), () => {

      session.fresh = false;
      busy = false;
      saveSession( session );
      emit( 'state' );

    } );

  }

  function userMoved( move ) {

    const s = current;

    if ( ! s.started ) {

      s.started = true;
      startClock();

      if ( ! prefs.tutorial ) { prefs.tutorial = true; savePrefs(); }

    }

    s.moves ++;
    s.history.push( move );
    if ( s.history.length > HISTORY_MAX ) s.history.shift();

    if ( s.cube.isSolved() ) return solved();

    saveSession();
    emit( 'move' );

  }

  function solved() {

    stopClock();

    const s = current;
    const time = Math.round( s.elapsed );
    const record = stats[ s.size ] && typeof stats[ s.size ] === 'object' ? stats[ s.size ] : { count: 0, best: null, times: [] };
    const best = typeof record.best === 'number' && time < record.best;

    record.count = ( record.count | 0 ) + 1;
    record.best = typeof record.best === 'number' ? Math.min( record.best, time ) : time;
    record.times = ( Array.isArray( record.times ) ? record.times : [] ).concat( time ).slice( - 12 );
    stats[ s.size ] = record;
    store.save( KEY.stats, stats );

    dropSession( s );
    s.fresh = true;

    busy = true;
    setState( SOLVED );

    celebrate( () => { busy = false; emit( 'state' ); } );

    const info = { mode: s.kind, date: s.date, size: s.size, time, best, moves: s.moves };

    if ( typeof game.onSolved === 'function' ) {

      try { game.onSolved( info ); } catch ( e ) { console.error( e ); }

    }

    emit( 'solved', info );

  }

  // ---- Touch controls ---------------------------------------------------------------------------------------------

  const canvas = view.canvas;

  canvas.style.touchAction = 'none';

  function point( event ) {

    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };

  }

  function onDown( event ) {

    if ( drag.id !== null || state !== PLAY || busy || paused ) return;

    view.finishAll();                         // a layer still snapping into place: finish it now
    if ( state !== PLAY || busy ) return;     // ...that may just have solved the cube

    const p = point( event );

    drag = { id: event.pointerId, x0: p.x, y0: p.y, hit: view.pick( p.x, p.y ), mode: null, angle: 0, samples: [ { t: performance.now(), a: 0 } ] };

    try { canvas.setPointerCapture( event.pointerId ); } catch ( e ) { /* not supported */ }

  }

  // Decide what this drag turns, once the finger has moved far enough to know the direction.
  function decide( dx, dy ) {

    const hit = drag.hit;

    if ( hit ) {

      const P = hit.point;
      const comps = [ P.x, P.y, P.z ];
      let normal = 0;

      for ( let k = 1; k < 3; k ++ ) if ( Math.abs( comps[ k ] ) > Math.abs( comps[ normal ] ) ) normal = k;

      // Of the two directions along the touched face, take the one closest to the drag (on screen).
      const base = view.toScreen( P );
      const length = Math.hypot( dx, dy );
      let best = null;

      [ 0, 1, 2 ].filter( k => k !== normal ).forEach( axis => {

        const moved = P.clone();
        moved.setComponent( axis, comps[ axis ] + 0.5 );

        const s = view.toScreen( moved );
        const vx = s.x - base.x;
        const vy = s.y - base.y;
        const px = Math.hypot( vx, vy );

        if ( px < 0.5 ) return;

        const dir = { x: vx / px, y: vy / px };
        const cos = ( dx * dir.x + dy * dir.y ) / length;

        if ( ! best || Math.abs( cos ) > Math.abs( best.cos ) ) best = { axis, dir, ppu: px / 0.5, cos };

      } );

      if ( ! best ) return false;

      // The layer turns about the remaining axis. A turn of +angle about it moves the touched point along
      // (axis x P), whose component along the drag direction is `k` cube units per radian.
      const axis = 3 - normal - best.axis;
      const k = View.AXES[ axis ].clone().cross( P ).getComponent( best.axis );
      const layer = current.cube.pieces[ hit.id ].pos[ axis ];

      Object.assign( drag, { mode: 'turn', axis, layer, dir: best.dir, ppu: best.ppu, k } );
      view.beginTurn( axis, current.cube.layer( axis, layer ) );

      return true;

    }

    // Outside the cube: rotate the whole cube.
    const centre = view.center();

    if ( Math.abs( dx ) > Math.abs( dy ) ) Object.assign( drag, { axis: 1, sx: 1, sy: 0 } );
    else if ( drag.x0 < centre.x ) Object.assign( drag, { axis: 0, sx: 0, sy: 1 } );
    else Object.assign( drag, { axis: 2, sx: 0, sy: - 1 } );

    drag.mode = 'spin';
    return true;

  }

  function onMove( event ) {

    if ( event.pointerId !== drag.id ) return;

    const p = point( event );
    const dx = p.x - drag.x0;
    const dy = p.y - drag.y0;

    if ( ! drag.mode ) {

      if ( Math.hypot( dx, dy ) < 8 ) return;
      if ( ! decide( dx, dy ) ) { drag = { id: null }; return; }

    }

    if ( drag.mode === 'turn' ) {

      drag.angle = ( dx * drag.dir.x + dy * drag.dir.y ) / drag.ppu / drag.k;
      view.setTurn( drag.angle );

    } else {

      drag.angle = ( dx * drag.sx + dy * drag.sy ) / ( view.radiusPx * 0.75 );
      view.setSpin( drag.axis, drag.angle );

    }

    const now = performance.now();

    drag.samples.push( { t: now, a: drag.angle } );
    while ( drag.samples.length > 2 && now - drag.samples[ 0 ].t > 90 ) drag.samples.shift();

  }

  // Finger lifted (or the drag was interrupted): snap to the nearest quarter turn.
  function endDrag() {

    const d = drag;

    drag = { id: null };

    if ( d.id === null || ! d.mode ) return;

    const first = d.samples[ 0 ];
    const last = d.samples[ d.samples.length - 1 ];
    const velocity = first && last && last.t > first.t ? ( last.a - first.a ) / ( last.t - first.t ) : 0;   // rad / ms

    // Snap to the nearest quarter turn. A quick flick only helps a short swipe complete its first quarter;
    // it never adds an extra turn the finger didn't make.
    let quarters = Math.round( d.angle / QUARTER );
    const flick = velocity * 120 / QUARTER;

    if ( quarters === 0 && Math.abs( d.angle ) > 0.1 * QUARTER && Math.abs( flick ) > 0.3 && flick * d.angle > 0 ) quarters = Math.sign( d.angle );

    quarters = Math.max( - 2, Math.min( 2, quarters ) );

    const target = quarters * QUARTER;
    const duration = speed() * Math.max( 0.35, Math.min( 1.4, Math.abs( target - d.angle ) / QUARTER ) );
    const session = current;

    if ( d.mode === 'turn' ) {

      const ids = view.turning ? view.turning.ids : [];

      view.animate( {
        duration,
        update: k => view.setTurn( d.angle + ( target - d.angle ) * k ),
        done: () => {

          view.endTurnVisual();

          const turns = mod4( quarters );

          if ( ! turns ) return view.sync( session.cube, ids );

          const move = { a: d.axis, l: d.layer, t: turns };

          session.cube.turn( move );
          view.sync( session.cube, ids );
          if ( session === current ) userMoved( move );

        },
      } );

    } else {

      view.animate( {
        duration,
        update: k => view.setSpin( d.axis, d.angle + ( target - d.angle ) * k ),
        done: () => {

          session.orientation = C.turnRotation( session.orientation, d.axis, quarters );
          if ( session === current ) { view.setOrientation( session.orientation ); saveSession(); }

        },
      } );

    }

  }

  function onUp( event ) {

    if ( event.pointerId !== drag.id ) return;

    if ( event.type === 'pointerup' ) onMove( event );      // the finger's final position (a cancel has none)
    endDrag();

  }

  canvas.addEventListener( 'pointerdown', onDown );
  window.addEventListener( 'pointermove', onMove );
  window.addEventListener( 'pointerup', onUp );
  window.addEventListener( 'pointercancel', onUp );

  // No page scrolling / zooming / long-press menus on the playfield.
  container.addEventListener( 'touchmove', event => event.preventDefault(), { passive: false } );
  container.addEventListener( 'contextmenu', event => event.preventDefault() );

  // ---- Layout -------------------------------------------------------------------------------------------------------

  const onResize = () => { view.resize(); emit( 'resize' ); };

  if ( window.ResizeObserver ) new ResizeObserver( onResize ).observe( container );
  else window.addEventListener( 'resize', onResize );

  // ---- Public API --------------------------------------------------------------------------------------------------------

  const game = {

    HOME, PLAY, SOLVED,
    sizes: C.SIZES.slice(),
    speeds: Object.keys( SPEEDS ),
    themes: View.THEMES,
    view,

    get state() { return state; },
    get busy() { return busy; },
    get mode() { return current.kind; },
    get dailyDate() { return current.kind === 'daily' ? current.date : null; },
    get size() { return current.size; },
    get moves() { return current.moves; },
    get started() { return current.started; },
    get canUndo() { return state === PLAY && ! busy && current.history.length > 0; },
    get prefs() { return Object.assign( {}, prefs ); },

    elapsed: () => Math.round( elapsedOf( current ) ),

    onSolved: null,

    on( name, cb ) { ( listeners[ name ] = listeners[ name ] || [] ).push( cb ); },

    // A free game in progress for a size: { moves, elapsed } or null.
    savedGame( size ) {

      if ( current.kind === 'free' && current.size === size && ! current.fresh ) return { moves: current.moves, elapsed: game.elapsed() };

      const slot = games.free[ size ];
      return slot && fromSlot( 'free', slot ) ? { moves: Math.max( 0, slot.moves | 0 ), elapsed: Math.max( 0, + slot.elapsed || 0 ) } : null;

    },

    hasDaily: date => !! ( games.daily && games.daily.date === date && fromSlot( 'daily', games.daily ) ),

    // Drop a saved daily from another day (unless it is on screen right now).
    discardDaily( keepDate ) {

      if ( ! games.daily || games.daily.date === keepDate ) return;
      if ( current.kind === 'daily' && state !== HOME ) return;

      games.daily = null;
      saveGames();

    },

    selectSize( size ) {

      if ( state !== HOME || busy || C.SIZES.indexOf( size ) === - 1 || size === prefs.size ) return;

      saveSession();
      prefs.size = size;
      savePrefs();
      show( freeSession( size ), true );
      emit( 'change' );

    },

    // Home "Play": continue the saved game for the selected size, or scramble a new one.
    play() {

      if ( state !== HOME || busy ) return;

      if ( current.kind !== 'free' || current.size !== prefs.size ) show( freeSession( prefs.size ) );

      if ( current.fresh ) game.newGame();
      else setState( PLAY );

    },

    // A brand new scramble of the current size (free play).
    newGame() {

      if ( busy ) return;

      endDrag();
      view.finishAll();
      stopClock();

      const size = current.kind === 'free' ? current.size : prefs.size;

      delete games.free[ size ];
      saveGames();

      show( freshSession( size ) );
      setState( PLAY );
      scrambleCurrent( C.scramble( size ) );

    },

    // The daily challenge (always 3x3): continue it, or start it with the given scramble.
    startDaily( date, notation ) {

      if ( busy ) return false;

      let moves;

      try { moves = C.parse( notation, 3 ); } catch ( e ) { console.error( e ); return false; }

      endDrag();
      view.finishAll();
      stopClock();
      saveSession();

      const saved = games.daily && games.daily.date === date ? fromSlot( 'daily', games.daily ) : null;

      if ( saved ) {

        show( saved );
        setState( PLAY );
        return true;

      }

      show( freshSession( 3, 'daily', date ) );
      setState( PLAY );
      scrambleCurrent( moves );

      return true;

    },

    goHome() {

      if ( state === HOME ) return;

      endDrag();
      view.finishAll();          // completes a scramble, a snapping layer or the celebration
      stopClock();
      saveSession();

      if ( current.kind !== 'free' || current.size !== prefs.size ) show( freeSession( prefs.size ) );

      setState( HOME );

    },

    // Android back: returns true if it was handled.
    back() {

      if ( state === HOME ) return false;
      game.goHome();
      return true;

    },

    undo() {

      if ( state !== PLAY || busy ) return;

      endDrag();
      view.finishAll();
      if ( state !== PLAY || busy ) return;

      const move = current.history.pop();
      if ( ! move ) return;

      current.moves = Math.max( 0, current.moves - 1 );

      const session = current;

      animateMove( C.invert( move ), speed(), () => {

        if ( session !== current ) return;
        if ( session.cube.isSolved() ) return solved();
        saveSession();
        emit( 'move' );

      } );

      emit( 'move' );

    },

    pause() {

      if ( paused ) return;

      paused = true;
      endDrag();
      view.finishAll();
      stopClock();
      saveSession();
      updateIdle();

    },

    resume() {

      if ( ! paused ) return;

      paused = false;
      startClock();
      updateIdle();

    },

    stats( size ) {

      const record = stats[ size ] || {};
      const times = Array.isArray( record.times ) ? record.times : [];

      // WCA style average: drop the best and worst of the last n, average the rest.
      const average = n => {

        if ( times.length < n ) return null;
        const last = times.slice( - n ).sort( ( a, b ) => a - b ).slice( 1, - 1 );
        return Math.round( last.reduce( ( a, b ) => a + b, 0 ) / last.length );

      };

      return {
        count: record.count | 0,
        best: typeof record.best === 'number' ? record.best : null,
        last: times.length ? times[ times.length - 1 ] : null,
        ao5: average( 5 ),
        ao12: average( 12 ),
      };

    },

    setPref( key, value ) {

      if ( key === 'speed' && SPEEDS[ value ] ) prefs.speed = value;
      else if ( key === 'theme' && View.THEMES[ value ] ) { prefs.theme = value; view.setTheme( value ); }
      else return;

      savePrefs();
      emit( 'change' );

    },

    setFocus( top, bottom, duration ) { view.setFocus( top, bottom, duration ); },

  };

  view.build( current.cube );
  view.setOrientation( current.orientation );
  updateIdle();

  window.game = game;

} )();
