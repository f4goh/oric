# Émulateur Oric Atmos + Microdisc — `carte_pico56_new_dsk` (RP2040 VGA 12 bits)

Portage pour la carte **RP2040 `carte_pico56`** (VGA 12 bits RGB `4-4-4`, Dual PWM Mono, PS/2, NES, MicroSD) avec contrôleur disquette **Microdisc (`.DSK` `MFM_DISK`) sans PSRAM**, menu configurateur complet (`F4`), moniteur système (`F3`), cassettes `.TAP` et mappage personnalisé NES.

---

## 1. Caractéristiques principales

- **Contrôleur Microdisc (`.DSK` `MFM_DISK`) sans PSRAM** :
  - Émulation WD1793 + ROM Microdisc (8 Ko en Flash) + Overlay RAM 16 Ko (`$C000-$FFFF`).
  - Streaming **piste par piste sur carte SD** (`6,4 Ko` par lecteur en SRAM, écriture en mode `"r+"` sans troncature et auto-sauvegarde différée).
- **Vidéo VGA 12 bits (`PIO0`, `640×480 @ 60 Hz` doublé `320×240`, zone Oric `240×224`)** : RGB natif de l'Oric (4 bits par composante B/G/R sur `GPIO 2..13`).
- **Audio Dual PWM Mono (`GPIO 20 & 21`)** : émulation AY-3-8910 (`emu2149`) avec réglage du volume (`25 %..100 %`), mode Muet et filtre passe-bas DC depuis le menu.
- **Stockage MicroSD (`SPI0`, FAT32)** :
  - Disquettes `.DSK` (`A:` : insertion, sauvegarde, éjection, boot Microdisc) et cassettes `.TAP` (`CLOAD` / `CSAVE`), auto-frappe `CLOAD""`.
  - Snapshots `.SNA` (`QUICK.SNA`) et captures d'écran `.BMP` (`CAPTURE.BMP`).
  - Sauvegarde de la configuration dans `/oric.cfg`.
- **Entrées** :
  - **Clavier PS/2 (`PIO1`, `GPIO 14/15`)** avec support **AZERTY FR / QWERTY US**.
  - **Manette NES (`PIO1`, `GPIO 22/26/27`)** avec presets rapides (`Flèches`, `ZQSD`, `WASD`, `IJKL`) et affectation personnalisée bouton par bouton (sans fichier `.csv`).
- *(Pas d'UART 6551 physique ni d'I2C sur cette carte.)*

---

## 2. Brochage GPIO (`carte_pico56`)

| Fonction | GPIO RP2040 | Détails |
| :--- | :---: | :--- |
| **VGA Sync (`PIO0`)** | `0, 1` | `HSYNC=0`, `VSYNC=1` |
| **VGA RGB 12 bits (`PIO0`)** | `2..13` | 4 bits par couleur (`B`, `G`, `R`) |
| **Clavier PS/2 (`PIO1`)** | `14, 15` | `DATA=14`, `CLK=15` |
| **Carte MicroSD (`SPI0`)** | `16..19` | `MISO=16`, `CS=17`, `SCK=18`, `MOSI=19` |
| **Audio Dual PWM Mono** | `20, 21` | Même signal mono sur les deux voies PWM |
| **Manette NES (`PIO1`)** | `22, 26, 27` | `CLK=22`, `LATCH=26`, `DATA=27` |
| **LED d'activité** | `25` | LED embarquée Pico |

---

## 3. Raccourcis & Menus

| Touche / Combinaison | Action |
| :--- | :--- |
| **F1** | Envoi d'une interruption **NMI** |
| **F2** | **Reset** de l'Oric Atmos |
| **F3** | Ouvre le **Mini-Moniteur / Débogueur 6502** complet (`A [addr]` Mini-Assembleur Woz, `M`, `D`, `R`, `S`, `G`, `MM`, `F`, `FR`, `FW`, `SNS`, `SNL`, `BMP`, `DIR`, `TAPE`, `RESET`) |
| **F4 / F11 / F12** ou **Select + Start** (NES) | Ouvre le **Configurateur OSD** (`1:FIC` `.TAP`/Snap/BMP, `2:CFG` Clavier/Audio, `3:INF` Infos système, `4:PAD` Manette NES) |

- Documentation du Mini-Assembleur Wozniak : [readme_woz.md](../../readme_woz.md)
- Tests unitaires des 56 mnémoniques 6502 : [test_asm_unitaire.md](../../test_asm_unitaire.md)

---

## 4. Compilation et Flashage (PlatformIO)

```bash
cd src/carte_pico56
pio run
```

- Firmware généré : [carte_pico56_oric_vga_dsk.uf2](../../uf2_firmware/carte_pico56_oric_vga_dsk.uf2)
- Maintenez **BOOTSEL** en branchant le Raspberry Pi Pico puis copiez `carte_pico56_oric_vga_dsk.uf2` sur le lecteur `RPI-RP2`.

---

## 5. Adaptations et correctifs spécifiques (`carte_pico56`)

- **VIA 6522 (`via6522.c`)** : le strobe imprimante (`uart_putc(uart0, ...)` sur front descendant de `PB4`) est conditionné à `#ifdef PIN_UART_TX` (`GPIO 12/13` étant affectés au VGA), évitant tout blocage sur les jeux multi-blocs (`Harrier Attack`, `Frelon`, `Scuba Dive`).
- **Pilote VGA 12 bits (`vga.c`)** : buffers de scanline statiques alignés (`s_rgbBufferEven` / `s_rgbBufferOdd`), `vgaLoop` exécuté en RAM (`__time_critical_func`) et suppression du diviseur matériel dans l'IRQ DMA.
- **Carte MicroSD (`bus.c`, `arduino_hal.cpp`)** : initialisation `SPI0` à `16 MHz` (`SD_SCK_MHZ(16)`) après `videoInit()`.
