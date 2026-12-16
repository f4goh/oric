# `simulateurOric-ASM` — Assembleur 6502 & Simulateur Oric Atmos (HTML/JS/CSS)

Simulateur et environnement de développement **Assembleur 6502** dédié à l'**Oric Atmos** en HTML/JS/CSS pur (fonctionne en HTTP ou directement en `file://` grâce à la ROM embarquée).

![Vue générale de simulateurOric-ASM](images/01-interface-generale.png)

---

## 1. Fonctionnalités principales

- **Assembleur 6502 + Compatibilité OSDK / XA** ([`osdk_compat.js`](osdk_compat.js), [`assembler.js`](assembler.js)) :
  - Syntaxe classique (`DCB`, labels `label:`, `*=$0600`) **et** syntaxe OSDK/XA :
    - Préprocesseur `#define`, `#ifdef`, `#ifndef`, `#else`, `#endif`, `#include` / `.include`
    - Commentaires `;` et `//`
    - Blocs locaux `.( ... .)`
    - Labels sans `:` final, `+global`, `&escape`, `@local`, et anonymes `:` / `:+` / `:-`
    - Sections `.zero`, `.text`, `.data` et origine `*=expr`
    - Directives `.byt` / `.byte`, `.word`, `.asc`, `.dsb`, `.bin` (avec `BUILD/picture.bin`, `picture.bin`, `imageComp.s` et `music.s` embarqués dans [`osdk_assets.js`](osdk_assets.js))
    - Opérateurs `<` (octet bas), `>` (octet haut) et expressions arithmétiques (`label+1`, `End-Start`, `$BB80+X+Y*40`)
- **Démarrage réel Oric Atmos + `CLOAD""` virtuel** ([`tape.js`](tape.js), [`basic11b_rom.js`](basic11b_rom.js)) :
  - Démarrage à froid de la ROM Oric Atmos v1.1b jusqu'à l'invite `Ready` (avec mise en cache instantanée), activant l'**IRQ Timer 1 VIA à 10 ms (100 Hz)**, les vecteurs page 2 (`$0244-$0246`) et le scan clavier ROM (`_rom_gtorkb` `$EB78`).
  - Au clic sur **Démarrer**, le programme assemblé est injecté dans un `.TAP` autorun interne et exécuté via un `CLOAD""` virtuel.
- **Émulation matérielle Oric Atmos** :
  - **CPU 6502** cadencé à **1,00 MHz réel** (synchronisé sur `performance.now()`, avec mode `Lent` pour observation).
  - **ULA Vidéo** (`240×224`, affichage `2×` `480×448` pixels nets) : modes **TEXT** (`$BB80-$BFDF`) et **HIRES** (`$A000-$BF3F` + 3 lignes texte `$BF68-$BFDF`), attributs INK/PAPER/ALT/DSIZE/BLINK, inversion vidéo (bit 7), `JSR $EC33` (`HIRES`) / `JSR $EC21` (`TEXT`).
  - **VIA 6522** (`$0300-$030F`, [`via6522.js`](via6522.js)) : Port A/B, `CA2=BC1` / `CB2=BDIR`, timers T1/T2, interruptions IRQ.
  - **PSG AY-3-8910** ([`ay38910.js`](ay38910.js)) : sortie WebAudio vers les haut-parleurs du PC, avec contrôle de volume et mode Muet.
  - **Clavier matriciel 8×8** ([`keyboard.js`](keyboard.js)) : cliquez dans l'écran de l'Oric pour activer la saisie clavier directe (AZERTY) ; appuyez sur **`Échap`** pour libérer le clavier et revenir à l'édition / au débogage.
  - **ACIA 6551** (`$031C-$031F`, [`acia6551.js`](acia6551.js)) : console série interactive sous le débogueur avec bascule **Mode Hexa / Texte**, envoi avec `+CR ($0D)` et bouton `Effacer`.
- **Débogueur Pas à Pas, Points d'arrêt & Moniteur** :
  - **Points d'arrêt** : cliquez sur un numéro de ligne dans la gouttière gauche pour poser/retirer un point d'arrêt.
  - **Surlignage fluo** de la ligne source correspondant au `PC` courant (verrouillé au défilement).
  - **`Step Into (F7)`** : exécute une instruction (entre dans les `JSR`).
  - **`Step Over (F8)`** : exécute un `JSR` complet sans entrer dans la sous-routine.
  - **`Continuer BP (F9)`** : reprend l'exécution jusqu'au point d'arrêt suivant.
  - **`Jump to ...`** par adresse (`$060D`) ou par nom de label.
  - **Moniteur mémoire** configurable (`Start`, `Length`) avec sélecteur de **colonnes (`16`, `32`, `40`)**, **Hexdump**, **Désassembleur**, **Export `.TAP`**, mise en page fixe à 2 colonnes.

![Démo HIRES Monkey Island et débogueur](images/02-demo-hires-debugger.png)

---

## 2. Onglets spécialisés

