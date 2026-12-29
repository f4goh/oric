# Mini-Assembleur 6502 « Wozniak » pour Oric Atmos

Intégration d'un **Mini-Assembleur 6502 interactif** inspiré du célèbre *Mini-Assembler* de Steve Wozniak (Apple II), adapté aux routines ROM de l'**Oric Atmos v1.1** et directement intégré au **Mini-Moniteur (`F3`)**.

Firmwares prêts à flasher :
- Carte F4GOH Oric : [uf2_firmware/oric_rp2040_vga_dsk.uf2](uf2_firmware/oric_rp2040_vga_dsk.uf2)
- Carte Pico-56 : [uf2_firmware/carte_pico56_oric_vga_dsk.uf2](uf2_firmware/carte_pico56_oric_vga_dsk.uf2)

| Saisie en mode Assembleur (`A 0500`) | Vérification au Désassembleur (`D 0500`) | Exécution en BASIC (`CALL #500`) |
| :---: | :---: | :---: |
| ![asm01](images/asm01.png) | ![asm02](images/asm02.png) | ![asm03](images/asm03.png) |

---

## 1. Accès rapide depuis le Moniteur (`F3`)

1. Appuyez sur **`F3`** pour ouvrir le Mini-Moniteur 6502.
2. Tapez **`A 0500`** (ou **`ASM 0500`**) pour entrer dans le Mini-Assembleur à l'adresse `$0500` (en RAM libre Oric).
   - Sans adresse (`A`), il démarre à l'adresse courante du désassembleur (`0600` par défaut).
