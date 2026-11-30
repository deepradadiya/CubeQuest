// Cube Quest renderer: draws the cube with three.js, animates turns, and maps screen points onto the cube.
// It only draws a frame when something changed or an animation is running, so a still screen costs no battery.
( () => {

  'use strict';

  const THREE = window.THREE;
  const C = window.CQCube;

  if ( ! THREE || ! C ) return;

  const AXES = [ new THREE.Vector3( 1, 0, 0 ), new THREE.Vector3( 0, 1, 0 ), new THREE.Vector3( 0, 0, 1 ) ];
  const VIEW_DIR = new THREE.Vector3( 0.55, 0.62, 1 ).normalize();   // camera looks from front-right-above
  const FOV = 30;
  const WORLD_SIZE = 3;          // every cube is scaled to this size, whatever its number of layers
  const FIT_RADIUS = 2.45;       // world radius that has to fit in the focus area

  // Face colours in face order R, L, U, D, F, B (see cube.js) and the plastic colour.
  const THEMES = {
    classic: { name: 'Classic', body: 0x10131f, faces: [ 0xee3a43, 0xff8a1f, 0xf6f7fb, 0xffd21f, 0x1fbf6a, 0x2f7cf6 ] },
    pastel: { name: 'Pastel', body: 0x2a2f48, faces: [ 0xff9aa5, 0xffc79a, 0xfbfbff, 0xfff0a0, 0x9fe8c6, 0x9cc3ff ] },
    neon: { name: 'Neon', body: 0x05060b, faces: [ 0xff2d6f, 0xff8f00, 0xf4f8ff, 0xf2ff3d, 0x2bff88, 0x00b7ff ] },
    frost: { name: 'Frost', body: 0xd9dfeb, faces: [ 0xe5484d, 0xf7863b, 0xffffff, 0xf5c518, 0x26b06b, 0x3d7cf0 ] },
  };

  const ease = {
    out: t => 1 - Math.pow( 1 - t, 3 ),
    inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow( - 2 * t + 2, 3 ) / 2,
    linear: t => t,
  };

  // ---- Geometry -----------------------------------------------------------------------------------------

  // A cube with rounded edges: each face is a grid whose outer rows are bent onto quarter-circle arcs,
  // with the grid lines spaced so the arc is evenly divided.
  function roundedBox( size, radius, steps ) {

    const half = size / 2;
    const inner = half - radius;
    const coords = [];

    for ( let i = steps; i >= 0; i -- ) coords.push( - inner - radius * Math.tan( Math.PI / 4 * i / steps ) );
    for ( let i = 0; i <= steps; i ++ ) coords.push( inner + radius * Math.tan( Math.PI / 4 * i / steps ) );

    const positions = [];
    const normals = [];
    const indices = [];
    const n = coords.length;

    for ( let axis = 0; axis < 3; axis ++ ) {

      for ( const sign of [ 1, - 1 ] ) {

        // u x v must point out of the face so the triangles face outwards.
        const u = sign > 0 ? ( axis + 1 ) % 3 : ( axis + 2 ) % 3;
        const v = sign > 0 ? ( axis + 2 ) % 3 : ( axis + 1 ) % 3;
        const start = positions.length / 3;

        for ( let j = 0; j < n; j ++ ) {

          for ( let i = 0; i < n; i ++ ) {

            const p = [ 0, 0, 0 ];
            p[ axis ] = sign * half;
            p[ u ] = coords[ i ];
            p[ v ] = coords[ j ];

            const q = p.map( c => Math.max( - inner, Math.min( inner, c ) ) );
            const d = p.map( ( c, k ) => c - q[ k ] );
            const length = Math.hypot( d[ 0 ], d[ 1 ], d[ 2 ] );
            const dir = d.map( c => c / length );

            positions.push( q[ 0 ] + dir[ 0 ] * radius, q[ 1 ] + dir[ 1 ] * radius, q[ 2 ] + dir[ 2 ] * radius );
            normals.push( dir[ 0 ], dir[ 1 ], dir[ 2 ] );

          }

        }

        for ( let j = 0; j < n - 1; j ++ ) {

          for ( let i = 0; i < n - 1; i ++ ) {

            const a = start + j * n + i;
            indices.push( a, a + 1, a + n + 1, a, a + n + 1, a + n );

          }

        }

      }

    }

    const geometry = new THREE.BufferGeometry();
    geometry.setIndex( indices );
    geometry.addAttribute( 'position', new THREE.Float32BufferAttribute( positions, 3 ) );
    geometry.addAttribute( 'normal', new THREE.Float32BufferAttribute( normals, 3 ) );

    return geometry;

  }

  function roundedSquare( size, radius ) {

    const s = size / 2;
    const r = radius;
    const shape = new THREE.Shape();

    shape.moveTo( - s + r, - s );
    shape.lineTo( s - r, - s );
    shape.quadraticCurveTo( s, - s, s, - s + r );
    shape.lineTo( s, s - r );
    shape.quadraticCurveTo( s, s, s - r, s );
    shape.lineTo( - s + r, s );
    shape.quadraticCurveTo( - s, s, - s, s - r );
    shape.lineTo( - s, - s + r );
    shape.quadraticCurveTo( - s, - s, - s + r, - s );

    return shape;

  }

  // One sticker geometry per face direction, already moved onto that side of a piece.
  function stickerGeometries( offset ) {

    const shape = roundedSquare( 0.82, 0.13 );
    const z = new THREE.Vector3( 0, 0, 1 );

    return C.FACE_NAMES.map( ( _, face ) => {

      const normal = new THREE.Vector3().fromArray( C.faceNormal( face ) );
      const matrix = new THREE.Matrix4().makeRotationFromQuaternion( new THREE.Quaternion().setFromUnitVectors( z, normal ) );

      matrix.setPosition( normal.clone().multiplyScalar( offset ) );

      const geometry = new THREE.ShapeBufferGeometry( shape, 5 );
      geometry.applyMatrix( matrix );

      return geometry;

    } );

  }

  function shadowTexture() {

    const canvas = document.createElement( 'canvas' );
    canvas.width = canvas.height = 128;

    const ctx = canvas.getContext( '2d' );
    const gradient = ctx.createRadialGradient( 64, 64, 0, 64, 64, 64 );

    gradient.addColorStop( 0, 'rgba(0,0,0,0.55)' );
    gradient.addColorStop( 0.55, 'rgba(0,0,0,0.22)' );
    gradient.addColorStop( 1, 'rgba(0,0,0,0)' );

    ctx.fillStyle = gradient;
    ctx.fillRect( 0, 0, 128, 128 );

    return new THREE.CanvasTexture( canvas );

  }

  // Orientation index (cube.js) -> quaternion, cached.
  const QUATS = C.ROTATIONS.map( m => {

    const matrix = new THREE.Matrix4().set(
      m[ 0 ], m[ 1 ], m[ 2 ], 0,
      m[ 3 ], m[ 4 ], m[ 5 ], 0,
      m[ 6 ], m[ 7 ], m[ 8 ], 0,
      0, 0, 0, 1
    );

    return new THREE.Quaternion().setFromRotationMatrix( matrix );

  } );

  // ---- View -------------------------------------------------------------------------------------------------

  class View {

    constructor( container ) {

      this.container = container;

      this.renderer = new THREE.WebGLRenderer( { antialias: true, alpha: true } );
      this.renderer.setPixelRatio( Math.min( window.devicePixelRatio || 1, 2 ) );
      this.renderer.setClearColor( 0x000000, 0 );
      this.canvas = this.renderer.domElement;
      container.appendChild( this.canvas );

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera( FOV, 1, 0.5, 400 );

      this.stage = new THREE.Object3D();      // idle sway / celebration spin (screen-space effects)
      this.cube = new THREE.Object3D();       // the cube's orientation; pieces live in its local frame
      this.pivot = new THREE.Object3D();      // a turning layer
      this.stage.add( this.cube );
      this.cube.add( this.pivot );
      this.scene.add( this.stage );

      this.scene.add( new THREE.AmbientLight( 0xffffff, 0.52 ) );

      const key = new THREE.DirectionalLight( 0xffffff, 0.6 );
      key.position.set( - 2.5, 6, 4 );
      this.scene.add( key );

      const fill = new THREE.DirectionalLight( 0xd6ddff, 0.44 );
      fill.position.set( 5, 1, 1.5 );
      this.scene.add( fill );

      const shadow = new THREE.Mesh(
        new THREE.PlaneBufferGeometry( 6.4, 6.4 ),
        new THREE.MeshBasicMaterial( { map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.8 } )
      );
      shadow.rotation.x = - Math.PI / 2;
      shadow.position.y = - 2.45;
      this.scene.add( shadow );

      this.bodyGeometry = roundedBox( 0.98, 0.12, 3 );
      this.stickerGeometry = stickerGeometries( 0.493 );
      this.bodyMaterial = new THREE.MeshStandardMaterial( { roughness: 0.62, metalness: 0 } );
      this.stickerMaterials = C.FACE_NAMES.map( () => new THREE.MeshStandardMaterial( { roughness: 0.34, metalness: 0 } ) );

      this.pieces = [];
      this.size = 0;
      this.orientation = 0;
      this.turning = null;

      this.raycaster = new THREE.Raycaster();
      this.width = 1;
      this.height = 1;
      this.focus = { top: 0, bottom: 1 };
      this.radiusPx = 100;

      this.anims = [];
      this.raf = 0;
      this.dirty = true;
      this.idle = null;           // optional function( time ) run every frame (keeps the loop alive)
      this.tick = this.tick.bind( this );

      this.setTheme( 'classic' );
      this.resize();

    }

    // ---- Content ----

    setTheme( name ) {

      const theme = THEMES[ name ] || THEMES.classic;

      this.bodyMaterial.color.setHex( theme.body );
      this.stickerMaterials.forEach( ( m, face ) => m.color.setHex( theme.faces[ face ] ) );
      this.invalidate();

    }

    build( model ) {

      this.endTurnVisual();
      this.pieces.forEach( obj => this.cube.remove( obj ) );

      this.size = model.size;
      this.cube.scale.setScalar( WORLD_SIZE / model.size );

      this.pieces = model.pieces.map( piece => {

        const obj = new THREE.Object3D();
        const body = new THREE.Mesh( this.bodyGeometry, this.bodyMaterial );

        body.userData.piece = piece.id;
        obj.add( body );

        piece.faces.forEach( face => {

          const sticker = new THREE.Mesh( this.stickerGeometry[ face ], this.stickerMaterials[ face ] );
          sticker.userData.piece = piece.id;
          obj.add( sticker );

        } );

        this.cube.add( obj );
        return obj;

      } );

      this.sync( model );

    }

    // Put pieces exactly where the model says (all of them, or just `ids`).
    sync( model, ids ) {

      ( ids || model.pieces.map( p => p.id ) ).forEach( id => {

        const piece = model.pieces[ id ];
        const obj = this.pieces[ id ];

        obj.position.set( piece.pos[ 0 ] / 2, piece.pos[ 1 ] / 2, piece.pos[ 2 ] / 2 );
        obj.quaternion.copy( QUATS[ piece.rot ] );

      } );

      this.invalidate();

    }

    setOrientation( index ) {

      this.orientation = index;
      this.cube.quaternion.copy( QUATS[ index ] );
      this.invalidate();

    }

    // ---- Turning a layer (local axis) ----

    beginTurn( axis, ids ) {

      this.endTurnVisual();
      this.pivot.quaternion.set( 0, 0, 0, 1 );
      ids.forEach( id => this.pivot.add( this.pieces[ id ] ) );
      this.turning = { axis, ids };

    }

    setTurn( angle ) {

      if ( ! this.turning ) return;
      this.pivot.quaternion.setFromAxisAngle( AXES[ this.turning.axis ], angle );
      this.invalidate();

    }

    // Moves the pieces back out of the pivot; the caller then syncs them from the updated model.
    endTurnVisual() {

      if ( ! this.turning ) return;

      this.turning.ids.forEach( id => this.cube.add( this.pieces[ id ] ) );
      this.pivot.quaternion.set( 0, 0, 0, 1 );
      this.turning = null;
      this.invalidate();

    }

    // ---- Rotating the whole cube (world axis), on top of the current orientation ----

    setSpin( axis, angle ) {

      const q = new THREE.Quaternion().setFromAxisAngle( AXES[ axis ], angle );
      this.cube.quaternion.copy( q.multiply( QUATS[ this.orientation ] ) );
      this.invalidate();

    }

    // ---- Screen <-> cube ----

    // The piece under a screen point (canvas px), and the hit point in cube coordinates (1 unit = 1 piece).
    pick( x, y ) {

      this.scene.updateMatrixWorld();

      const ndc = new THREE.Vector2( ( x / this.width ) * 2 - 1, - ( y / this.height ) * 2 + 1 );
      this.raycaster.setFromCamera( ndc, this.camera );

      const hit = this.raycaster.intersectObjects( this.pieces, true )[ 0 ];
      if ( ! hit ) return null;

      return { id: hit.object.userData.piece, point: this.cube.worldToLocal( hit.point.clone() ) };

    }

    // Cube coordinates -> canvas px.
    toScreen( local ) {

      this.scene.updateMatrixWorld();

      const v = this.cube.localToWorld( local.clone() ).project( this.camera );
      return { x: ( v.x + 1 ) / 2 * this.width, y: ( 1 - v.y ) / 2 * this.height };

    }

    center() {

      return this.toScreen( new THREE.Vector3() );

    }

    // ---- Layout ----

    resize() {

      this.width = Math.max( 1, this.container.clientWidth );
      this.height = Math.max( 1, this.container.clientHeight );
      this.renderer.setSize( this.width, this.height );
      this.applyCamera();

    }

    // The cube is fitted into a horizontal band of the screen (between the top and bottom UI).
    setFocus( top, bottom, duration = 0 ) {

      const from = Object.assign( {}, this.focus );
      const to = { top, bottom };

      if ( this.focusAnim ) this.focusAnim.cancel();

      if ( ! duration ) { this.focus = to; this.applyCamera(); return; }

      this.focusAnim = this.animate( {
        duration,
        ease: ease.inOut,
        update: k => {

          this.focus = { top: from.top + ( to.top - from.top ) * k, bottom: from.bottom + ( to.bottom - from.bottom ) * k };
          this.applyCamera();

        },
      } );

    }

    applyCamera() {

      const { width, height } = this;
      const band = Math.max( 80, this.focus.bottom - this.focus.top );
      const target = Math.min( width * 0.88, band * 0.9, 620 );
      const distance = FIT_RADIUS * height / ( target * Math.tan( THREE.Math.degToRad( FOV / 2 ) ) );
      const centreY = ( this.focus.top + this.focus.bottom ) / 2;

      this.camera.aspect = width / height;
      this.camera.position.copy( VIEW_DIR ).multiplyScalar( distance );
      this.camera.lookAt( 0, 0, 0 );
      this.camera.setViewOffset( width, height, 0, height / 2 - centreY, width, height );
      this.camera.updateProjectionMatrix();

      this.radiusPx = target / 2;
      this.invalidate();

    }

    // ---- Animation + rendering ----

    animate( { duration, ease: easing = ease.out, update, done } ) {

      const anim = { start: performance.now(), duration: Math.max( 1, duration ), easing, update, done, over: false };

      const finish = run => {

        if ( anim.over ) return;
        anim.over = true;
        this.anims.splice( this.anims.indexOf( anim ), 1 );
        if ( run ) { update( 1 ); if ( done ) done(); }

      };

      anim.finish = () => finish( true );
      this.anims.push( anim );
      this.wake();

      return { finish: () => finish( true ), cancel: () => finish( false ) };

    }

    // Completes every running animation immediately (exact end states).
    finishAll() {

      let guard = 0;
      while ( this.anims.length && guard ++ < 1000 ) this.anims[ 0 ].finish();

    }

    get animating() { return this.anims.length > 0; }

    invalidate() {

      this.dirty = true;
      this.wake();

    }

    wake() {

      if ( ! this.raf ) this.raf = requestAnimationFrame( this.tick );

    }

    tick( time ) {

      this.raf = 0;

      this.anims.slice().forEach( anim => {

        if ( anim.over ) return;

        const t = Math.min( 1, ( time - anim.start ) / anim.duration );

        if ( t >= 1 ) anim.finish();
        else anim.update( anim.easing( Math.max( 0, t ) ) );

      } );

      if ( this.idle ) this.idle( time );

      if ( this.dirty || this.anims.length || this.idle ) {

        this.renderer.render( this.scene, this.camera );
        this.dirty = false;

      }

      if ( this.anims.length || this.idle ) this.wake();

    }

  }

  View.THEMES = THEMES;
  View.ease = ease;
  View.AXES = AXES;

  window.CQView = View;

} )();
