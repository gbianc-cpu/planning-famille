# 🚀 Guide de déploiement — Planning Famille
## Firebase + GitHub (sync temps réel)

---

## 📋 Prérequis
- Node.js installé (`node -v` pour vérifier — sinon : nodejs.org)
- Un compte GitHub (github.com)
- Un compte Google (pour Firebase)

---

## ÉTAPE 1 — Créer le projet Firebase

1. Allez sur **https://console.firebase.google.com**
2. Cliquez **"Créer un projet"**
3. Nom du projet : `planning-famille` → Continuer
4. Désactivez Google Analytics (pas nécessaire) → Créer
5. Attendez la création puis cliquez **Continuer**

### Activer Firestore (base de données)
1. Dans le menu gauche → **Firestore Database**
2. Cliquez **"Créer une base de données"**
3. Choisissez **"Commencer en mode test"** → Suivant
4. Région : `europe-west3` (Frankfurt) → Activer

### Récupérer la configuration
1. Icône ⚙️ → **Paramètres du projet**
2. Onglet **"Vos applications"** → Icône `</>`  (Web)
3. Nom : `planning-famille` → **Enregistrer l'application**
4. Copiez le bloc `firebaseConfig` affiché — vous en aurez besoin !

---

## ÉTAPE 2 — Configurer le code

Ouvrez le fichier `src/firebase.js` et **remplacez** les valeurs :

```js
const firebaseConfig = {
  apiKey:            "AIzaSy...",        // ← votre vraie clé
  authDomain:        "mon-projet.firebaseapp.com",
  projectId:         "mon-projet",
  storageBucket:     "mon-projet.appspot.com",
  messagingSenderId: "123456789",
  appId:             "1:123...",
};
```

Ouvrez `.firebaserc` et remplacez `VOTRE_PROJECT_ID` par votre vrai project ID.

---

## ÉTAPE 3 — Tester en local

```bash
# Dans le dossier du projet :
npm install
npm run dev
```
Ouvrez http://localhost:5173 — le planning doit fonctionner !

---

## ÉTAPE 4 — Créer le dépôt GitHub

```bash
git init
git add .
git commit -m "🚀 Initial commit — Planning Famille"
```

1. Allez sur **github.com** → **New repository**
2. Nom : `planning-famille` → **Create repository**
3. Copiez les commandes "push existing repo" affichées, ex :

```bash
git remote add origin https://github.com/VOTRE_USER/planning-famille.git
git branch -M main
git push -u origin main
```

---

## ÉTAPE 5 — Connecter GitHub à Firebase (déploiement auto)

```bash
# Installer Firebase CLI
npm install -g firebase-tools

# Se connecter
firebase login

# Initialiser le hosting (dans le dossier projet)
firebase init hosting
# → Répondre :
#   Use existing project → planning-famille
#   Public directory → dist
#   Single page app → Yes
#   Overwrite index.html → No
```

### Ajouter le secret GitHub pour le déploiement auto

```bash
firebase init hosting:github
# → Suivre les instructions (autorise GitHub)
# → Branch : main
# → Build command : npm run build
```

Cette commande ajoute automatiquement le secret `FIREBASE_SERVICE_ACCOUNT` à votre repo GitHub.

---

## ÉTAPE 6 — Premier déploiement

```bash
npm run build
firebase deploy
```

✅ Votre app est en ligne ! Firebase affiche l'URL, ex :
**https://planning-famille-abc12.web.app**

---

## ÉTAPE 7 — Déploiement automatique ensuite

À chaque `git push` sur `main`, GitHub Actions reconstruit et redéploie automatiquement.

```bash
# Modifier le code, puis :
git add .
git commit -m "Mise à jour"
git push
# → Déploiement automatique en ~2 minutes !
```

---

## 🔒 Sécuriser Firestore (optionnel mais recommandé)

Dans Firebase Console → Firestore → **Règles** :

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /famille/data {
      allow read, write: if true; // pour commencer
      // Plus tard, ajouter auth pour vraie sécurité
    }
  }
}
```

---

## 📱 Ajouter en raccourci sur l'écran d'accueil

**iPhone (Safari)** : Ouvrir l'URL → Partager → "Sur l'écran d'accueil"
**Android (Chrome)** : Ouvrir l'URL → Menu ⋮ → "Ajouter à l'écran d'accueil"

L'app s'ouvre alors comme une vraie appli native ! 🎉

---

## ❓ En cas de problème

- Erreur CORS → Vérifiez que Firestore est bien en mode "test"
- Erreur build → `npm install` puis `npm run build`
- Erreur déploiement → `firebase login --reauth`
