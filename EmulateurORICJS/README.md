# `EmulateurORICJS` — Émulateur Oric Atmos + Microdisc (HTML/JS/CSS)

Portage full **HTML / JavaScript / CSS** de l'émulateur **Oric Atmos + Microdisc** (issu des firmwares `oric-emu-dsk` / `versionhdmi` / `oric-atmos`), exécutable directement dans tout navigateur moderne sans compilation ni serveur requis.

---

## 1. Caractéristiques matérielles émulées

- **CPU MOS 6502** ([`cpu6502.js`](cpu6502.js)) : émulation complète des 151 opcodes officiels, mode décimal BCD, interruptions `IRQ` / `NMI`, cadencée à **1,000 MHz réel** (synchronisation `performance.now()` indépendante du taux de rafraîchissement 50/60 Hz).
- **ULA Vidéo** ([`ula.js`](ula.js)) :
  - Modes **TEXT** (`40×28`, `$BB80-$BFDF`) et **HIRES** (`240×200` `$A000-$BF3F` + 3 lignes texte `$BF68-$BFDF`), attributs INK/PAPER/ALT/DSIZE/BLINK, inversion vidéo.
  - **4 palettes sélectionnables** : **RGB Couleur**, **Vert CRT**, **Ambre CRT**, **Noir & Blanc**.
  - Option **Scanlines CRT** et **Capture `.BMP`** (`240×224` 24 bits).
- **VIA 6522 & PSG AY-3-8910** ([`via6522.js`](via6522.js), [`ay38910.js`](ay38910.js)) :
  - Timers T1/T2, interruptions IRQ, scan de la matrice clavier 8×8, contrôle bus PSG (`CA2=BC1`, `CB2=BDIR`).
  - Synthèse sonore WebAudio temps réel (3 canaux tonalité, bruit, enveloppe, filtre passe-haut DC), réglage du volume et mode Muet.
- **ACIA 6551 (`$031C–$031F`) + Console Série** ([`acia6551.js`](acia6551.js)) :
  - Mini console sous l'écran affichant les données transmises par l'Oric et permettant d'envoyer des caractères vers l'Oric (en mode **Texte ASCII** ou **Hexadécimal**).
- **Lecteur Cassette `.TAP`** ([`tape.js`](tape.js)) :
  - Traps ROM Atmos (`$E4AC`, `$E735`, `$E6C9`, `$E92C`) et commandes BASIC `!EJECT`, `!REWIND`.
  - Chargement par sélecteur ou **glisser-déposer** sur l'écran, frappe automatique `CLOAD""`, rembobinage, éjection et export **`Sauver CSAVE .TAP`**.
- **Contrôleur Disquette Microdisc (`.DSK` `MFM_DISK`)** ([`microdisc.js`](microdisc.js)) :
  - WD1793 (`$0310-$0313`), registres `$0314`/`$0318`, ROM Microdisc 8 Ko (`$E000-$FFFF`), Overlay RAM 16 Ko (`$C000-$FFFF` avec motif DRAM 4164 pour SEDORIC 3.0).
  - Double lecteur `A:` / `B:` en lecture/écriture/formatage et téléchargement des images modifiées (**`Sauver .DSK`**).
- **Snapshots `.SNA`** : sauvegarde et restauration complète de l'état CPU/RAM/ULA/Microdisc.

---

## 2. Raccourcis & Interfaces OSD

| Touche / Bouton | Action |
| :--- | :--- |
| **`F1`** | Interruption **NMI** |
| **`F2`** | **Reset** de l'Oric Atmos (ferme aussi les menus OSD `F3`/`F4`) |
| **`F3`** | **Mini-Moniteur 6502 & Mini-Assembleur Woz** (`40×28` OSD) |
| **`F4`** | **Configurateur OSD** (`40×28`, 4 onglets : `1:FIC`, `2:CFG`, `3:INF`, `4:PAD`) |

### Mini-Moniteur `F3` ([`monitor.js`](monitor.js))
- Saisie automatiquement convertie en **majuscules**, curseur bloc inverse Oric.
- Commandes : `M [addr]` (dump), `D [addr]` (désassembleur), `A [addr]` (mini-assembleur Woz avec symboles ROM : `JSR ZAP`, `JSR PING`, `JSR EXPLODE`, `JSR SHOOT`, `JSR HIRES`, `JSR TEXT`, `JSR CLS`, `ASC "..."`), `MM`, `F`, `R`, `S`, `G`, `TAPE`, `RESET`, `CLS`, `H`, `Q`.

### Configurateur `F4` ([`config_menu.js`](config_menu.js))
- Navigation entre onglets par **`Tab` / `Shift+Tab`** ou **Flèches Gauche/Droite**, sélection Haut/Bas, validation **`Entrée`**.

---

## 3. Clavier PC & Manette USB

- **Clavier PC** ([`keyboard.js`](keyboard.js)) : dispositions **AZERTY (FR)** et **QWERTY (US)** mappées sur la matrice 8×8 de l'Oric.
- **Manette USB (HTML5 Gamepad API)** ([`gamepad.js`](gamepad.js)) :
  - Presets rapides (`Flèches + Espace`, `ZQSD + Espace`, `WASD + Espace`, `IJKL + Retour`, `Perso`).
  - Affectation **bouton par bouton** (`Haut`, `Bas`, `Gauche`, `Droite`, `A`, `B`, `X`, `Y`, `L`, `R`, `Home/Select`, `Menu/Start`) vers **toute la matrice clavier Oric** (60 choix).
  - Bouton d'apprentissage (`B0`, `B1`, etc.) pour détecter l'index HID exact de chaque bouton (ex. *Retro Games LTD THEGamepad*), sauvegardé automatiquement dans `localStorage`.

---

## 4. Structure des fichiers

| Fichier | Rôle |
| :--- | :--- |
| [`index.html`](index.html) / [`style.css`](style.css) / [`main.js`](main.js) | Interface, boucle 1 MHz, console 6551, gestion fichiers et manette |
| [`roms.js`](roms.js) | ROM Atmos v1.1b (16 Ko), ROM Microdisc (8 Ko) et charset OSD embarqués |
| [`cpu6502.js`](cpu6502.js) | Cœur CPU MOS 6502 |
| [`bus.js`](bus.js) | Bus mémoire, Overlay RAM, traps cassette `.TAP`, snapshots `.SNA` |
| [`ula.js`](ula.js) | ULA vidéo TEXT/HIRES, 4 palettes, OSD `40×28`, export `.BMP` |
| [`via6522.js`](via6522.js) | MOS 6522 VIA + matrice clavier + bus AY-3-8910 |
| [`ay38910.js`](ay38910.js) | PSG AY-3-8910 + sortie WebAudio |
| [`acia6551.js`](acia6551.js) | UART MOS 6551 (`$031C-$031F`) |
| [`tape.js`](tape.js) | Lecture `.TAP` et sauvegarde `CSAVE` |
| [`microdisc.js`](microdisc.js) | Contrôleur WD1793 + images `.DSK` `MFM_DISK` |
| [`keyboard.js`](keyboard.js) | Clavier AZERTY/QWERTY + auto-frappe `CLOAD""` |
| [`gamepad.js`](gamepad.js) | Support Gamepad USB + mappage complet sauvegardé |
| [`monitor.js`](monitor.js) | Moniteur `F3` + Mini-Assembleur Woz |
| [`config_menu.js`](config_menu.js) | Configurateur OSD `F4` |
