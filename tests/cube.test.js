// Unit tests for the cube model (cube.js). Run with: npm test
const test = require( 'node:test' );
const assert = require( 'node:assert/strict' );
const C = require( '../cube.js' );
const P = require( '../profile.js' );

// Small deterministic random generator so failures are reproducible.
function seeded( seed ) {

  return () => {

    seed = ( seed + 0x6D2B79F5 ) | 0;
    let t = Math.imul( seed ^ ( seed >>> 15 ), 1 | seed );
    t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
    return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

  };

}

const same = ( a, b ) => assert.deepEqual( a.serialize(), b.serialize() );

test( 'there are exactly 24 orientations and every quarter turn maps between them', () => {

  assert.equal( C.ROTATIONS.length, 24 );

  for ( let r = 0; r < 24; r ++ ) {

    for ( let axis = 0; axis < 3; axis ++ ) {

      assert.equal( C.turnRotation( C.turnRotation( r, axis, 1 ), axis, 3 ), r );
      assert.equal( C.turnRotation( r, axis, 4 ), r );

    }

  }

} );

test( 'a new cube is solved, has the right pieces and stickers', () => {

  for ( const size of C.SIZES ) {

    const cube = C.create( size );
    const stickers = cube.pieces.reduce( ( sum, p ) => sum + p.faces.length, 0 );

    assert.equal( cube.pieces.length, size ** 3 );
    assert.equal( stickers, 6 * size * size );
    assert.ok( cube.isSolved() );

  }

} );

test( 'every single layer turn unsolves the cube, and four of them solve it again', () => {

  for ( const size of C.SIZES ) {

    for ( let a = 0; a < 3; a ++ ) {

      for ( const l of C.layers( size ) ) {

        // On odd cubes the middle slice moves the centres too, so it is a real move like any other.
        const cube = C.create( size );

        cube.turn( { a, l, t: 1 } );
        assert.equal( cube.isSolved(), false, `size ${ size } axis ${ a } layer ${ l }` );

        cube.turn( { a, l, t: 1 } ).turn( { a, l, t: 2 } );
        assert.ok( cube.isSolved() );
        same( cube, C.create( size ) );

      }

    }

  }

} );

test( 'turning every layer of an axis just rotates the whole cube: still solved', () => {

  for ( const size of C.SIZES ) {

    for ( let a = 0; a < 3; a ++ ) {

      const cube = C.create( size );
      C.layers( size ).forEach( l => cube.turn( { a, l, t: 1 } ) );
      assert.ok( cube.isSolved() );

    }

  }

} );

test( 'a scramble followed by its inverse returns to the start, for every size', () => {

  const random = seeded( 7 );

  for ( const size of C.SIZES ) {

    for ( let round = 0; round < 20; round ++ ) {

      const moves = C.scramble( size, undefined, random );
      const cube = C.create( size ).apply( moves );

      assert.equal( moves.length, C.SCRAMBLE_LENGTH[ size ] );
      assert.equal( cube.isSolved(), false );

      moves.slice().reverse().forEach( m => cube.turn( C.invert( m ) ) );
      same( cube, C.create( size ) );

    }

  }

} );

test( 'scrambles never repeat a layer within a run on one axis, nor turn a whole axis', () => {

  const random = seeded( 99 );

  for ( const size of C.SIZES ) {

    const moves = C.scramble( size, 500, random );
    let run = [];

    moves.forEach( ( m, i ) => {

      if ( i > 0 && m.a !== moves[ i - 1 ].a ) run = [];
      assert.ok( run.indexOf( m.l ) === - 1, 'layer repeated' );
      run.push( m.l );
      assert.ok( run.length < size, 'whole axis turned' );
      assert.ok( m.t >= 1 && m.t <= 3 );

    } );

  }

} );

test( 'notation: classic identities hold', () => {

  const order = ( text, size = 3 ) => {

    const moves = C.parse( text, size );
    const cube = C.create( size );
    let n = 0;

    do { cube.apply( moves ); n ++; } while ( ! cube.isSolved() && n < 2000 );

    return n;

  };

  assert.equal( order( 'R' ), 4 );
  assert.equal( order( 'R U R\' U\'' ), 6 );     // "sexy move"
  assert.equal( order( 'R U' ), 105 );
  assert.equal( order( 'R2 U2' ), 6 );
  assert.equal( order( 'Rw', 4 ), 4 );

  // A face turn and its prime cancel, on every size.
  for ( const size of C.SIZES ) {

    for ( const f of 'UDLRFB' ) assert.ok( C.create( size ).apply( C.parse( f + ' ' + f + '\'', size ) ).isSolved() );

  }

  assert.throws( () => C.parse( 'Q', 3 ) );

} );

test( 'notation: R turns the right face the way a cuber expects (front-top piece goes to the back)', () => {

  const cube = C.create( 3 );
  const piece = cube.pieces.find( p => p.home.join() === '2,2,2' );   // right-up-front corner

  cube.apply( C.parse( 'R', 3 ) );
  assert.deepEqual( piece.pos, [ 2, 2, - 2 ] );                          // now right-up-back

  cube.apply( C.parse( 'U', 3 ) );
  assert.deepEqual( piece.pos, [ 2, 2, 2 ] );                            // U (clockwise from above): back-right -> front-right
  assert.notEqual( piece.rot, 0 );                                       // same place, but twisted

  cube.apply( C.parse( 'F', 3 ) );
  assert.deepEqual( piece.pos, [ 2, - 2, 2 ] );                          // F (clockwise from the front): up-right -> down-right

} );

test( 'every daily challenge parses and scrambles the 3x3', () => {

  let day = '2026-01-01';

  for ( let i = 0; i < 400; i ++ ) {

    const cube = C.create( P.DAILY_SIZE ).apply( C.parse( P.dailyScramble( day ), P.DAILY_SIZE ) );
    assert.equal( cube.isSolved(), false, day );
    day = P.addDays( day, 1 );

  }

} );

test( 'save / restore round-trips and rejects corrupt data', () => {

  const random = seeded( 3 );

  for ( const size of C.SIZES ) {

    const cube = C.create( size ).apply( C.scramble( size, undefined, random ) );
    const copy = C.restore( size, JSON.parse( JSON.stringify( cube.serialize() ) ) );

    same( copy, cube );
    assert.equal( copy.isSolved(), false );

  }

  const good = C.create( 3 ).serialize();

  assert.equal( C.restore( 3, good.slice( 1 ) ), null );                       // wrong length
  assert.equal( C.restore( 4, good ), null );                                  // wrong size
  assert.equal( C.restore( 6, good ), null );                                  // unsupported size
  assert.equal( C.restore( 3, good.map( ( r, i ) => i === 0 ? 24 : r ) ), null );   // not a rotation
  assert.equal( C.restore( 3, good.map( ( r, i ) => i === 0 ? 1.5 : r ) ), null );
  assert.equal( C.restore( 3, null ), null );

  // Two pieces in one place.
  const clash = C.create( 3 ).turn( { a: 0, l: 2, t: 1 } ).serialize();
  clash[ 0 ] = clash[ 26 ];
  assert.equal( C.restore( 3, clash ), null );

} );
