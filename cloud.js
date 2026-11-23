// Accounts + cloud save: thin wrapper over the native Firebase Authentication / Firestore Capacitor plugins.
//
// Guests never touch this file's native side. If the build has no Firebase config (or this is a plain
// browser) `CQCloud.available` is false, no native call is ever made, and the game runs as guest-only.
( () => {

  'use strict';

  const config = window.CQ_CONFIG || {};
  const cap = window.Capacitor;
  const platform = cap && cap.getPlatform ? cap.getPlatform() : 'web';
  const plugins = ( cap && cap.Plugins ) || {};
  const Auth = plugins.FirebaseAuthentication;
  const Store = plugins.FirebaseFirestore;

  const available = !! (
    cap && cap.isNativePlatform && cap.isNativePlatform() &&
    config.firebase && config.firebase[ platform ] === true &&
    Auth && Store
  );

  // Phone sign-in additionally needs platform setup (see README); the build tells us if it is safe to offer.
  const phoneAvailable = available && !! ( config.phone && config.phone[ platform ] === true );

  // ---- Friendly error messages --------------------------------------------------------------------

  const MESSAGES = [
    [ 'invalid-email', 'That email address doesn\'t look right.' ],
    [ 'user-not-found', 'No account found with that email.' ],
    [ 'wrong-password', 'Wrong email or password.' ],
    [ 'invalid-credential', 'Wrong email or password.' ],
    [ 'invalid-login-credentials', 'Wrong email or password.' ],
    [ 'email-already-in-use', 'An account with this email already exists. Try signing in.' ],
    [ 'weak-password', 'Choose a stronger password (at least 6 characters).' ],
    [ 'missing-password', 'Enter your password.' ],
    [ 'too-many-requests', 'Too many attempts. Please wait a bit and try again.' ],
    [ 'network-request-failed', 'No internet connection. Check your network and try again.' ],
    [ 'invalid-phone-number', 'Enter the number with country code, e.g. +91 98765 43210.' ],
    [ 'missing-phone-number', 'Enter your phone number.' ],
    [ 'invalid-verification-code', 'That code is not correct.' ],
    [ 'missing-verification-code', 'Enter the 6 digit code.' ],
    [ 'code-expired', 'That code has expired. Request a new one.' ],
    [ 'session-expired', 'That code has expired. Request a new one.' ],
    [ 'quota-exceeded', 'Too many codes sent today. Try again later.' ],
    [ 'captcha-check-failed', 'Could not verify this device. Please try again.' ],
    [ 'operation-not-allowed', 'This sign-in method is not enabled yet.' ],
    [ 'user-disabled', 'This account has been disabled.' ],
    [ 'requires-recent-login', 'For security, please sign out, sign in again, then retry.' ],
  ];

  function friendly( error ) {

    const text = [ error && error.code, error && error.message, typeof error === 'string' ? error : '' ]
      .filter( Boolean ).join( ' ' ).toLowerCase().replace( /_/g, '-' );

    const hit = MESSAGES.find( ( [ key ] ) => text.includes( key ) );

    const wrapped = new Error( hit ? hit[ 1 ] : 'Something went wrong. Please try again.' );
    wrapped.code = error && error.code;
    wrapped.cause = error;

    return wrapped;

  }

  // ---- State --------------------------------------------------------------------------------------

  let user = null;
  let ready = null;
  const listeners = [];

  const simplify = u => u && u.uid ? {
    uid: u.uid,
    email: u.email || null,
    phoneNumber: u.phoneNumber || null,
    displayName: u.displayName || null,
  } : null;

  function setUser( next ) {

    next = simplify( next );

    const changed = ( next && next.uid ) !== ( user && user.uid );
    user = next;

    // Also notify when the same user's details change (e.g. email verified), so the UI refreshes.
    listeners.forEach( cb => { try { cb( user, changed ); } catch ( e ) { console.error( e ); } } );

  }

  function init() {

    if ( ready ) return ready;

    ready = ( async () => {

      if ( ! available ) return;

      try {

        if ( config.emulator ) {

          const host = config.emulator.host[ platform ] || config.emulator.host.default;
          await Auth.useEmulator( { host, port: config.emulator.authPort } );
          await Store.useEmulator( { host, port: config.emulator.firestorePort } );

        }

        const current = await Auth.getCurrentUser();
        setUser( current && current.user );

        Auth.addListener( 'authStateChange', event => setUser( event && event.user ) );

      } catch ( e ) {

        console.error( 'Firebase init failed', e );

      }

    } )();

    return ready;

  }

  // ---- Email --------------------------------------------------------------------------------------

  async function call( fn ) {

    if ( ! available ) throw friendly( { message: 'not-available' } );

    try { return await fn(); }
    catch ( e ) { throw friendly( e ); }

  }

  const signUpEmail = ( email, password ) =>
    call( () => Auth.createUserWithEmailAndPassword( { email: email.trim(), password } ) );

  const signInEmail = ( email, password ) =>
    call( () => Auth.signInWithEmailAndPassword( { email: email.trim(), password } ) );

  const resetPassword = email =>
    call( () => Auth.sendPasswordResetEmail( { email: email.trim() } ) );

  // ---- Phone (SMS code) ----------------------------------------------------------------------------
  // startPhone() resolves { step: 'code', verificationId } once the SMS was sent, or { step: 'done' }
  // if the device verified the number automatically (Android can read the SMS itself).

  function startPhone( phoneNumber, resend = false ) {

    return call( () => new Promise( ( resolve, reject ) => {

      const handles = [];
      let settled = false;

      const finish = ( fn, value ) => {

        if ( settled ) return;
        settled = true;
        handles.forEach( h => h && h.remove && h.remove() );
        fn( value );

      };

      Promise.all( [
        Auth.addListener( 'phoneCodeSent', e => finish( resolve, { step: 'code', verificationId: e.verificationId } ) ),
        Auth.addListener( 'phoneVerificationCompleted', e => finish( resolve, { step: 'done', user: e.result && e.result.user } ) ),
        Auth.addListener( 'phoneVerificationFailed', e => finish( reject, e ) ),
      ] ).then( list => {

        handles.push( ...list );

        const options = { phoneNumber: phoneNumber.replace( /[\s()-]/g, '' ) };
        if ( resend ) options.resendCode = true;

        return Auth.signInWithPhoneNumber( options );

      } ).catch( e => finish( reject, e ) );

    } ) );

  }

  const confirmPhone = ( verificationId, verificationCode ) =>
    call( () => Auth.confirmVerificationCode( { verificationId, verificationCode: verificationCode.trim() } ) );

  // ---- Account ------------------------------------------------------------------------------------

  const signOut = () => call( () => Auth.signOut() );

  async function deleteAccount() {

    if ( ! user ) return;

    // Remove the cloud save first (it can only be deleted while still signed in), then the account itself.
    await call( () => Store.deleteDocument( { reference: 'users/' + user.uid } ) );
    await call( () => Auth.deleteUser() );

  }

  // ---- Cloud save (Firestore: users/{uid}) ----------------------------------------------------------

  async function pull( uid ) {

    const result = await call( () => Store.getDocument( { reference: 'users/' + uid } ) );
    return ( result && result.snapshot && result.snapshot.data ) || null;

  }

  const push = ( uid, profile ) =>
    call( () => Store.setDocument( { reference: 'users/' + uid, data: profile, merge: true } ) );

  window.CQCloud = {
    available,
    phoneAvailable,
    get user() { return user; },
    init,
    onChange( cb ) { listeners.push( cb ); if ( user ) cb( user, true ); },
    signUpEmail, signInEmail, resetPassword,
    startPhone, confirmPhone,
    signOut, deleteAccount,
    pull, push,
    friendly,
  };

} )();
