# `OricHiresStudio` — Éditeur Graphique HIRES, Police & Sprites pour Oric Atmos (HTML/JS/CSS)

Studio graphique complet pour **Oric Atmos** en HTML/JavaScript/CSS pur, combinant un système de **calque d'attributs** (`INK` / `PAPER` / `NOIP` / `Invert`), des outils de dessin HIRES, un éditeur de **police de caractères (Standard & Alternative)** et un éditeur de **sprites animés**.

---

## 1. Onglets & Fonctionnalités

### A. Onglet « Écran HIRES » (`240×200`, `40` colonnes × `200` lignes = `8000` octets)
- **Outils de dessin Pixels** : `Crayon`, `Gomme`, `Ligne`, `Rectangle`, `Rect. Plein`, `Cercle`, `Cercle Plein`, `Remplir` (Pot de peinture), `Pipette` (couleur/attribut).
- **Calque d'Attributs Oric** :
  - **2 modes d'édition** : `Pixels` (clic gauche = tracer, clic droit = effacer) et `Attributs` (clic gauche = poser `INK` / `PAPER` / `NOIP` + `Inversion bit 7`, clic droit = réinitialiser l'octet à `$40`).
  - **3 modes d'affichage** :
    - `Pixels seuls` (rendu ULA Oric réel)
    - `Calque Attributs seuls` (bande **PAPER** large de 6 px vs bande **INK** étroite de 2 px)
    - `Pixels + Calque Attributs` (superposition visuelle)
  - **Filtrage par lignes** (`Toutes`, `Lignes paires`, `Lignes impaires`) pour les effets entrelacés/AIC.
  - **Raccourcis colonne** : `Col 0 PAPER` et `Col 1 INK`.
- **Confort & Historique** :
  - `Undo / Redo` jusqu'à 40 niveaux (`Ctrl+Z` / `Ctrl+Y`).
  - Zoom `1×` à `4×`, **Grille octets (6×8)** (`G`), **Scanlines CRT**, inspecteur temps réel (`X, Y, Col, $Axxx=$xx, INK/PAPER/INV`).
- **Import / Export** :
  - **Importer Image** (`PNG/JPG/BMP`) avec aperçu temps réel et 5 algorithmes : **Floyd-Steinberg**, **Atkinson**, **Bayer 4×4**, **Seuil N&B**, **Auto-Couleur par ligne (`PAPER+INK`)**, réglages de seuil/contraste/luminosité.
  - **Ouvrir `.BIN` / `.TAP`** (8000 octets bruts ou bloc `$A000`).
  - **Sauver `.TAP`** (cassette bootable `HIRLOAD` prête pour `EmulateurORICJS`), **`.BIN`**, **`.PNG`** et **Export ASM** (`.byt` OSDK/XA ou `DCB` 6502js sur zone `X, Y, W, H`).

### B. Onglet « Police (Charset) » (`6×8`, `$20–$7F`)
- Sélection entre la **Police principale (Standard `$B500`)** et la **Police alternative semi-graphique (`$B900`)** générée par la ROM Atmos.
- Grille des **96 caractères** avec aperçu en direct.
- Édition pixel par pixel : **clic gauche** = pixel blanc (`1`), **clic droit** = effacer pixel (`0`), outils `Inverser`, `Vider`, `Reset Caractère`, `Reset Police ROM` et décalages `G/D/H/B`.
- Export **`.byt`** (ou `DCB`) avec sélection de la **lettre de départ** et de la **lettre d'arrivée** (copie et téléchargement `.s`).

### C. Onglet « Sprites & Anim »
- Dimensions configurables : **largeur X** en multiples de 6 pixels (`1..16` octets = `6..96 px`), **hauteur Y** (`1..64` lignes) et **nombre de frames** (`1..16`).
- Outils `Crayon`, `Gomme`, `Ligne`, `Rectangle`, `Remplir`, **calque d'attributs** (`INK`, `PAPER`, `NOIP`, `Inversion bit 7`), grille pixels + octets 6 px.
- Gestion des frames (`Copier précédente`, `Vider frame`), **lecteur d'animation** (`▶ Lire` / `⏸ Pause`, `1..24 FPS`) et export **`.byt`** / `DCB` (`sprite_frame_0:`, `sprite_frame_1:`, ...).

### D. Sauvegarde & Chargement de Projet (`.oricproj`)
- **Sauver Projet** / **Charger Projet** dans la barre supérieure : sauvegarde et restaure dans un seul fichier `.oricproj` (JSON) l'écran HIRES, les deux polices (Standard + Alternative) et tous les sprites/animations.

---

## 2. Structure des fichiers

| Fichier | Rôle |
| :--- | :--- |
| [`index.html`](index.html) | Interface principale à 3 onglets et modales Import/Export |
| [`style.css`](style.css) | Thème sombre, rendu `pixelated`, grilles et scanlines |
| [`oric_gfx.js`](oric_gfx.js) | Moteur RAM HIRES, rendu ULA/Calque d'attributs partagé, Undo/Redo, primitives |
| [`oric_charset.js`](oric_charset.js) | Polices Standard (`$B500`) et Alternative semi-graphique (`$B900`) extraites de la ROM Atmos |
| [`charset_editor.js`](charset_editor.js) | Éditeur de police 6×8, gestion Std/Alt et export `.byt` par plage |
| [`sprite_editor.js`](sprite_editor.js) | Éditeur de sprites multiples de 6 px, lecteur d'animation et export `.byt` |
| [`importer.js`](importer.js) | Conversion d'images (Floyd-Steinberg, Atkinson, Bayer, Seuil, Auto-Couleur) et import `.BIN`/`.TAP` |
| [`exporter.js`](exporter.js) | Export `.TAP`, `.BIN`, `.PNG` et `.ASM` |
| [`app.js`](app.js) | Contrôleur principal, onglets et sauvegarde/chargement `.oricproj` |

---

## 3. Utilisation rapide

1. Ouvrez [`index.html`](index.html) dans votre navigateur (en `file://` ou via un serveur HTTP local).
2. Dessinez en HIRES ou importez une image, puis basculez sur l'onglet **Police** ou **Sprites & Anim** selon vos besoins.
3. Exportez vos créations en `.TAP` (directement testable dans `EmulateurORICJS`), `.BIN`, `.PNG` ou `.byt` (utilisable dans `simulateurOric-ASM`).
