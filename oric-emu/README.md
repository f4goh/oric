# Émulateur Oric Atmos + Microdisc — `oric-emu-dsk` (RP2040 VGA 3 bits)

Émulateur **Oric Atmos** avec contrôleur disquette **Microdisc (`.DSK` `MFM_DISK`)** sur **Raspberry Pi Pico (RP2040)** (carte matérielle `versionIA` : sortie **VGA 3 bits (`PIO0`)**, clavier **PS/2**, matrice clavier physique Oric, manette **NES**, lecteur **MicroSD (`SPI0`)**, audio **PWM**, **UART ACIA 6551 / I2C0**).

---

## 1. Caractéristiques principales

- **Contrôleur Microdisc (`.DSK` `MFM_DISK`) sans PSRAM** :
  - Émulation WD1793 + ROM Microdisc (8 Ko en Flash) + Overlay RAM 16 Ko (`$C000-$FFFF`).
  - Streaming **piste par piste sur carte SD** avec tampon SRAM de `6,4 Ko` par lecteur (`A:` / `B:` = `12,8 Ko` au total), écriture et sauvegarde automatique différée sur SD.
- **Vidéo VGA (`PIO0`, `GPIO 0..4`)** : `HSYNC/VSYNC` + RGB 3 bits, avec palettes sélectionnables (**RGB Couleur**, **Vert CRT**, **Ambre CRT**, **Noir & Blanc**).
- **Audio PWM (`GPIO 28`)** : AY-3-8910 (`emu2149`) avec réglage du volume (`25 %..100 %`), mode Muet et filtre passe-bas DC.
- **Stockage MicroSD (`SPI0`, FAT32)** :
  - Disquettes `.DSK` (`A:` : insertion, sauvegarde, éjection, boot Microdisc) et cassettes `.TAP` (`CLOAD` / `CSAVE`, auto-frappe `CLOAD""`).
  - Snapshots `.SNA` (`QUICK.SNA`), captures `.BMP` (`CAPTURE.BMP`) et sauvegarde `/oric.cfg`.
- **Entrées** :
  - **Clavier PS/2 (`PIO1`, `GPIO 14/15`)** (AZERTY FR / QWERTY US) + **matrice clavier physique Oric (`GPIO 5..11`)**.
  - **Manette NES (`PIO1`, `GPIO 22/26/27`)** avec presets (`Flèches`, `ZQSD`, `WASD`, `IJKL`) et mappage bouton par bouton sauvegardé dans `/oric.cfg`.
- **Extensions** : **UART0 ACIA 6551 (`GPIO 12/13`)** et **Bus I2C0 (`GPIO 20/21`)** (scan depuis le moniteur et l'onglet Infos).

---

## 2. Brochage GPIO (`versionIA`)

| Fonction | GPIO RP2040 | Détails |
| :--- | :---: | :--- |
| **VGA Sync (`PIO0`)** | `0, 1` | `HSYNC=0`, `VSYNC=1` |
| **VGA RGB (`PIO0`)** | `2, 3, 4` | `R=2`, `G=3`, `B=4` |
| **Matrice Clavier Oric** | `5..11` | `OUT=5..10` (3 bits col + 3 bits ligne), `IN=11` |
| **UART0 (ACIA 6551)** | `12, 13` | `TX=12`, `RX=13` |
| **Clavier PS/2 (`PIO1`)** | `14, 15` | `DATA=14`, `CLK=15` |
| **Carte MicroSD (`SPI0`)** | `16..19` | `MISO=16`, `CS=17`, `SCK=18`, `MOSI=19` |
| **Bus I2C0** | `20, 21` | `SDA=20`, `SCL=21` |
| **Manette NES (`PIO1`)** | `22, 26, 27` | `CLK=22`, `LATCH=26`, `DATA=27` |
| **LED d'activité** | `25` | LED embarquée Pico |
| **Audio PWM** | `28` | Sortie PWM mono |

---

## 3. Raccourcis & Menus (Clavier PS/2 et Vrai Clavier Oric)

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

- Documentation du Mini-Assembleur Wozniak : [readme_woz.md](file:///home/alecren/Documents/oric/oric-emu-dsk/readme_woz.md)
- Tests unitaires des 56 mnémoniques 6502 : [test_asm_unitaire.md](file:///home/alecren/Documents/oric/oric-emu-dsk/test_asm_unitaire.md)

---

## 4. Compilation et Flashage (PlatformIO)

```bash
cd oric-emu-dsk
pio run
```

- Firmware généré : [oric_rp2040_vga_dsk.uf2](file:///home/alecren/Documents/oric/oric-emu-dsk/oric_rp2040_vga_dsk.uf2)
- Maintenez **BOOTSEL** en branchant le Raspberry Pi Pico puis copiez `oric_rp2040_vga_dsk.uf2` sur le lecteur `RPI-RP2`.
