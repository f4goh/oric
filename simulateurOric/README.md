# `simulateurOric-ASM` — Assembleur 6502 & Simulateur Oric Atmos (HTML/JS/CSS)

Simulateur et environnement de développement **Assembleur 6502** dédié à l'**Oric Atmos** en HTML/JS/CSS pur (fonctionne en HTTP ou directement en `file://` grâce à la ROM embarquée).

---

## 1. Fonctionnalités principales

- **Assembleur 6502 + Compatibilité OSDK / XA** ([`osdk_compat.js`](osdk_compat.js), [`assembler.js`](assembler.js)) :
  - Syntaxe classique (`DCB`, labels `label:`, `*=$0600`) **et** syntaxe OSDK/XA :
    - Préprocesseur `#define`, `#ifdef`, `#ifndef`, `#else`, `#endif`
    - Commentaires `;` et `//`
    - Blocs locaux `.( ... .)`
    - Labels sans `:` final, `+global`, `&escape`, `@local`, et anonymes `:` / `:+` / `:-`
    - Sections `.zero`, `.text`, `.data` et origine `*=expr`
    - Directives `.byt` / `.byte`, `.word`, `.asc`, `.dsb`, `.bin` (avec `picture.bin` embarqué dans [`osdk_assets.js`](osdk_assets.js))
    - Opérateurs `<` (octet bas), `>` (octet haut) et expressions arithmétiques (`label+1`, `End-Start`, `$BB80+X+Y*40`)
- **Émulation matérielle Oric Atmos** :
  - **CPU 6502** cadencé à **1,00 MHz réel** (synchronisé sur `performance.now()`, avec mode `Lent` pour observation).
  - **ULA Vidéo** (`240×224`, affichage `2×` `480×448` pixels nets) : modes **TEXT** (`$BB80-$BFDF`) et **HIRES** (`$A000-$BF3F` + 3 lignes texte `$BF68-$BFDF`), attributs INK/PAPER/ALT/DSIZE/BLINK, inversion vidéo (bit 7), `JSR $EC33` (`HIRES`) / `JSR $EC21` (`TEXT`).
  - **VIA 6522** (`$0300-$030F`) : Port A/B, `CA2=BC1` / `CB2=BDIR`, timers T1/T2, interruptions IRQ.
  - **PSG AY-3-8910** ([`ay38910.js`](ay38910.js)) : sortie WebAudio vers les haut-parleurs du PC, avec contrôle de volume et mode Muet.
  - **ACIA 6551** (`$031C-$031F`, [`acia6551.js`](acia6551.js)) : console série interactive sous le débogueur avec bascule **Mode Hexa / Texte**, envoi avec `+CR ($0D)` et bouton `Effacer`.
- **Débogueur Pas à Pas & Outils** :
  - **Surlignage fluo** de la ligne source correspondant au `PC` courant (verrouillé au défilement).
  - **`Step Into (F7)`** : exécute une instruction (entre dans les `JSR`).
  - **`Step Over (F8)`** : exécute un `JSR` complet sans entrer dans la sous-routine.
  - **`Jump to ...`** par adresse (`$060D`) ou par nom de label (`joue_sons`).
  - **Moniteur mémoire** configurable (`Start`, `Length`), **Hexdump**, **Désassembleur**, **Export `.TAP`**, onglet **Notes** (référence ULA + OSDK), convertisseur Décimal/Hexa et table ASCII.

---

## 2. Onglet « Exemples ASM »

L'onglet **Exemples ASM** ([`examples.js`](examples.js)) contient 9 exemples prêts à charger ou copier-coller :
1. **Mode TEXT : Texte coloré**
2. **Mode HIRES : Figure colorée (`JSR $EC33`)**
3. **Sons ROM : `ZAP`, `SHOOT`, `EXPLODE`, `PING`** (`$FA9F`, `$FAB5`, `$FACB`, `$FAE1`)
4. **OSDK : Hello World (ASM)**
5. **OSDK : Console Série ACIA 6551**
6. **OSDK : Référence Labels XA**
7. **OSDK : Code en Page Zéro**
8. **OSDK : Inclusion Binaire (`.bin` / HIRES)**
9. **OSDK : Démo 256 octets HIRES**

---

## 3. Structure des fichiers

| Fichier | Rôle |
| :--- | :--- |
| [`index.html`](index.html) | Interface principale (éditeur, écran Oric, débogueur, console 6551, onglet Exemples, Notes) |
| [`style.css`](style.css) | Mise en page, alignement écran/éditeur `484px`, surlignage fluo |
| [`assembler.js`](assembler.js) | Assembleur 6502, ULA TEXT/HIRES, CPU 6502, débogueur `F7`/`F8`, moniteur |
| [`osdk_compat.js`](osdk_compat.js) | Préprocesseur et résolveur d'expressions OSDK / XA (correspondance 1:1 des lignes) |
| [`osdk_assets.js`](osdk_assets.js) | Ressources binaires embarquées pour `.bin` (`picture.bin`) |
| [`via6522.js`](via6522.js) | Émulation MOS 6522 VIA (`$0300-$03FF`) |
| [`ay38910.js`](ay38910.js) | Émulation PSG AY-3-8910 + sortie WebAudio |
| [`acia6551.js`](acia6551.js) | Émulation UART MOS 6551 (`$031C-$031F`) |
| [`basic11b_rom.js`](basic11b_rom.js) | ROM Oric Atmos v1.1b (16 Ko) embarquée pour fonctionnement hors-ligne |
| [`examples.js`](examples.js) | Bibliothèque des 9 exemples ASM |

---

## 4. Utilisation rapide

1. Ouvrez [`index.html`](index.html) dans votre navigateur (directement ou via un serveur HTTP local).
2. Choisissez un exemple dans **Exemples ASM** → **Charger dans l'éditeur** (ou écrivez votre code).
3. Cliquez sur **Assembler**, puis sur **Démarrer** (ou cochez **Debugger (Pas à pas)** et utilisez **`F7`** / **`F8`**).