3. Le prompt passe de `>` à **`0500:`** (adresse courante d'assemblage).
4. Tapez vos instructions ligne par ligne + **`Entrée`**. Chaque instruction est immédiatement assemblée et écrite en RAM Oric.
5. Pour quitter le mode assembleur et revenir au moniteur :
   - Appuyez sur **`Entrée`** sur une ligne vide, ou tapez **`.`**, **`Q`**, **`X`**, ou **`ESC`**.
6. De retour dans le moniteur :
   - Le désassembleur se place automatiquement à l'adresse de début : tapez **`D`** (ou `D 0500`) pour vérifier le code désassemblé depuis la RAM.
   - Quittez le moniteur avec **`Q`** ou **`F12`**.
7. En **BASIC Oric**, exécutez votre programme avec **`CALL #0500`** (ou en décimal `CALL 1280`).

> **Astuce clavier :** En mode Moniteur / Assembleur, les touches `Shift` et `AltGr` (en AZERTY FR ou QWERTY US) permettent de taper `#`, `$`, `(`, `)`, `,`, `;`, `'`, `"`, `=`, `*`.

---

## 2. Syntaxe complète de l'assembleur

- **Insensible à la casse** : `lda #$41` et `LDA #$41` sont équivalents.
- **Hexadécimal par défaut** (style Apple II Woz) : le préfixe `$` est **optionnel** (`LDA #$41` = `LDA #41`, `STA $BB80` = `STA BB80`).
- **Commentaires** : tout ce qui suit `;` (hors guillemets) est ignoré (`LDA #$41 ; lettre A`).
- **Littéral caractère** : `#'A'` donne l'octet ASCII `$41` (`LDA #'A'`).
- **Sauts relatifs automatiques (`BPL`, `BMI`, `BVC`, `BVS`, `BCC`, `BCS`, `BNE`, `BEQ`)** :
  - On indique **l'adresse cible absolue** (ex : `BNE 0504` ou `BNE $0504`).
  - L'assembleur calcule automatiquement le déplacement relatif signé `cible - (PC + 2)` et vérifie qu'il tient dans `[-128 .. +127]`.
- **Sélection Page Zéro / Absolu** :
  - `LDA $10` ou `LDA 10` (1 ou 2 chiffres `<= FF`) utilise le mode Page Zéro (`A5 10`).
  - `LDA $0010` (4 chiffres) ou toute adresse `>= $0100` utilise le mode Absolu (`AD 10 00`).

### Modes d'adressage 6502 supportés (13 modes, 56 mnémoniques, 151 opcodes)

| Mode | Syntaxe | Exemple |
| :--- | :--- | :--- |
| **Implied** | `MNEM` | `RTS`, `NOP`, `INX`, `CLC` |
| **Accumulator** | `MNEM` ou `MNEM A` | `ASL`, `ASL A`, `LSR A`, `ROL`, `ROR A` |
| **Immediate** | `MNEM #$xx` / `#xx` / `#'c'` | `LDA #$41`, `LDX #00`, `CMP #'A'` |
| **Zero Page** | `MNEM $xx` / `xx` | `LDA $10`, `STA 80` |
| **Zero Page,X** | `MNEM $xx,X` | `LDA $10,X` |
| **Zero Page,Y** | `MNEM $xx,Y` | `LDX $10,Y`, `STX $10,Y` |
| **Absolute** | `MNEM $xxxx` / `xxxx` / `SYM` | `STA $BB80`, `JSR CLS`, `JMP 0500` |
| **Absolute,X** | `MNEM $xxxx,X` | `STA $BB80,X`, `LDA SCREEN,X` |
| **Absolute,Y** | `MNEM $xxxx,Y` | `LDA $BB80,Y` |
| **Indirect** | `MNEM ($xxxx)` | `JMP ($FFFC)` |
| **Indexed Indirect** | `MNEM ($xx,X)` | `LDA ($20,X)` |
| **Indirect Indexed** | `MNEM ($xx),Y` | `LDA ($20),Y` |
| **Relative** | `Bxx $xxxx` (cible absolue) | `BNE $0504`, `BEQ 0512` |

### Directives disponibles en mode Assembleur

| Directive | Effet | Exemple |
| :--- | :--- | :--- |
| `ORG <addr>` ou `*=<addr>` | Change l'adresse courante d'assemblage | `ORG 0600` |
| `DFB <b1>[,b2...]` (ou `.BYTE`, `FCB`) | Écrit 1 à 16 octets bruts en RAM | `DFB 4F,52,49,43,00` |
| `ASC "TEXTE"` (ou `.TEXT`) | Écrit une chaîne ASCII en RAM | `ASC "ORIC!"` |
| `?` ou `H` | Affiche l'aide et les symboles ROM Oric | `?` |
| `.` ou `Q` ou `Entrée` vide | Quitte le mode assembleur -> Moniteur | `.` |

---

## 3. Routines ROM Oric Atmos v1.1 intégrées

Ces symboles sont reconnus directement dans le Mini-Assembleur (sans `$`) :

| Symbole | Adresse | Équivalent Apple II | Rôle sur Oric Atmos |
| :--- | :---: | :--- | :--- |
| **`CLS`** | `$CCCE` | `HOME` (`$FC58`) | Efface l'écran texte et replace le curseur en haut à gauche |
| **`PRINT`** / **`COUT`** | `$F77C` | `COUT` (`$FDED`) | Affiche le caractère ASCII contenu dans `A` (gère `$0D` CR, `$0A` LF, `$0C` CLS) |
| **`GETKEY`** / **`RDKEY`** | `$EB78` | `RDKEY` (`$FD0C`) | Lecture clavier non bloquante (`N=1` si touche pressée, ASCII dans `A`) |
| **`GETCHAR`** | `$023B` | — | Vecteur ROM lecture caractère clavier |
| **`TEXT`** | `$EC21` | `TEXT` (`$FB2F`) | Passe l'Oric en mode Texte (`40×28` à `$BB80`) |
| **`HIRES`** | `$EC33` | `HGR` (`$F3E2`) | Passe l'Oric en mode HIRES (`240×200` + 3 lignes texte) |
| **`CURSET`** | `$F0C8` | `HPLOT` | Positionne le curseur HIRES |
| **`CURMOV`** | `$F0FD` | — | Déplacement relatif du curseur HIRES |
| **`DRAW`** | `$F110` | — | Trace un segment HIRES |
| **`CHAR`** | `$F12D` | — | Affiche un caractère en mode HIRES |
| **`PAPER`** | `$F204` | — | Change la couleur de fond |
| **`INK`** | `$F210` | — | Change la couleur d'encre |
| **`CIRCLE`** | `$F37F` | — | Trace un cercle en HIRES |
| **`EXPLODE`** | `$FACB` | — | Effet sonore explosion (AY-3-8910) |
| **`ZAP`** | `$FAE1` | — | Effet sonore laser / zap |
| **`SHOOT`** | `$FB14` | — | Effet sonore tir |
| **`PING`** | `$FB2A` | `BELL` (`$FBDD`) | Effet sonore ping / cloche |
| **`SOUND`** | `$FA86` | — | Envoi bloc registres AY-3-8910 (`X`=lo, `Y`=hi) |
| **`SCREEN`** / **`SCR`** | `$BB80` | `$0400` | Début de la mémoire vidéo texte (`40×28`) |
| **`HIRESRAM`** | `$A000` | `$2000` | Début de la mémoire vidéo HIRES |

---

## 4. Exemple complet : afficher des lettres directement en mémoire vidéo (`$BB80`)

Cet exemple écrit **`ORIC`** en haut à gauche de l'écran texte (`$BB80`..`$BB83`, juste après les 2 colonnes d'attributs ou à partir de `$BB82` si l'on veut conserver d'éventuels attributs, ici directement à partir de `$BB80`), fait un `PING` et revient au BASIC.

