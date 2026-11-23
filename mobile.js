// Native (Capacitor) glue for the web game. Everything here is optional: in a plain
// browser it only wires up the visibility handler, and the game runs exactly as before.
( () => {

  'use strict';

  const game = window.game;
  const cap = window.Capacitor;

  if ( ! game ) return;

  // Stop the clock while the app is hidden (works in browsers and native webviews).
  const setActive = active => active ? game.resume() : game.pause();

  document.addEventListener( 'visibilitychange', () => setActive( ! document.hidden ) );

  // The size of the game layer can change without a window "resize" event: the safe-area
  // insets (notch / home indicator) are applied a few hundred ms after launch, and again on
  // rotation or split-screen. The game only listens to window resize, so keep the WebGL
  // canvas in sync with its container ourselves.
  if ( window.ResizeObserver ) {

    new ResizeObserver( () => {

      const { offsetWidth, offsetHeight } = game.dom.game;

      if ( offsetWidth !== game.world.width || offsetHeight !== game.world.height ) game.world.resize();

    } ).observe( game.dom.game );

  }

  if ( ! cap || ! cap.isNativePlatform || ! cap.isNativePlatform() ) return;

  const plugins = cap.Plugins || {};
  const App = plugins.App;
  const SplashScreen = plugins.SplashScreen;

  if ( App ) {

    App.addListener( 'appStateChange', state => setActive( state.isActive ) );

    // Android hardware / gesture back: navigate the game's screens, exit only from the main menu.
    App.addListener( 'backButton', () => {

      if ( window.CQUI && window.CQUI.back() ) return;   // a sheet / dialog / result card was open

      if ( ! game.back() ) App.exitApp();

    } );

  }

  // The game is ready to be shown: fade the native splash screen out.
  if ( SplashScreen ) SplashScreen.hide( { fadeOutDuration: 300 } );

} )();
