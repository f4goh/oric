# `Oric-DSK-Manager-web` — Gestionnaire de disquettes Oric (HTML / CSS / JS)

Version web complète (HTML / CSS / JavaScript pur, sans serveur requis) de **Oric DSK Manager 2.0**, permettant de lire, inspecter, éditer, fusionner et créer des images disquettes **Oric Atmos / Jasmin** directement depuis le navigateur.

---

## 1. Fonctionnalités

- **Formats d'images disquettes** ([`js/dsk_formats.js`](js/dsk_formats.js)) :
  - Lecture des images **`MFM_DISK`** (`.DSK`), **`ORICDISK`** et dumps bruts par secteurs.
  - Écriture au format standard **`MFM_DISK`** (6400 octets/piste avec CRC16-CCITT IDAM/DAM), compatible avec `EmulateurORICJS`, Oricutron et Euphoric.
  - Import et conversion automatique des fichiers cassette **`.TAP`** (selon la logique **`tap2dsk`** de l'OSDK : détection `.COM` si autorun, `.BAS` si BASIC, `.BIN` si binaire, support multi-descripteurs pour les programmes > 31 Ko comme `xenon.tap`, et remplissage automatique de la chaîne d'init `LOAD "..."` avec OS SEDORIC bootable), ainsi que l'export **`.TAP`** et binaire brut.
- **Systèmes de fichiers Oric** :
  - **SEDORIC 3.0** ([`js/sedoric.js`](js/sedoric.js)) : lecture/écriture du catalogue (piste 20), descripteurs chaînés multi-secteurs, nom du disque, chaîne d'init (jusqu'à 60 caractères), bitmap des secteurs libres, attributs `Protected`, `Executable`, `Block`, et secteur de démarrage (`sedoric-boot.bin`).
  - **JASMIN / FT-DOS** ([`js/jasmin.js`](js/jasmin.js)) : lecture/écriture FT-DOS, support `Boot Jasmin patché` / non patché (`jasmin-boot.bin` / `jasmin-boot-unpatched.bin`), commande `!START "X"` / `!UNSTART`, et couleurs du boot (`Fond` / `Texte`).
- **Visionneuse & Éditeur intégré** ([`js/basic_codec.js`](js/basic_codec.js)) :
  - **BASIC tokenisé (`.BAS`)** : détokenisation automatique des instructions Oric BASIC (`$80..$F3`), édition du listing et re-tokenisation en mémoire à l'enregistrement.
  - **Visionneuse HLP (`.HLP`)** : affichage texte Oric 40×28 colonnes.
  - **Éditeur HEX (`.BIN` / autres)** : visualisation et modification octet par octet en hexadécimal.
- **Ergonomie fidèle à Oric DSK Manager** ([`index.html`](index.html), [`css/style.css`](css/style.css), [`js/app.js`](js/app.js)) :
  - Glisser-déposer de `.DSK`, `.TAP`, `.BAS`, `.BIN`, `.HLP` directement dans la liste de gauche.
  - Menus **Fichier** (`Nouveau`, `Ouvrir Dsk...`, `Fusionner depuis...`, `Enregistrer Dsk...`, `Exporter fichier...`, `Exporter en binaire...`, `Exporter en Tap...`) et **Aide** (`Aide chaîne d'init...`, `À propos...`).
  - Paramétrage complet de la géométrie (`Faces`, `Pistes`, `Secteurs`, `Disquette 1 face`, `Boot`) et jauge d'utilisation disque en temps réel.

---

## 2. Structure du projet

| Fichier | Rôle |
| :--- | :--- |
| [`index.html`](index.html) | Interface principale (menus, liste des fichiers, inspecteur, visionneuse, géométrie) |
| [`css/style.css`](css/style.css) | Thème sombre fidèle à Oric DSK Manager (`#2a2a2a`, sélection `#aa1a1a`) |
| [`js/app.js`](js/app.js) | Contrôleur principal (gestion des menus, drag & drop, édition, exports) |
| [`js/dsk_formats.js`](js/dsk_formats.js) | Parseur/générateur `MFM_DISK`, `ORICDISK`, `.TAP` et calcul CRC16-CCITT |
| [`js/sedoric.js`](js/sedoric.js) | Système de fichiers SEDORIC 3.0 (lecture/écriture, bitmap, descripteurs) |
| [`js/jasmin.js`](js/jasmin.js) | Système de fichiers JASMIN / FT-DOS (lecture/écriture, `!START`, couleurs) |
| [`js/basic_codec.js`](js/basic_codec.js) | Codec Oric Atmos BASIC (détokenisation/tokenisation), éditeur HEX et vue HLP |
| [`js/boot_assets.js`](js/boot_assets.js) | Secteurs de boot SEDORIC et JASMIN embarqués en base64 (fonctionne hors-ligne en `file://`) |
| [`assets/`](assets/) | Logo `oric-dsk-manager.png` et binaires de boot |

---

## 3. Utilisation

1. Ouvrez [`index.html`](index.html) dans votre navigateur (en `file://` ou via un serveur HTTP local).
2. Glissez-déposez un fichier `.DSK` (par exemple [`obrick2.dsk`](obrick2.dsk)) ou cliquez sur **Fichier → Ouvrir Dsk...**.
3. Sélectionnez un fichier dans la colonne de gauche pour inspecter ses adresses (`Adr. charg.`, `Adr. exec.`), ses attributs (`Protected`, `Executable`, `Block`) et son contenu dans la visionneuse **BASIC / HLP / HEX**.
4. Ajoutez (`+`) ou supprimez (`-`) des fichiers, modifiez la géométrie ou la chaîne d'init, puis cliquez sur **Enregistrer Dsk** pour télécharger la nouvelle image `.DSK`.

> [!NOTE]
> **Compatibilité de l'import `.TAP` → `.DSK` (SEDORIC) :**
> La conversion `.TAP` vers `.DSK` (identique à l'outil `tap2dsk` de l'OSDK) ne garantit pas le fonctionnement de 100 % des jeux cassette sur disquette :
> - **Conflit avec la Page 4 (`$0400-$04FF`)** : sur cassette, la page 4 est libre ; sous **SEDORIC**, elle contient le noyau résident et le vecteur IRQ du DOS (`$0474`). Un programme cassette qui écrit dans cette zone (comme `xenon.tap` après sa présentation) provoque une erreur `BREAK ON BYTE #0400` ou un blocage.
> - **Mémoire haute (`HIMEM`) et vecteurs ROM/IRQ** : certains jeux cassette occupent toute la RAM jusqu'à `$9800+` ou détournent les vecteurs page 2 (`$0244-$0246`) sans tenir compte de la ROM/RAM superposée du contrôleur Microdisc.
> - **Multi-parties / chargeurs personnalisés** : les fichiers `.TAP` qui utilisent des routines de chargement cassette non standard (`CLOAD` interne ou `fast-loader`) ne peuvent pas charger la suite depuis la disquette sans adaptation.

