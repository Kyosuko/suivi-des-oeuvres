// Service worker : rend l'app installable et reçoit les notifications, même app fermée.
importScripts(
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js',
  'firebase-config.js'
);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

if (self.FIREBASE_CONFIG && !/A_REMPLACER/.test(self.FIREBASE_CONFIG.apiKey)) {
  firebase.initializeApp(self.FIREBASE_CONFIG);
  // Les messages envoyés par la fonction serveur contiennent un bloc « notification » :
  // le SDK les affiche tout seul et ouvre l'app au toucher (lien fcmOptions.link).
  firebase.messaging();
}
