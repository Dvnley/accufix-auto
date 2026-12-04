// Firebase settings for the Accufix Auto site and admin.
// 1. Create a free Firebase project at console.firebase.google.com
// 2. Add a Web app and paste its config values below.
// 3. Turn on Authentication → Sign-in method → Google, and add the GitHub Pages domain under Authorized domains.
// 4. Create a Firestore database and paste firestore.rules into its Rules tab.
// These web keys are meant to be public; the rules in firestore.rules protect the data.
// While apiKey is empty, /admin runs in demo mode (data stays in that browser only)
// and the public "Request service" form shows the request as text to send instead.
window.ACCUFIX_FIREBASE = {
  apiKey: "AIzaSyCegxrCmHa4XwA_0kWgb7hO4nvDP48s17Y",
  authDomain: "accufix-auto.firebaseapp.com",
  projectId: "accufix-auto",
  storageBucket: "accufix-auto.firebasestorage.app",
  messagingSenderId: "402755488391",
  appId: "1:402755488391:web:d74553f653727fdca98622"
};

// Google accounts allowed into /admin. Put the same emails in firestore.rules.
window.ACCUFIX_ADMINS = ['danley12345@gmail.com', 'masih1031@gmail.com'];

// Phone alerts for new requests and signed estimates, through the free ntfy app (ntfy.sh).
// Subscribe to this topic in the app. Alerts never include customer names or numbers.
window.ACCUFIX_ALERT_TOPIC = 'accufix-alerts-f310d144b04d';
