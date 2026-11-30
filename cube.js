// Cube Quest cube model: pure logic, no rendering, no DOM. Runs (and is unit-tested) in Node.
//
// Exact integer maths throughout, so the state can never drift:
//  - Positions use "doubled" coordinates, which makes every piece centre an integer for any size
//    (3x3: -2, 0, 2   4x4: -3, -1, 1, 3).
//  - A piece's orientation is one of the 24 rotations of a cube (an index into ROTATIONS).
//  - A piece's position always equals its orientation applied to its home position, so the whole
//    state is just one rotation index per piece. That is also the save format.
//
// Axes: 0 = x (right), 1 = y (up), 2 = z (front, towards the viewer).
// A move { a, l, t } turns the layer at doubled coordinate l on axis a by t quarter turns,
// counter-clockwise when looking from the positive end of the axis (right-hand rule).
( function ( root ) {

  'use strict';

  // ---- 3x3 integer rotation matrices (row-major) ----------------------------------------------------

  const IDENTITY = [ 1, 0, 0, 0, 1, 0, 0, 0, 1 ];

  function multiply( a, b ) {

    const out = new Array( 9 );

    for ( let row = 0; row < 3; row ++ ) {

      for ( let col = 0; col < 3; col ++ ) {

        out[ row * 3 + col ] = a[ row * 3 ] * b[ col ] + a[ row * 3 + 1 ] * b[ 3 + col ] + a[ row * 3 + 2 ] * b[ 6 + col ];

      }

    }

    return out;

  }

  const transform = ( m, v ) => [
    m[ 0 ] * v[ 0 ] + m[ 1 ] * v[ 1 ] + m[ 2 ] * v[ 2 ],
    m[ 3 ] * v[ 0 ] + m[ 4 ] * v[ 1 ] + m[ 5 ] * v[ 2 ],
    m[ 6 ] * v[ 0 ] + m[ 7 ] * v[ 1 ] + m[ 8 ] * v[ 2 ],
  ];

  // +90 degrees about x, y, z.
  const QUARTER = [
    [ 1, 0, 0, 0, 0, - 1, 0, 1, 0 ],    // (x, y, z) -> (x, -z, y)
    [ 0, 0, 1, 0, 1, 0, - 1, 0, 0 ],    // (x, y, z) -> (z, y, -x)
    [ 0, - 1, 0, 1, 0, 0, 0, 0, 1 ],    // (x, y, z) -> (-y, x, z)
  ];

  // All 24 orientations, generated from the identity by quarter turns.
  const ROTATIONS = [];
  const ROTATION_INDEX = new Map();

  ( function generate() {

    const add = m => { ROTATION_INDEX.set( m.join( ',' ), ROTATIONS.length ); ROTATIONS.push( m ); };
    const queue = [ IDENTITY ];

    add( IDENTITY );

    while ( queue.length ) {

      const m = queue.shift();

      QUARTER.forEach( q => {

        const next = multiply( q, m );

        if ( ! ROTATION_INDEX.has( next.join( ',' ) ) ) { add( next ); queue.push( next ); }

      } );

    }

  } )();

  const rotationIndex = m => {

    const index = ROTATION_INDEX.get( m.join( ',' ) );
    if ( index === undefined ) throw new Error( 'not a cube rotation' );
    return index;

  };

  // TURN[ axis ][ turns ][ r ] = index of (quarter turn about axis)^turns * ROTATIONS[ r ]
  const TURN = QUARTER.map( q => {

    const powers = [ IDENTITY ];
    for ( let t = 1; t < 4; t ++ ) powers.push( multiply( q, powers[ t - 1 ] ) );

    return powers.map( p => ROTATIONS.map( r => rotationIndex( multiply( p, r ) ) ) );

  } );

  const turnRotation = ( rotation, axis, turns ) => TURN[ axis ][ mod4( turns ) ][ rotation ];

  const mod4 = n => ( ( n % 4 ) + 4 ) % 4;

  // ---- Faces ----------------------------------------------------------------------------------------
  // Face index = axis * 2 + (negative side ? 1 : 0):  0 R (+x), 1 L (-x), 2 U (+y), 3 D (-y), 4 F (+z), 5 B (-z)

  const FACE_NAMES = [ 'R', 'L', 'U', 'D', 'F', 'B' ];
  const faceNormal = face => { const n = [ 0, 0, 0 ]; n[ face >> 1 ] = face & 1 ? - 1 : 1; return n; };
  const faceOf = v => { const axis = v[ 0 ] ? 0 : v[ 1 ] ? 1 : 2; return axis * 2 + ( v[ axis ] < 0 ? 1 : 0 ); };

  // FACE_AFTER[ r ][ face ] = where a sticker facing `face` points after rotation r.
  const FACE_AFTER = ROTATIONS.map( m => FACE_NAMES.map( ( _, face ) => faceOf( transform( m, faceNormal( face ) ) ) ) );

  // ---- Sizes, layers, scrambles -------------------------------------------------------------------------

  const SIZES = [ 2, 3, 4, 5 ];
  const SCRAMBLE_LENGTH = { 2: 11, 3: 25, 4: 40, 5: 60 };

  const validSize = size => SIZES.indexOf( size ) !== - 1;

  // Doubled coordinates of the layers along one axis, e.g. 3 -> [ -2, 0, 2 ].
  function layers( size ) {

    const list = [];
    for ( let i = 0; i < size; i ++ ) list.push( 2 * i - ( size - 1 ) );
    return list;

  }

  // ---- The cube -------------------------------------------------------------------------------------------

  class Cube {

    constructor( size ) {

      if ( ! validSize( size ) ) throw new Error( 'unsupported cube size ' + size );

      const max = size - 1;
      const coords = layers( size );

      this.size = size;
      this.pieces = [];

      coords.forEach( x => coords.forEach( y => coords.forEach( z => {

        const home = [ x, y, z ];
        const faces = [];

        home.forEach( ( c, axis ) => { if ( Math.abs( c ) === max ) faces.push( axis * 2 + ( c < 0 ? 1 : 0 ) ); } );

        this.pieces.push( { id: this.pieces.length, home, pos: home.slice(), rot: 0, faces } );

      } ) ) );

    }

    // Ids of the pieces currently in a layer.
    layer( axis, coord ) {

      return this.pieces.filter( p => p.pos[ axis ] === coord ).map( p => p.id );

    }

    turn( move ) {

      const turns = mod4( move.t );

      if ( ! turns ) return this;
      if ( ! ( move.a >= 0 && move.a <= 2 ) || layers( this.size ).indexOf( move.l ) === - 1 ) throw new Error( 'bad move' );

      this.pieces.forEach( p => {

        if ( p.pos[ move.a ] !== move.l ) return;

        p.rot = TURN[ move.a ][ turns ][ p.rot ];
        p.pos = transform( ROTATIONS[ p.rot ], p.home );

      } );

      return this;

    }

    apply( moves ) {

      moves.forEach( move => this.turn( move ) );
      return this;

    }

    // Solved = every outward face shows a single colour (the cube's overall orientation doesn't matter).
    isSolved() {

      const seen = [ - 1, - 1, - 1, - 1, - 1, - 1 ];

      for ( const p of this.pieces ) {

        for ( const face of p.faces ) {

          const now = FACE_AFTER[ p.rot ][ face ];

          if ( seen[ now ] === - 1 ) seen[ now ] = face;
          else if ( seen[ now ] !== face ) return false;

        }

      }

      return true;

    }

    serialize() {

      return this.pieces.map( p => p.rot );

    }

  }

  const create = size => new Cube( size );

  // Rebuilds a cube from serialize() output. Returns null for anything that isn't a valid state.
  function restore( size, data ) {

    if ( ! validSize( size ) || ! Array.isArray( data ) || data.length !== size * size * size ) return null;

    const cube = new Cube( size );
    const taken = new Set();

    for ( let i = 0; i < data.length; i ++ ) {

      const rot = data[ i ];

      if ( ! Number.isInteger( rot ) || rot < 0 || rot >= ROTATIONS.length ) return null;

      const p = cube.pieces[ i ];

      p.rot = rot;
      p.pos = transform( ROTATIONS[ rot ], p.home );

      const key = p.pos.join( ',' );
      if ( taken.has( key ) ) return null;
      taken.add( key );

    }

    return cube;

  }

  const invert = move => ( { a: move.a, l: move.l, t: mod4( - move.t ) } );

  // Standard face notation: U D L R F B, optional w (two outer layers), then ' (counter-clockwise) or 2.
  const NOTATION = { R: [ 0, 1, 3 ], L: [ 0, - 1, 1 ], U: [ 1, 1, 3 ], D: [ 1, - 1, 1 ], F: [ 2, 1, 3 ], B: [ 2, - 1, 1 ] };

  function parse( text, size ) {

    const max = size - 1;
    const moves = [];

    String( text ).trim().split( /\s+/ ).filter( Boolean ).forEach( token => {

      const match = /^([UDLRFB])(w?)(['2]?)$/.exec( token );
      if ( ! match ) throw new Error( 'bad move ' + token );

      const [ axis, side, clockwise ] = NOTATION[ match[ 1 ] ];
      const turns = match[ 3 ] === '2' ? 2 : match[ 3 ] === '\'' ? mod4( - clockwise ) : clockwise;

      moves.push( { a: axis, l: side * max, t: turns } );
      if ( match[ 2 ] && size > 2 ) moves.push( { a: axis, l: side * ( max - 2 ), t: turns } );

    } );

    return moves;

  }

  // Random-move scramble. Moves on one axis are grouped in runs that never repeat a layer (so nothing cancels
  // out) and always leave one layer untouched (so a run is never just a rotation of the whole cube).
  function scramble( size, length = SCRAMBLE_LENGTH[ size ], random = Math.random ) {

    const coords = layers( size );
    const maxRun = Math.min( 2, coords.length - 1 );
    const moves = [];
    let axis = - 1;
    let used = [];

    while ( moves.length < length ) {

      const a = Math.floor( random() * 3 );
      const l = coords[ Math.floor( random() * coords.length ) ];
      const t = 1 + Math.floor( random() * 3 );

      if ( a === axis && ( used.length >= maxRun || used.indexOf( l ) !== - 1 ) ) continue;

      if ( a !== axis ) { axis = a; used = []; }

      used.push( l );
      moves.push( { a, l, t } );

    }

    return moves;

  }

  const api = {
    SIZES, SCRAMBLE_LENGTH, FACE_NAMES, ROTATIONS,
    create, restore, layers, parse, scramble, invert,
    rotationIndex, turnRotation, faceNormal,
  };

  if ( typeof module !== 'undefined' && module.exports ) module.exports = api;
  else root.CQCube = api;

} )( typeof window !== 'undefined' ? window : globalThis );
