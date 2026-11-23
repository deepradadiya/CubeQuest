// Run with: npm test   (node's built-in test runner, no dependencies)
const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const P = require( '../profile.js' );

const day = ( d ) => '2026-11-' + String( d ).padStart( 2, '0' );

test( 'level curve: L2=100, L3=300, L4=600, L5=1000 and levelForXp is its exact inverse', () => {

  assert.deepEqual( [ 1, 2, 3, 4, 5 ].map( P.xpForLevel ), [ 0, 100, 300, 600, 1000 ] );

  for ( let level = 1; level <= 60; level ++ ) {

    const start = P.xpForLevel( level );
    assert.equal( P.levelForXp( start ), level, 'exactly at level ' + level );
    assert.equal( P.levelForXp( P.xpForLevel( level + 1 ) - 1 ), level, 'one XP short of level ' + ( level + 1 ) );

  }

  assert.equal( P.levelForXp( 0 ), 1 );
  assert.equal( P.levelForXp( - 50 ), 1 );
  assert.equal( P.levelForXp( NaN ), 1 );

} );

test( 'levelInfo progress and titles', () => {

  const info = P.levelInfo( 450 );   // level 3 (300) -> level 4 (600)
  assert.equal( info.level, 3 );
  assert.equal( info.xpIntoLevel, 150 );
  assert.equal( info.xpForNext, 300 );
  assert.equal( info.progress, 0.5 );
  assert.equal( P.titleForLevel( 1 ), 'Novice' );
  assert.equal( P.titleForLevel( 5 ), 'Twister' );
  assert.equal( P.titleForLevel( 99 ), 'Legend' );

} );

test( 'dateKey / addDays handle month, year and DST boundaries', () => {

  assert.equal( P.addDays( '2026-11-30', 1 ), '2026-12-01' );
  assert.equal( P.addDays( '2026-01-01', - 1 ), '2025-12-31' );
  assert.equal( P.addDays( '2028-02-28', 1 ), '2028-02-29' );     // leap year
  assert.equal( P.addDays( '2026-03-28', 1 ), '2026-03-29' );     // EU DST switch day
  assert.equal( P.addDays( '2026-10-24', 2 ), '2026-10-26' );
  assert.equal( P.dateKey( new Date( 2026, 0, 5 ) ), '2026-01-05' );

} );