### Étape 1 : Entrer dans le Mini-Assembleur
Appuyez sur **`F3`**, puis tapez :
```text
A 0500
```

### Étape 2 : Saisir le programme ligne par ligne

```asm
0500: LDX #00
0502: LDA 0512,X
0505: BEQ 050E
0507: STA BB80,X
050A: INX
050B: BNE 0502
050D: NOP
050E: JSR PING
0511: RTS
0512: ASC "ORIC WOZ!"
051B: DFB 00
```
*(Appuyez ensuite sur **`Entrée`** sur une ligne vide pour quitter le mode assembleur.)*

> **Remarque sur les sauts :**
> - En `0505: BEQ 050E`, la cible absolue est `$050E` → l'assembleur calcule automatiquement `050E - (0505 + 2) = +$07` (`F0 07`).
> - En `050B: BNE 0502`, la cible absolue est `$0502` → l'assembleur calcule automatiquement `0502 - (050B + 2) = -$0B` (`D0 F5`).

### Étape 3 : Vérifier en mode désassembleur
De retour dans le moniteur, tapez **`D 0500`**. Vous devez voir :
```text
0500 A2 00    LDX #$00
0502 BD 12 05 LDA $0512,X
0505 F0 07    BEQ $050E
0507 9D 80 BB STA $BB80,X
050A E8       INX
050B D0 F5    BNE $0502
050D EA       NOP
050E 20 2A FB JSR $FB2A
0511 60       RTS
```

### Étape 4 : Exécuter depuis le BASIC Oric
Quittez le moniteur avec **`Q`** (ou **`F12`**), puis en BASIC :
```basic
CALL #0500
```
Les lettres **`ORIC WOZ!`** s'affichent immédiatement en haut à gauche de l'écran (`$BB80`) accompagnées du son **PING** !

---

## 5. Exemple bonus avec les routines ROM (`CLS`, `PRINT`, `ZAP`)

Efface l'écran (`CLS`), affiche `'A'` via `PRINT`, joue `ZAP`, et revient au BASIC :
```asm
A 0600
JSR CLS
LDA #'A'
JSR PRINT
JSR ZAP
RTS
```
Puis en BASIC : `CALL #0600`.
