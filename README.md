# Suivi des œuvres

Application web de suivi spirituel en groupe : istighfar, prières à l'heure, lecture du Coran, tahajjud, salawat et sadaqa. Elle comprend un tableau de bord partagé, des paliers de progression, des rappels de motivation et des notifications sur téléphone, même app fermée.

- **Hébergement de l'app** : GitHub Pages (gratuit).
- **Comptes, base de données, notifications** : Firebase (gratuit à l'échelle d'un groupe d'amis).

Compte environ 30 minutes la première fois. Fais les étapes dans l'ordre.

---

## Ce que contient le dossier

| Fichier | Rôle |
|---|---|
| `index.html` | L'application |
| `quran.json` | Le texte du Coran (Hafs), page par page selon le mushaf de Médine |
| `firebase-config.js` | **À remplir** avec les clés de ton projet Firebase |
| `sw.js` | Rend l'app installable et reçoit les notifications |
| `manifest.webmanifest`, `icons/` | Nom et icône sur l'écran d'accueil |
| `firestore.rules` | Règles de sécurité de la base |
| `functions/` | Fonction serveur qui envoie les rappels seulement si ce n'est pas fait |
| `firebase.json` | Configuration du déploiement Firebase |

---

## Étape 1 : créer le projet Firebase

1. Va sur https://console.firebase.google.com, puis « Créer un projet ». Choisis un nom, par exemple `suivi-des-oeuvres`. Google Analytics n'est pas nécessaire.
2. Sur la page d'accueil du projet, clique sur l'icône **Web** `</>` pour « Ajouter une application ». Donne-lui un nom, sans cocher Firebase Hosting.
3. Firebase affiche un bloc `const firebaseConfig = { ... }`. Copie chaque valeur dans **`firebase-config.js`**, à la place des `A_REMPLACER`.

## Étape 2 : activer la connexion

1. Menu **Authentication**, puis « Commencer ».
2. Onglet **Sign-in method** : active **Adresse e-mail/Mot de passe**.
3. Facultatif : active **Google**, pour le bouton « Continuer avec Google ».
4. Onglet **Settings**, puis **Domaines autorisés**, puis « Ajouter un domaine » : `TON-PSEUDO.github.io`.

## Étape 3 : créer la base et le code du groupe

1. Menu **Firestore Database**, puis « Créer une base de données ». Région : `europe-west1` (Belgique) ou `eur3`. Choisis le **mode production**.
2. Onglet **Règles** : remplace tout par le contenu de `firestore.rules`, puis clique sur « Publier ».
3. Onglet **Données** : crée le code d'invitation du groupe.
   - « Commencer une collection » : ID `config`.
   - ID du document : `group`.
   - Champ : `code`, type `string`, valeur : le code de ton choix, par exemple `ramadan2027`.

   Seules les personnes qui connaissent ce code peuvent rejoindre le groupe. Tu le donnes à tes amis, Tyrone par exemple.

## Étape 4 : clé des notifications

1. Ouvre l'engrenage en haut à gauche, puis **Paramètres du projet**, onglet **Cloud Messaging**.
2. Section **Configuration Web**, puis **Certificats push Web** : clique sur « Générer une paire de clés ».
3. Copie la clé affichée dans `firebase-config.js`, à la ligne `FIREBASE_VAPID_KEY`.

## Étape 5 : mettre l'app sur GitHub Pages

1. Sur https://github.com, clique sur « New repository » et nomme-le `suivi-des-oeuvres`. Il doit être **Public** pour utiliser Pages gratuitement.
2. Clique sur « uploading an existing file » et glisse **tout le contenu du dossier**, y compris `icons/` et `functions/`. Valide avec « Commit changes ».
3. Va dans **Settings**, puis **Pages** :
   - Source : « Deploy from a branch ».
   - Branche : `main`, dossier `/ (root)`.
   - Clique sur « Save ».
4. Après une minute environ, l'app est en ligne sur `https://TON-PSEUDO.github.io/suivi-des-oeuvres/`.

À ce stade, l'app fonctionne déjà : comptes, suivi, groupe, Coran, rappels quand l'app est ouverte, et option calendrier.

## Étape 6 : les notifications « seulement si ce n'est pas fait »

C'est la fonction du dossier `functions/`. Toutes les 10 minutes, elle calcule les heures de prière de chaque membre. Elle envoie ensuite une notification uniquement quand c'est utile :

- **Fajr** : les pages du jour, si elles ne sont pas déjà lues.
- **Maghrib et Isha** : si la lecture n'est pas validée.
- **Le soir** : les objectifs encore ouverts.
- **Selon les réglages de chacun** : l'heure de chaque prière, le dernier tiers de la nuit, un rappel de motivation.

1. **Passe le projet en formule Blaze** : menu « Mettre à niveau ». Elle est nécessaire pour les fonctions planifiées.
   - À l'échelle d'un groupe d'amis, l'usage reste dans les quotas gratuits.
   - Ajoute quand même une **alerte de budget** de 1 € : Google Cloud > Facturation > Budgets et alertes.
2. **Installe Node.js** (version 20) depuis https://nodejs.org, puis, dans un terminal :
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
3. Dans `functions/index.js`, remplace l'adresse `APP_URL` par l'adresse GitHub Pages de ton app, avec le `/` final.
4. Dans le dossier du projet :
   ```bash
   firebase use --add        # choisis ton projet
   cd functions && npm install && cd ..
   firebase deploy --only functions,firestore:rules
   ```

## Étape 7 : installer l'app sur iPhone et activer les notifications

1. Ouvre l'adresse de l'app dans **Safari**.
2. Bouton **Partager**, puis **« Sur l'écran d'accueil »**.
3. Ouvre l'app **depuis son icône** (c'est obligatoire sur iPhone pour les notifications), crée ton compte et rejoins le groupe avec le code.
4. Va dans **Réglages**, puis **« Activer les notifications »**, et accepte.

Il faut iOS 16.4 ou plus récent. Sur Android et sur ordinateur, ça marche directement depuis Chrome.

---

## Bon à savoir

- **Les clés de `firebase-config.js` ne sont pas secrètes** : elles sont faites pour être publiques. La sécurité repose sur `firestore.rules`. Personne ne peut lire le groupe sans être membre, ni modifier les données des autres.
- **Changer le code du groupe** : modifie `config/group` dans la console. Les membres déjà inscrits restent membres.
- **Retirer quelqu'un** : supprime son document dans `members` (console Firestore).
- **Mettre à jour l'app** : remplace les fichiers sur GitHub. Pour la fonction, relance `firebase deploy --only functions`.
- **Texte du Coran** : données ouvertes Tanzil (CC BY 4.0), réparties selon les pages du mushaf de Médine.