test( 'daily scramble is deterministic per date, differs between dates and is well formed', () => {

  const a = P.dailyScramble( '2026-11-23' );
  assert.equal( a, P.dailyScramble( '2026-11-23' ) );
  assert.notEqual( a, P.dailyScramble( '2026-11-24' ) );

  const moves = a.split( ' ' );
  assert.equal( moves.length, P.DAILY_LENGTH );
  moves.forEach( ( m, i ) => {

    assert.match( m, /^[UDLRFB](['2])?$/ );
    if ( i > 0 ) assert.notEqual( m[ 0 ], moves[ i - 1 ][ 0 ] );
    if ( i > 1 ) assert.notEqual( m[ 0 ], moves[ i - 2 ][ 0 ] );

  } );

  // a year of scrambles: all valid, and all distinct
  const seen = new Set();
  let d = '2026-01-01';
  for ( let i = 0; i < 366; i ++ ) { seen.add( P.dailyScramble( d ) ); d = P.addDays( d, 1 ); }
  assert.equal( seen.size, 366 );

} );

test( 'streak: counts back from today, or from yesterday while today is still open', () => {

  const daily = { [ day( 20 ) ]: 1, [ day( 21 ) ]: 1, [ day( 22 ) ]: 1 };

  assert.equal( P.currentStreak( daily, day( 22 ) ), 3 );   // done today
  assert.equal( P.currentStreak( daily, day( 23 ) ), 3 );   // today not done yet: still alive
  assert.equal( P.currentStreak( daily, day( 24 ) ), 0 );   // missed a whole day: broken
  assert.equal( P.currentStreak( {}, day( 23 ) ), 0 );

  assert.equal( P.longestStreak( { [ day( 1 ) ]: 1, [ day( 2 ) ]: 1, [ day( 5 ) ]: 1, [ day( 6 ) ]: 1, [ day( 7 ) ]: 1 } ), 3 );
  assert.equal( P.longestStreak( {} ), 0 );

} );

test( 'first daily solve: 100 XP, streak 1, no bonus', () => {

  const { profile, reward } = P.recordSolve( P.emptyProfile(), { mode: 'daily', size: 3, ms: 61000, date: day( 23 ), today: day( 23 ) } );

  assert.equal( reward.isDaily, true );
  assert.equal( reward.gained, 100 );
  assert.equal( reward.streak, 1 );
  assert.deepEqual( reward.breakdown, [ { label: 'Daily challenge', xp: 100 } ] );
  assert.equal( profile.daily[ day( 23 ) ], 61000 );
  assert.equal( profile.xp, 100 );
  assert.equal( reward.after.level, 2 );        // 100 XP is exactly level 2
  assert.equal( reward.leveledUp, true );

} );

test( 'streak bonus grows +10/day and caps at +90; levels up along the way', () => {

  let profile = P.emptyProfile();
  const gains = [];

  for ( let i = 0; i < 14; i ++ ) {

    const today = P.addDays( '2026-11-01', i );
    const result = P.recordSolve( profile, { mode: 'daily', size: 3, ms: 1000, date: today, today } );
    profile = result.profile;
    gains.push( result.reward.gained );
    assert.equal( result.reward.streak, i + 1 );

  }

  assert.deepEqual( gains, [ 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 190, 190, 190, 190 ] );
  assert.equal( profile.bestStreak, 14 );
  assert.equal( profile.xp, gains.reduce( ( a, b ) => a + b ) );

} );

test( 'missing a day resets the streak but keeps best streak', () => {

  let profile = P.emptyProfile();

  [ 1, 2, 3 ].forEach( d => { profile = P.recordSolve( profile, { mode: 'daily', size: 3, ms: 1, date: day( d ), today: day( d ) } ).profile; } );
  const result = P.recordSolve( profile, { mode: 'daily', size: 3, ms: 1, date: day( 6 ), today: day( 6 ) } );   // skipped 4 and 5

  assert.equal( result.reward.streak, 1 );
  assert.equal( result.reward.gained, 100 );
  assert.equal( result.profile.bestStreak, 3 );

} );

test( 'a daily can only count once per day, and only for today', () => {

  const first = P.recordSolve( P.emptyProfile(), { mode: 'daily', size: 3, ms: 5, date: day( 23 ), today: day( 23 ) } );
  const again = P.recordSolve( first.profile, { mode: 'daily', size: 3, ms: 5, date: day( 23 ), today: day( 23 ) } );
  assert.equal( again.reward.isDaily, false );
  assert.equal( again.reward.gained, 25 );                       // falls back to a normal 3x3 solve
  assert.equal( again.reward.streak, 1 );

  // started yesterday, finished after midnight: still counts, for yesterday
  const late = P.recordSolve( P.emptyProfile(), { mode: 'daily', size: 3, ms: 5, date: day( 22 ), today: day( 23 ) } );
  assert.equal( late.reward.isDaily, true );
  assert.ok( late.profile.daily[ day( 22 ) ] !== undefined && late.profile.daily[ day( 23 ) ] === undefined );
  assert.equal( late.reward.streak, 1 );                         // streak is alive: yesterday done, today still open

  // two days old, or a made-up date: plain free-play XP, no streak
  [ day( 21 ), day( 24 ), 'garbage', null ].forEach( date => {

    const old = P.recordSolve( P.emptyProfile(), { mode: 'daily', size: 3, ms: 5, date, today: day( 23 ) } );
    assert.equal( old.reward.isDaily, false );
    assert.equal( old.reward.gained, 25 );
    assert.equal( old.reward.streak, 0 );

  } );

} );

test( 'free-play XP by cube size; recordSolve does not mutate its input', () => {

  const input = P.emptyProfile();
  const frozen = JSON.stringify( input );

  [ [ 2, 10 ], [ 3, 25 ], [ 4, 60 ], [ 5, 120 ] ].forEach( ( [ size, xp ] ) => {

    const { reward } = P.recordSolve( input, { mode: 'free', size, ms: 1, today: day( 23 ) } );
    assert.equal( reward.gained, xp );
    assert.equal( reward.isDaily, false );

  } );

  assert.equal( JSON.stringify( input ), frozen );

} );

test( 'merge: guest folds into an account by summing once, then copies of one account merge by max', () => {

  const account = { xp: 500, solves: 10, daily: { [ day( 1 ) ]: 90, [ day( 2 ) ]: 80 } };
  const guest = { xp: 130, solves: 3, daily: { [ day( 2 ) ]: 70, [ day( 3 ) ]: 60 } };

  const folded = P.mergeProfiles( account, guest, { sumXp: true } );
  assert.equal( folded.xp, 630 );
  assert.equal( folded.solves, 13 );
  assert.deepEqual( folded.daily, { [ day( 1 ) ]: 90, [ day( 2 ) ]: 70, [ day( 3 ) ]: 60 } );   // union, best time wins
  assert.equal( folded.bestStreak, 3 );

  const sync = P.mergeProfiles( folded, { xp: 600, solves: 12, daily: {} } );
  assert.equal( sync.xp, 630 );                                                                   // max, never inflates
  assert.equal( P.mergeProfiles( sync, sync ).xp, 630 );                                          // idempotent

} );

test( 'sanitize survives corrupt or hostile data', () => {

  const bad = P.sanitize( { xp: - 5, solves: 'lots', bestStreak: Infinity, daily: { 'not-a-date': 5, [ day( 1 ) ]: - 1, [ day( 2 ) ]: 'x', [ day( 3 ) ]: 42.9 } } );
  assert.equal( bad.xp, 0 );
  assert.equal( bad.solves, 0 );
  assert.deepEqual( bad.daily, { [ day( 3 ) ]: 42 } );
  assert.equal( bad.bestStreak, 1 );

  [ null, undefined, 5, 'x', [] ].forEach( v => assert.deepEqual( P.sanitize( v ).daily, {} ) );
  assert.equal( P.isEmpty( null ), true );
  assert.equal( P.isEmpty( { xp: 1 } ), false );

} );
