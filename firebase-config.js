// Firebase settings for the Accufix Auto site and admin.
// 1. Create a free Firebase project at console.firebase.google.com
// 2. Add a Web app and paste its config values below.
// 3. Turn on Authentication → Sign-in method → Google, and add the GitHub Pages domain under Authorized domains.
// 4. Create a Firestore database and paste firestore.rules into its Rules tab.
// While apiKey is empty, /admin runs in demo mode (data stays in that browser only)
// and the public "Request service" form shows the request as text to send instead.
window.ACCUFIX_FIREBASE = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

// Google accounts allowed into /admin. Put the same emails in firestore.rules.
window.ACCUFIX_ADMINS = [];