### Onglet « Exemples ASM » ([`examples.js`](examples.js))
Contient les exemples prêts à charger ou copier-coller :
1. **Mode TEXT : Texte coloré**
2. **Mode HIRES : Figure colorée (`JSR $EC33`)**
3. **Sons ROM : `ZAP`, `SHOOT`, `EXPLODE`, `PING`** (`$FA9F`, `$FAB5`, `$FACB`, `$FAE1`)
4. **OSDK : Hello World (ASM)**
5. **OSDK : Console Série ACIA 6551**
6. **OSDK : Référence Labels XA**
7. **OSDK : Code en Page Zéro**
8. **OSDK : Inclusion Binaire (`.bin` / HIRES)**
9. **OSDK : Démo 256 octets HIRES**
10. **OSDK : Démo HIRES + Musique AY-3-8910 (`main.s`)** — décompression RLE de `imageComp.s` (*The Secret of Monkey Island*) et lecture musicale 50 Hz VIA/AY-3-8910 de `music.s`.

### Onglet « Fichiers (.bin / .s) » (Disque virtuel)
- Zone de glisser-déposer et sélecteur de fichiers pour ajouter/supprimer des fichiers `.bin`, `.s`, `.asm`, `.inc` utilisés par `.bin`, `#include` / `.include` ou liés automatiquement en multi-fichiers OSDK (contient par défaut `BUILD/picture.bin`, `picture.bin`, `imageComp.s` et `music.s`).

![Onglet Fichiers (.bin / .s)](images/03-onglet-fichiers.png)

### Onglet « Éditeur Charset »
- Sélection de la banque mémoire (`TEXT Standard $B400`, `TEXT Alternatif $B800`, `HIRES Standard $9800`, `HIRES Alternatif $9C00`).
- Grille des 96 caractères (`$20` à `$7F`) avec aperçu en direct et éditeur pixel 6×8 (clic gauche = allumer, clic droit = effacer, **Effacer**, **Inverser**) modifiant directement la RAM Oric avec rafraîchissement instantané de l'écran.
- Export complet ou par plage (`De $20 à $7F`) au format `.byt` (copier ou télécharger en `.s`).

![Onglet Éditeur Charset](screenshots/04-editeur-charset.png)

### Onglet « Notes »
- Aide-mémoire des attributs ULA, registres VIA 6522 / ACIA 6551, routines ROM Atmos et syntaxe OSDK/XA.

---

## 3. Structure des fichiers

| Fichier | Rôle |
| :--- | :--- |
| [`index.html`](index.html) | Interface principale (éditeur, écran Oric, débogueur, console 6551, onglets Exemples, Fichiers, Éditeur Charset, Notes) |
| [`style.css`](style.css) | Mise en page fixe à 2 colonnes, gouttière breakpoints, surlignage fluo, styles disque virtuel & éditeur charset |
| [`assembler.js`](assembler.js) | Assembleur 6502, ULA TEXT/HIRES, CPU 6502, boot ROM + `CLOAD""` virtuel, débogueur `F7`/`F8`/`F9`, moniteur `16`/`32`/`40` |
| [`osdk_compat.js`](osdk_compat.js) | Préprocesseur, inclusion/liaison multi-fichiers et résolveur d'expressions OSDK / XA |
| [`osdk_assets.js`](osdk_assets.js) | Ressources embarquées (`BUILD/picture.bin`, `picture.bin`, `imageComp.s`, `music.s`) |
| [`via6522.js`](via6522.js) | Émulation MOS 6522 VIA (`$0300-$03FF`) + snapshot état complet |
| [`ay38910.js`](ay38910.js) | Émulation PSG AY-3-8910 + sortie WebAudio |
| [`acia6551.js`](acia6551.js) | Émulation UART MOS 6551 (`$031C-$031F`) |
| [`keyboard.js`](keyboard.js) | Matrice clavier 8×8 Oric Atmos (AZERTY/QWERTY + frappe automatique) |
| [`tape.js`](tape.js) | Lecteur cassette `.TAP` virtuel pour `CLOAD""` |
| [`basic11b_rom.js`](basic11b_rom.js) | ROM Oric Atmos v1.1b (16 Ko) embarquée pour fonctionnement hors-ligne |
| [`examples.js`](examples.js) | Bibliothèque des exemples ASM (incluant [`main.s`](main.s)) |
| [`main.s`](main.s), [`imageComp.s`](imageComp.s), [`music.s`](music.s) | Sources OSDK de l'exemple 10 (décompression HIRES + musique AY-3-8910) |

---

## 4. Utilisation rapide

1. Ouvrez [`index.html`](index.html) dans votre navigateur (directement ou via un serveur HTTP local).
2. Choisissez un exemple dans **Exemples ASM** → **Charger dans l'éditeur** (par exemple l'exemple 10 `main.s`, qui utilise `imageComp.s` et `music.s` présents dans **Fichiers (.bin / .s)**).
3. Cliquez sur **Assembler**, puis sur **Démarrer**.
4. Pour saisir au clavier dans l'Oric, cliquez sur l'écran Oric (bordure verte active) ; appuyez sur **`Échap`** pour sortir.
5. Pour déboguer, cliquez sur un numéro de ligne pour poser un point d'arrêt, puis utilisez **`F7`** (*Step Into*), **`F8`** (*Step Over*) et **`F9`** (*Continuer BP*).
