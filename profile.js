// Player profile: XP / levels, daily challenge and streaks.
// Pure logic + localStorage persistence, no DOM and no Firebase, so it runs (and is tested) in Node.
( function ( root ) {

  'use strict';

  // ---- Rules ---------------------------------------------------------------------------------

  const SOLVE_XP = { 2: 10, 3: 25, 4: 60, 5: 120 };   // free-play solve, by cube size
  const DAILY_XP = 100;                                // completing the daily challenge
  const STREAK_BONUS_PER_DAY = 10;                     // extra XP for each streak day after the first...
  const STREAK_BONUS_MAX_DAYS = 10;                    // ...counted up to a 10 day streak (so +90 max)

  const DAILY_SIZE = 3;                                // the daily is always a 3x3
  const DAILY_LENGTH = 25;                             // scramble moves

  const TITLES = [ [ 1, 'Novice' ], [ 5, 'Twister' ], [ 10, 'Cuber' ], [ 15, 'Speedcuber' ], [ 25, 'Master' ], [ 40, 'Legend' ] ];

  // ---- Levels --------------------------------------------------------------------------------
  // Level L is reached at 50 * (L - 1) * L total XP:  L2 = 100, L3 = 300, L4 = 600, L5 = 1000 ...

  const xpForLevel = level => 50 * ( level - 1 ) * level;

  function levelForXp( xp ) {

    xp = Math.max( 0, Math.floor( xp || 0 ) );

    let level = Math.max( 1, Math.floor( ( 1 + Math.sqrt( 1 + ( 4 * xp ) / 50 ) ) / 2 ) );

    while ( xpForLevel( level + 1 ) <= xp ) level ++;
    while ( level > 1 && xpForLevel( level ) > xp ) level --;

    return level;

  }

  function titleForLevel( level ) {

    let title = TITLES[ 0 ][ 1 ];
    TITLES.forEach( ( [ from, name ] ) => { if ( level >= from ) title = name; } );
    return title;

  }

  function levelInfo( xp ) {

    xp = Math.max( 0, Math.floor( xp || 0 ) );

    const level = levelForXp( xp );
    const start = xpForLevel( level );
    const next = xpForLevel( level + 1 );

    return {
      level,
      title: titleForLevel( level ),
      xp,
      xpIntoLevel: xp - start,
      xpForNext: next - start,
      progress: ( xp - start ) / ( next - start ),
    };

  }

  // ---- Dates (local calendar days, "YYYY-MM-DD") -----------------------------------------------

  const pad = n => ( n < 10 ? '0' : '' ) + n;

  const dateKey = ( date = new Date() ) =>
    date.getFullYear() + '-' + pad( date.getMonth() + 1 ) + '-' + pad( date.getDate() );

  function addDays( key, days ) {

    const [ y, m, d ] = key.split( '-' ).map( Number );
    return dateKey( new Date( y, m - 1, d + days ) );   // Date() normalises overflow and is DST-safe

  }

  const isDateKey = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test( value );

  // ---- Daily challenge scramble ---------------------------------------------------------------
  // Same date -> same scramble on every device, with no server involved.

  function hashString( text ) {

    let h = 2166136261;

    for ( let i = 0; i < text.length; i ++ ) {

      h ^= text.charCodeAt( i );
      h = Math.imul( h, 16777619 ) >>> 0;

    }

    return h >>> 0;

  }

  function mulberry32( seed ) {

    return () => {

      seed = ( seed + 0x6D2B79F5 ) | 0;
      let t = Math.imul( seed ^ ( seed >>> 15 ), 1 | seed );
      t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
      return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

    };

  }

  function dailyScramble( key ) {

    const random = mulberry32( hashString( 'cubequest-daily-' + key ) );
    const faces = 'UDLRFB';
    const modifiers = [ '', '\'', '2' ];
    const moves = [];

    // Same constraints as the game's own scrambler: never turn the same face as either of the previous two moves.
    while ( moves.length < DAILY_LENGTH ) {

      const move = faces[ Math.floor( random() * faces.length ) ] + modifiers[ Math.floor( random() * 3 ) ];
      const n = moves.length;

      if ( n > 0 && move[ 0 ] === moves[ n - 1 ][ 0 ] ) continue;
      if ( n > 1 && move[ 0 ] === moves[ n - 2 ][ 0 ] ) continue;

      moves.push( move );

    }

    return moves.join( ' ' );

  }

  // ---- Streaks --------------------------------------------------------------------------------

  // Consecutive completed days ending today, or ending yesterday if today is not done yet
  // (the streak is still alive until the end of today).
  function currentStreak( daily, today ) {

    let day = daily[ today ] !== undefined ? today : addDays( today, - 1 );
    let streak = 0;

    while ( daily[ day ] !== undefined ) {

      streak ++;
      day = addDays( day, - 1 );

    }

    return streak;

  }

  function longestStreak( daily ) {

    const days = Object.keys( daily ).sort();
    let best = 0, run = 0, previous = null;

    days.forEach( day => {

      run = ( previous !== null && addDays( previous, 1 ) === day ) ? run + 1 : 1;
      best = Math.max( best, run );
      previous = day;

    } );

    return best;

  }

  // ---- Profile --------------------------------------------------------------------------------

  const emptyProfile = () => ( { v: 1, xp: 0, solves: 0, bestStreak: 0, daily: {}, updatedAt: 0 } );

  // Accept anything (corrupt storage, cloud data) and return a safe profile.
  function sanitize( raw ) {

    const profile = emptyProfile();

    if ( ! raw || typeof raw !== 'object' ) return profile;

    const num = value => ( Number.isFinite( value ) && value > 0 ) ? Math.floor( value ) : 0;

    profile.xp = num( raw.xp );
    profile.solves = num( raw.solves );
    profile.updatedAt = num( raw.updatedAt );

    if ( raw.daily && typeof raw.daily === 'object' ) {

      Object.keys( raw.daily ).forEach( key => {

        const ms = raw.daily[ key ];
        if ( isDateKey( key ) && Number.isFinite( ms ) && ms >= 0 ) profile.daily[ key ] = Math.floor( ms );

      } );

    }

    profile.bestStreak = Math.max( num( raw.bestStreak ), longestStreak( profile.daily ) );

    return profile;

  }

  /**
   * Apply a finished solve. Returns { profile, reward } and never mutates the input.
   * solve = { mode: 'free' | 'daily', size, ms, date, today }
   */
  function recordSolve( input, solve ) {

    const profile = sanitize( input );
    const today = solve.today;
    const before = levelInfo( profile.xp );

    // A daily counts once, for the day its puzzle belongs to. Finishing after midnight still counts for
    // yesterday's puzzle (otherwise starting at 23:58 would cost you the streak); older ones don't.
    const date = solve.date;
    const isDaily = solve.mode === 'daily' && isDateKey( date )
      && ( date === today || date === addDays( today, - 1 ) )
      && profile.daily[ date ] === undefined;
    const breakdown = [];

    profile.solves ++;

    if ( isDaily ) {

      profile.daily[ date ] = Math.max( 0, Math.floor( solve.ms || 0 ) );

      const streak = currentStreak( profile.daily, today );
      const bonus = STREAK_BONUS_PER_DAY * ( Math.min( streak, STREAK_BONUS_MAX_DAYS ) - 1 );

      breakdown.push( { label: 'Daily challenge', xp: DAILY_XP } );
      if ( bonus > 0 ) breakdown.push( { label: streak + ' day streak', xp: bonus } );

    } else {

      breakdown.push( { label: solve.size + 'x' + solve.size + ' solve', xp: SOLVE_XP[ solve.size ] || SOLVE_XP[ 3 ] } );

    }

    const gained = breakdown.reduce( ( sum, item ) => sum + item.xp, 0 );

    profile.xp += gained;
    profile.bestStreak = Math.max( profile.bestStreak, longestStreak( profile.daily ) );
    profile.updatedAt = Date.now();

    const after = levelInfo( profile.xp );

    return {
      profile,
      reward: {
        isDaily,
        gained,
        breakdown,
        streak: currentStreak( profile.daily, today ),
        before,
        after,
        leveledUp: after.level > before.level,
      },
    };

  }

  /**
   * Combine two profiles. sumXp is used exactly once, when a guest profile is folded into an account,
   * so that guest progress is added. Afterwards two copies of the SAME account merge with max(),
   * which can never double count.
   */
  function mergeProfiles( a, b, { sumXp = false } = {} ) {

    a = sanitize( a );
    b = sanitize( b );

    const merged = emptyProfile();

    merged.xp = sumXp ? a.xp + b.xp : Math.max( a.xp, b.xp );
    merged.solves = sumXp ? a.solves + b.solves : Math.max( a.solves, b.solves );

    [ a.daily, b.daily ].forEach( source => {

      Object.keys( source ).forEach( key => {

        merged.daily[ key ] = ( merged.daily[ key ] === undefined ) ? source[ key ] : Math.min( merged.daily[ key ], source[ key ] );

      } );

    } );

    merged.bestStreak = Math.max( a.bestStreak, b.bestStreak, longestStreak( merged.daily ) );
    merged.updatedAt = Math.max( a.updatedAt, b.updatedAt );

    return merged;

  }

  const isEmpty = profile => {

    profile = sanitize( profile );
    return profile.xp === 0 && profile.solves === 0 && Object.keys( profile.daily ).length === 0;

  };

  // ---- Persistence (localStorage) ---------------------------------------------------------------

  function load( key ) {

    try { return sanitize( JSON.parse( root.localStorage.getItem( key ) ) ); }
    catch ( e ) { return emptyProfile(); }

  }

  function save( key, profile ) {

    try { root.localStorage.setItem( key, JSON.stringify( sanitize( profile ) ) ); }
    catch ( e ) { /* storage full / unavailable: progress stays in memory for this session */ }

  }

  function remove( key ) {

    try { root.localStorage.removeItem( key ); } catch ( e ) {}

  }

  const api = {
    SOLVE_XP, DAILY_XP, DAILY_SIZE, DAILY_LENGTH, STREAK_BONUS_PER_DAY, STREAK_BONUS_MAX_DAYS,
    xpForLevel, levelForXp, levelInfo, titleForLevel,
    dateKey, addDays, isDateKey,
    dailyScramble, currentStreak, longestStreak,
    emptyProfile, sanitize, recordSolve, mergeProfiles, isEmpty,
    load, save, remove,
  };

  if ( typeof module !== 'undefined' && module.exports ) module.exports = api;
  else root.CQProfile = api;

} )( typeof window !== 'undefined' ? window : globalThis );
