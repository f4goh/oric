# Émulateur ORIC Atmos VGA + Microdisc sur RP2040 (`oric-emu`)

## Genèse & Évolution du projet

Ce projet est un émulateur **Oric Atmos** complet sur microcontrôleur **Raspberry Pi Pico (RP2040)** avec sortie vidéo **VGA** générée par PIO.

1. **Point de départ — Carte [Pico-56](https://github.com/visrealm/pico-56) (`src/carte_pico56`)** :
   Le projet a d'abord été développé sur la carte **Pico-56** (VGA 12 bits RGB `4-4-4` `640×480 @ 60 Hz`, audio Dual PWM mono sur `GPIO 20/21`, clavier PS/2, manette NES, lecteur MicroSD `SPI0`).
2. **Évolution — Carte dédiée Oric (`src/carte_f4goh`)** :
   Un PCB spécifique (**Oric-Emu / F4GOH**) a ensuite été conçu autour du RP2040 pour coller aux besoins de l'Oric Atmos et ajouter les périphériques absents de la Pico-56 :
   - **Connecteur clavier physique Oric Atmos** (matrice 8×8 sur `GPIO 5..11` via 74HCT138) en plus du clavier PS/2,
   - **Interface série ACIA 6551** (`UART0` sur `GPIO 12/13` : `LLIST` / `LPRINT` / terminal série à 115200 bauds),
   - **Bus I²C0** (`GPIO 20/21`, scan et accès depuis le moniteur / BASIC),
   - **VGA 3 bits** (`GPIO 0..4`) avec palettes sélectionnables (**RGB Couleur**, **Vert CRT**, **Ambre CRT**, **Noir & Blanc**),
   - **Audio PWM mono** dédié sur `GPIO 28`.

Les **deux cartes** partagent désormais le même cœur d'émulation à jour : **Microdisc (`.DSK` `MFM_DISK`) sans PSRAM**, **streaming `.TAP` multi-blocs**, **Configurateur OSD (`F4`)**, **Mini-Moniteur 6502 (`F3`)** et **Mini-Assembleur Wozniak (`A`)**.

| Carte dédiée Oric (`carte_f4goh`) | Carte d'origine (`carte_pico56`) |
| :---: | :---: |
| ![oric-emu-pcb](images/oric-emu-pcb.jpg) | ![pico56](images/pico56.png) |

---

## Firmwares prêts à flasher (`uf2_firmware/`)

| Carte cible | Sources PlatformIO | Firmware `.uf2` | Vidéo & Audio | Extensions |
| :--- | :--- | :--- | :--- | :--- |
| **Carte F4GOH Oric** *(recommandée)* | [src/carte_f4goh](src/carte_f4goh/README.md) | [oric_rp2040_vga_dsk.uf2](uf2_firmware/oric_rp2040_vga_dsk.uf2) | VGA 3 bits (`GP0..4`) + palettes CRT, PWM mono (`GP28`) | Clavier Oric (`GP5..11`), UART ACIA 6551 (`GP12/13`), I²C0 (`GP20/21`), PS/2, NES, SD |
| **Carte Pico-56** | [src/carte_pico56](src/carte_pico56/README.md) | [carte_pico56_oric_vga_dsk.uf2](uf2_firmware/carte_pico56_oric_vga_dsk.uf2) | VGA 12 bits RGB `4-4-4` (`GP0..13`), Dual PWM mono (`GP20/21`) | PS/2, NES, SD *(sans clavier Oric, sans UART, sans I²C)* |

### Flashage d'un fichier `.uf2`

Maintenez le bouton **BOOTSEL** du Raspberry Pi Pico enfoncé tout en le branchant en USB au PC. Un lecteur **`RPI-RP2`** apparaît : glissez-déposez simplement le fichier `.uf2` correspondant à votre carte. Le Pico redémarre automatiquement sur l'émulateur.

![demarrage](images/img04.png)

---

## Brochage GPIO détaillé des deux cartes

### Carte F4GOH Oric (`src/carte_f4goh`)

| Fonction | GPIO RP2040 | Détails |
| :--- | :---: | :--- |
| **VGA Sync (`PIO0`)** | `0, 1` | `HSYNC=0`, `VSYNC=1` |
| **VGA RGB 3 bits (`PIO0`)** | `2, 3, 4` | `R=2`, `G=3`, `B=4` |
| **Matrice Clavier Oric** | `5..11` | `OUT=5..10` (3 bits colonne + 3 bits ligne via 74HCT138), `IN=11` |
| **UART0 (ACIA 6551)** | `12, 13` | `TX=12`, `RX=13` (115200 bauds, `LLIST`/`LPRINT`/terminal) |
| **Clavier PS/2 (`PIO1`)** | `14, 15` | `DATA=14`, `CLK=15` (AZERTY FR / QWERTY US) |
| **Carte MicroSD (`SPI0`)** | `16..19` | `MISO=16`, `CS=17`, `SCK=18`, `MOSI=19` |
| **Bus I²C0** | `20, 21` | `SDA=20`, `SCL=21` (scan moniteur `I2C` & BASIC `!I2CW`/`!I2CR`) |
| **Manette NES (`PIO1`)** | `22, 26, 27` | `CLK=22`, `LATCH=26`, `DATA=27` |
| **LED d'activité** | `25` | LED embarquée Pico (activité SD) |
| **Audio PWM** | `28` | Sortie PWM mono (AY-3-8910) |

### Carte Pico-56 (`src/carte_pico56`)

| Fonction | GPIO RP2040 | Détails |
| :--- | :---: | :--- |
| **VGA Sync (`PIO0`)** | `0, 1` | `HSYNC=0`, `VSYNC=1` |
| **VGA RGB 12 bits (`PIO0`)** | `2..13` | 4 bits par couleur (`B`, `G`, `R` — `640×480 @ 60 Hz` doublé `320×240`) |
| **Clavier PS/2 (`PIO1`)** | `14, 15` | `DATA=14`, `CLK=15` (AZERTY FR / QWERTY US) |
| **Carte MicroSD (`SPI0`)** | `16..19` | `MISO=16`, `CS=17`, `SCK=18`, `MOSI=19` (`SD_SCK_MHZ(16)`) |
| **Audio Dual PWM Mono** | `20, 21` | Même signal mono sur les deux voies PWM (même slice) |
| **Manette NES (`PIO1`)** | `22, 26, 27` | `CLK=22`, `LATCH=26`, `DATA=27` |
| **LED d'activité** | `25` | LED embarquée Pico |

#### Adaptations logicielles spécifiques à la Pico-56
- **VIA 6522 (`via6522.c`)** : le strobe imprimante (`uart_putc(uart0, ...)` sur front descendant de `PB4`) est conditionné à `#ifdef PIN_UART_TX` (`GPIO 12/13` étant affectés au VGA), évitant tout blocage sur les jeux multi-blocs (*Harrier Attack*, *Frelon*, *Scuba Dive*).
- **Pilote VGA 12 bits (`vga.c`)** : buffers de scanline statiques alignés (`s_rgbBufferEven` / `s_rgbBufferOdd`), boucle `vgaLoop` exécutée en RAM (`__time_critical_func`) et suppression du diviseur matériel dans l'IRQ DMA.
- **Carte MicroSD (`bus.c`, `arduino_hal.cpp`)** : initialisation `SPI0` à `16 MHz` (`SD_SCK_MHZ(16)`) après `videoInit()`.

---

## Fonctionnalités communes

### 1. Contrôleur disquette Microdisc (`.DSK` `MFM_DISK`) sans PSRAM
- Émulation **WD1793** + ROM Microdisc (8 Ko en Flash) + **Overlay RAM 16 Ko (`$C000-$FFFF`)**.
- **Streaming piste par piste sur carte SD** (`6,4 Ko` en SRAM par lecteur, soit `12,8 Ko` au total) : fonctionne dans les `264 Ko` de SRAM du RP2040 sans PSRAM externe.
- Ouverture en mode `"r+"` (lecture/écriture sans troncature), écriture directe sur SD et auto-sauvegarde différée (`microdisc_autoflush`).

### 2. Streaming `.TAP` multi-blocs & `CSAVE`
- Chargement rapide `.TAP` en streaming (`512 o` de cache secteur) avec prise en charge complète des programmes **multi-blocs** (*Frelon*, *Harrier Attack*, *Scuba Dive*, etc.) et sauvegarde **`CSAVE`** sur MicroSD.
- Auto-frappe **`CLOAD""`** directement depuis le menu OSD.

### 3. Configurateur OSD intégré (`F4` / `F11` / `F12` ou `Select + Start` NES)
Plus besoin de fichiers `.csv` par jeu ni de configurateur web externe : tout se règle à l'écran et est sauvegardé dans **`/oric.cfg`** sur la carte SD :
- **`1:FIC`** : insertion / sauvegarde / éjection `.DSK` (`A:`), boot Microdisc, navigateur `.TAP`, auto-`CLOAD""`, captures `.BMP` (`CAPTURE.BMP`), snapshots `.SNA` (`QUICK.SNA`).
- **`2:CFG`** : mode machine (**Atmos Simple (TAP)** / **Atmos Microdisc**), clavier **AZERTY FR / QWERTY US**, palette vidéo *(carte F4GOH)*, muet / volume (`25 %..100 %`) / filtre DC audio, preset manette NES.
- **`3:INF`** : informations système, état SD, scan I²C0 *(carte F4GOH)*, état manette NES en direct.
- **`4:PAD`** : mappage personnalisé bouton par bouton de la manette NES vers n'importe quelle touche Oric.


### 4. Raccourcis & Menus (Clavier PS/2 et Vrai Clavier Oric)

L'émulateur, le **Configurateur OSD** et le **Mini-Moniteur / Mini-Assembleur Woz** sont entièrement pilotables **sans clavier PS/2** depuis le **vrai clavier Oric Atmos** (`GPIO 5..11`) :

| Clavier PS/2 | Vrai Clavier Oric | Action |
| :--- | :--- | :--- |
| **F1** | **`FUNC + 1`** ou **`CTRL + 1`** | Envoi d'une interruption **NMI** |
| **F2** | **`FUNC + 2`** ou **`CTRL + 0`** *(ou `CTRL + 2`)* | **Reset** de l'Oric Atmos |
| **F3** | **`FUNC + 3`** ou **`CTRL + 3`** | Ouvre le **Mini-Moniteur / Débogueur 6502** (`A [addr]` Mini-Assembleur Woz, `M`, `D`, `R`, `S`, `G`, `MM`, `F`, `FR`, `FW`, `SNS`, `SNL`, `BMP`, `I2C`, `DIR`, `TAPE`, `RESET`) |
| **F4 / F11 / F12** | **`FUNC + 4`** ou **`CTRL + 9`** *(ou `CTRL + 4` / `Select+Start` NES)* | Ouvre le **Configurateur OSD** (`1:FIC` `.DSK`/`.TAP`/Snap/BMP, `2:CFG` Mode/Clavier/Palette/Audio, `3:INF` Infos & scan I2C0, `4:PAD` Manette NES) |
| **TAB** | **`FUNC + Flèche Droite`** ou **`CTRL + Flèche Droite`** | Changer d'onglet dans le Configurateur OSD |
| **ESC** | **`ESC`** | Quitter le menu, le navigateur ou le mode Assembleur / Moniteur |
| **Flèches / Entrée / Backspace** | **Flèches / `RETURN` / `DEL`** | Naviguer, valider et saisir les commandes du Moniteur / Assembleur |


| Onglet `1:FIC` | Onglet `2:CFG` | Onglet `PAD` (Mapping NES) |
| :---: | :---: | :---: |
| ![img06](images/img06.png) | ![img07](images/img07.png) | ![img10](images/img10.png) |

*(Note : ces captures proviennent de la maquette RP2350 ; sur RP2040, les onglets sont `1:FIC`, `2:CFG`, `3:INF`, `4:PAD` sans les options PSRAM/USB-Host.)*

### 5. Mini-Moniteur 6502 (`F3`) & Mini-Assembleur Wozniak (`A [addr]`)
Le moniteur intégré (`F3`) inclut un **Mini-Assembleur 6502 interactif** inspiré de celui de Steve Wozniak (Apple II), adapté aux routines ROM de l'Oric Atmos (`CLS`, `PRINT`, `GETKEY`, `HIRES`, `TEXT`, `ZAP`, `EXPLODE`, `SHOOT`, `PING`, etc.) avec calcul automatique des sauts relatifs :

- Documentation complète & exemple vidéo `$BB80` : **[readme_woz.md](readme_woz.md)**
- Tests unitaires (56 mnémoniques / 13 modes) : **[test_asm_unitaire.md](test_asm_unitaire.md)**

| Aide du Moniteur (`H`) | Mode Assembleur (`A 0500`) | Désassemblage (`D 0500`) |
| :---: | :---: | :---: |
| ![img05](images/img05.png) | ![asm01](images/asm01.png) | ![asm02](images/asm02.png) |

Exécution directe depuis le BASIC Oric via `CALL #0500` :

![asm03](images/asm03.png)

---

## Raccourcis & Commandes du Moniteur (`F3`)

| Touche / Combinaison | Action |
| :--- | :--- |
| **`F1`** | Envoi d'une interruption **NMI** |
| **`F2`** | **Reset** à froid de l'Oric Atmos |
| **`F3`** | Ouvre le **Mini-Moniteur / Débogueur 6502** |
| **`F4` / `F11` / `F12`** *(ou `Select + Start` NES)* | Ouvre le **Configurateur OSD** |

Commandes du Moniteur (`F3`) :
- `H` / `?` : Aide
- `A [addr]` / `ASM [addr]` : Entrer dans le **Mini-Assembleur Wozniak** (`Entrée` vide, `.`, `Q` ou `ESC` pour revenir au moniteur)
- `M <addr>` : Dump mémoire hex/ASCII (25 lignes, `Entrée` pour continuer)
- `D <addr>` : Désassembleur 6502 + tags I/O Oric (`Entrée` pour continuer)
- `R` / `S` / `G [addr]` : Registres CPU/VIA/TAP, Pas-à-pas, Continuer l'exécution
- `MM <addr> <v...>` / `F <addr> <n> <v>` : Modifier / Remplir une zone RAM
- `FW <addr> <n> <f>` / `FR <addr> <f>` : Sauver / Charger un bloc binaire `.BIN` sur SD
- `SNS <f>` / `SNL <f>` : Sauver / Charger un snapshot `.SNA`
- `BMP <f>` : Capture d'écran en `.BMP`
- `I2C` *(carte F4GOH)* / `DIR` / `TAPE` / `RESET` / `Q`

---

## Périphériques, Prototype & Captures

| Clavier physique Oric | Manette NES | Prototype |
| :---: | :---: | :---: |
| ![clavier](images/clavier.jpg) | ![nes](images/nes.png) | ![proto](images/proto.jpg) |

| | |
| :---: | :---: |
| ![DEASM](images/DEASM.png) | ![DEBUT](images/DEBUT.png) |
| ![DUMP](images/DUMP.png) | ![MUSH](images/MUSH.png) |
| ![TOMB](images/TOMB.png) | ![XENON](images/XENON.png) |

---

## Matériel, Schéma & Nomenclature (Carte F4GOH)

![sch](schematics/oric_emu.png)

![board](images/oric-emu-board.png)

### BOM (Carte F4GOH Oric-Emu)

| Catégorie | Qté | Références | Valeur / Composant |
| :--- | :---: | :--- | :--- |
| Résistance | 3 | R1-R3 | 100 Ω |
| Résistance | 2 | R4, R5 | 68 Ω |
| Résistance | 5 | R6, R9, R10, R12, R14 | 1 kΩ |
| Résistance | 3 | R7, R15, R16 | 10 kΩ |
| Résistance | 1 | R8 | 47 kΩ |
| Résistance | 2 | R11, R13 | 2 kΩ |
| Condensateur | 5 | C1, C3, C5, C7, C8 | 100 nF |
| Condensateur | 2 | C2, C4 | 100 µF |
| Condensateur | 1 | C6 | 10 µF |
| Circuit intégré | 1 | U1 | RPI_PICO |
| Circuit intégré | 1 | U2 | 74HCT138 |
| Transistor | 2 | Q1, Q2 | BC848B |
| Diode | 1 | D1 | LED1206 |
| Divers | 1 | BP_RAZ | BP |
| Divers | 2 | J1, J5 | CONN-SIL6 |
| Divers | 1 | J2 | SIL-100-15 |
| Divers | 1 | J3 | SIL-100-02 |
| Divers | 1 | J4 | CONN-SIL15 |
| Divers | 1 | J6 | PS/2 |
| Divers | 1 | J7 | I²C0 |
| Divers | 1 | J8 | CONN-SIL7 |
| Divers | 1 | J9 | CONN-SIL3 |
| Divers | 1 | J10 | PADS |
| Divers | 4 | PT1-PT4 | ENTRETOISE |

---

## Compilation (PlatformIO)

```bash
# Pour la carte F4GOH Oric :
cd src/carte_f4goh && pio run

# Pour la carte Pico-56 :
cd src/carte_pico56 && pio run
```
