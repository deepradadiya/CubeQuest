// Native (Capacitor) glue. Everything here is optional: in a plain browser it only pauses the
// game clock while the page is hidden.
( () => {

  'use strict';

  const game = window.game;
  const cap = window.Capacitor;
  const native = !! ( cap && cap.isNativePlatform && cap.isNativePlatform() );
  const plugins = ( cap && cap.Plugins ) || {};

  // Hide the native splash screen once the page is up (also when the game could not start).
  if ( native && plugins.SplashScreen ) plugins.SplashScreen.hide( { fadeOutDuration: 300 } );

  if ( ! game ) return;

  // Stop the clock while the app is in the background.
  const setActive = active => active ? game.resume() : game.pause();

  document.addEventListener( 'visibilitychange', () => setActive( ! document.hidden ) );

  if ( ! native || ! plugins.App ) return;

  plugins.App.addListener( 'appStateChange', state => setActive( state.isActive ) );

  // Android back: close a sheet / dialog / result card first, then leave the game screen, then exit.
  plugins.App.addListener( 'backButton', () => {

    if ( window.CQUI && window.CQUI.back() ) return;
    if ( ! game.back() ) plugins.App.exitApp();

  } );

} )();
