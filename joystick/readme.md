# Interface Joystick DB9 à Apprentissage pour Oric-1 / Atmos (Version TC551001)

Ce projet décrit la conception électronique complète d'une interface joystick DB9 **programmable par apprentissage matériel** sur le bus d'extension de l'Oric-1 / Atmos, sans aucun pilote logiciel, basée sur une **GAL22V10**, une **SRAM TC551001 (128K × 8)** et **deux registres 74LS273**.

![Joy low](images/joy_low.jpg)

---

## 1. Comment fonctionne le clavier de l'Oric (vérifié sur émulateur)

L'examen du code de l'émulateur ([bus.c](file:///home/alecren/Documents/oric/oric-emu-dsk/src/bus.c) et [via6522.c](file:///home/alecren/Documents/oric/oric-emu-dsk/src/via6522.c)) confirme le fonctionnement exact du clavier matriciel (8 lignes × 8 colonnes = 64 touches) à travers le **VIA 6522** (page `$0300–$03FF`, signal `/IO = 0`) et le circuit sonore **AY-3-8912** :

1. **Sélection de la colonne (8 bits, actif à 0)** :
   - Le CPU écrit `$FF` dans `PCR` (`$030C`) pour positionner `CA2 = 1` et `CB2 = 1` (mode sélection de registre AY).
   - Le CPU écrit `$0E` (14) sur le Port A (`$030F` ou `$0301`) pour sélectionner le registre 14 de l'AY-3-8912 (port de sortie vers les 8 colonnes du clavier).
   - Le CPU écrit `$FD` / `$DD` dans `PCR` (`$030C`) pour passer en mode écriture de données AY (`CA2 = 0`).
   - Le CPU écrit l'octet de colonne (`$FE`, `$FD`, `$FB`, `$F7`, `$EF`, `$DF`, `$BF`, `$7F`, ou `$00` pour tester toute touche) sur le Port A (`$030F` ou `$0301`).
2. **Sélection de la ligne (3 bits)** :
   - Le CPU écrit le numéro de ligne (`0..7`) sur les bits `D0..D2` du Port B (`$0300`).
3. **Lecture de l'état de la touche** :
   - Le CPU lit le Port B (`$0300`).
   - Le **bit 3 (`D3`, masque `$08`)** vaut **`1`** si la touche à l'intersection `(ligne, colonne)` est enfoncée, et **`0`** sinon.

---

## 2. Architecture avec SRAM TC551001 (128K × 8) et 2 × 74LS273

- **`U3` (`74LS273 #1`, Colonnes)** : mémorise `D0..D7` (`COL0..COL7`) sur front montant de `CLKCOL` (fin d'écriture Port A vers registre 14 de l'AY) → relié à **`A0..A7`** de la `551001`.
- **`U4` (`74LS273 #2`, Lignes)** : mémorise `D0..D2` (`ROW0..ROW2`) sur front montant de `CLKROW` (fin d'écriture sur `$0300`) → relié à **`A8..A10`** de la `551001`.
- **Joystick DB9 (`J2`)** : les 5 contacts (`UP, DOWN, LEFT, RIGHT, FIRE`), tirés à `+5V` par des résistances de `10 kΩ`, sont reliés directement à **`A11..A15`** de la `551001`.
- **`A16` (broche 2)** : reliée à `GND` (ou à un interrupteur optionnel pour disposer de 2 banques de profils de jeux).

---

## 3. Schéma de câblage et fichiers

- Fichier GAL (`galasm`) : [oric_joystick.pld](file:///home/alecren/Documents/oric/joystick/oric_joystick.pld)
- Schéma de câblage : [schema_joystick_oric.png](file:///home/alecren/Documents/oric/joystick/schema_joystick_oric.png)

![Joystick](images/joystick.png)

---

## 4. Brochage et équations logiques (`GAL22V10` — séquentiel `.R`)

La broche **`CLKREG` (pin 23)** est rebouclée extérieurement sur **`CLK` (pin 1)** : elle passe à `0` pendant `PHI2 = 1` lors de toute écriture dans `$030C` (`PCR`) ou sur le Port A (`$030F`/`$0301`), et génère un **front montant (`0 → 1`) à la retombée de `PHI2`**. Sur la ROM Oric, le numéro de registre AY (`$0E` = 14, ou `0..13` pour le son) est d'abord écrit sur le Port A, puis validé ensuite par `$FF` dans `$030C` : les deux registres **`LAST0E.R`** et **`AYREG14.R`** suivent exactement cette séquence.

```text
                                GAL22V10

                          -------\___/-------
                      CLK |  1           24 | VCC
                          |                 |
                     PHI2 |  2           23 | CLKREG  (-> reboucle sur pin 1)
                          |                 |
                       RW |  3           22 | AYREG14 (.R)
                          |                 |
                       IO |  4           21 | LAST0E  (.R)
                          |                 |
                       A3 |  5           20 | RAMWE
                          |                 |
                       A2 |  6           19 | RAMOE
                          |                 |
                       A1 |  7           18 | IOCTRL
                          |                 |
                       A0 |  8           17 | CLKCOL
                          |                 |
                       D3 |  9           16 | CLKROW
                          |                 |
                       D2 | 10           15 | LEARNN
                          |                 |
                       D1 | 11           14 | JOYACT
                          |                 |
                      GND | 12           13 | D0
                          -------------------
```

| Pin # | Name    | Pin Type        | Rôle |
| :---: | ------- | --------------- | ---- |
|   1   | CLK     | Clock/Input     | Horloge des registres `.R` (reliée à `CLKREG`, pin 23) |
|   2   | PHI2    | Input           | Horloge bus Oric |
|   3   | RW      | Input           | `1` = Lecture CPU, `0` = Écriture CPU |
|   4   | IO      | Input           | `/IO` Oric (`0` sur page `$0300–$03FF`) |
|  5–8  | A3..A0  | Input           | 4 bits bas du bus d'adresse (registres VIA) |
|  9–11 | D3..D1  | Input           | Bits données `D3..D1` |
|  12   | GND     | GND             | Masse |
|  13   | D0      | Input           | Bit donnée `D0` |
|  14   | JOYACT  | Input           | `0` si au moins un contact joystick est pressé, `1` au repos |
|  15   | LEARNN  | Input           | Mode switch : `0` = Apprentissage, `1` = Exécution |
|  16   | CLKROW  | Output          | Horloge `74LS273 #2` (lignes) |
|  17   | CLKCOL  | Output          | Horloge `74LS273 #1` (colonnes) |
|  18   | IOCTRL  | Output          | Bloque le VIA 6522 interne quand `0` |
|  19   | RAMOE   | Output          | `/OE` de la TC551001 (lecture RAM en mode Exécution) |
|  20   | RAMWE   | Output          | `R/W` (`/WE`) de la TC551001 (écriture RAM en mode Apprentissage) |
|  21   | LAST0E  | Output (`.R`)   | Mémorise si la dernière écriture Port A était `$0E` (Reg 14) |
|  22   | AYREG14 | Output (`.R`)   | Mémorise que le registre AY validé via `$030C` est le `14` (`$0E`) |
|  23   | CLKREG  | Output          | Horloge interne rebouclée sur `CLK` (pin 1) |
|  24   | VCC     | VCC             | `+5V` |

### Équations (`galasm`)

```text
; Horloge interne rebouclée sur CLK (pin 1) : front montant à la retombée de PHI2
; Déclenche sur écriture $030C (PCR) ou écriture Port A ($030F/$0301)
/CLKREG = /IO * /RW * A3 * A2 * /A1 * /A0 * PHI2
        + /IO * /RW * A3 * A2 *  A1 *  A0 * PHI2
        + /IO * /RW * /A3 * /A2 * /A1 * A0 * PHI2

; Mémorise si la dernière écriture Port A (A0=1) était $0E (Reg 14)
LAST0E.R = A0 * D3 * D2 * D1 * /D0 + /A0 * LAST0E

; Sur écriture $030C (A0=0) avec CA2=1 (D3*D2*D1=1, ex $FF), valide AYREG14 = LAST0E
AYREG14.R = /A0 * D3 * D2 * D1 * LAST0E
          +  A0 * AYREG14
          + /D3 * AYREG14
          + /D2 * AYREG14
          + /D1 * AYREG14

; Horloges des 74LS273 (front montant à la retombée de PHI2)
; CLKCOL ne déclenche que lorsque le registre 14 de l'AY est sélectionné (filtre le son)
/CLKROW = /IO * /RW * /A3 * /A2 * /A1 * /A0 * PHI2
/CLKCOL = /IO * /RW * A3 * A2 * A1 * A0 * AYREG14 * PHI2
        + /IO * /RW * /A3 * /A2 * /A1 * A0 * AYREG14 * PHI2

; Blocage du VIA 6522 et contrôle de la SRAM TC551001
/IOCTRL = /JOYACT * LEARNN  * /IO * /A3 * /A2 * /A1 * /A0 * RW
/RAMOE  = /JOYACT * LEARNN  * /IO * /A3 * /A2 * /A1 * /A0 * RW * PHI2
/RAMWE  = /JOYACT * /LEARNN * /IO * /A3 * /A2 * /A1 * /A0 * RW * PHI2
```

---

## 5. Tableaux de décodage d'adresse et séquence de mémorisation

### Tableau de décodage d'adresse (correspondant aux équations)

| Adresse (hex) | `/IO` | `A3 A2 A1 A0` | `R/W` | Registre VIA | Condition interne | Signal actif (`0`) | Action matérielle |
| :---: | :---: | :---: | :---: | --- | --- | --- | --- |
| **`$030F`** ou **`$0301`** | `0` | `1 1 1 1` ou `0 0 0 1` | `0` (W) | `IORA` (Port A → AY-3-8912) | `PHI2 = 1` | `/CLKREG` | À `PHI2↓`, **`LAST0E.R ← (D3..D0 == $E)`** ; `AYREG14` conservé |
| **`$030C`** | `0` | `1 1 0 0` | `0` (W) | `PCR` (validation reg. AY) | `D3·D2·D1 = 1` (`$FF`), `PHI2 = 1` | `/CLKREG` | À `PHI2↓`, **`AYREG14.R ← LAST0E`** (`1` si reg. 14, `0` si son `0..13`) |
| **`$030C`** | `0` | `1 1 0 0` | `0` (W) | `PCR` (écriture donnée / repos) | `D3·D2·D1 = 0` (`$FD`/`$DD`), `PHI2 = 1` | `/CLKREG` | À `PHI2↓`, `LAST0E` et `AYREG14` sont **conservés** |
| **`$030F`** ou **`$0301`** | `0` | `1 1 1 1` ou `0 0 0 1` | `0` (W) | `IORA` (Port A → AY-3-8912) | `AYREG14 = 1`, `PHI2 = 1` | `/CLKCOL` | À `PHI2↓`, **`74LS273 #1` mémorise `D0..D7` → `A0..A7` de la RAM** (colonne clavier) |
| **`$030F`** ou **`$0301`** | `0` | `1 1 1 1` ou `0 0 0 1` | `0` (W) | `IORA` (Port A → AY-3-8912) | `AYREG14 = 0` | `/CLKCOL` inactif | Écriture sonore (reg. `0..13`) **filtrée** : `COL0..COL7` reste intact |
| **`$0300`** | `0` | `0 0 0 0` | `0` (W) | `IORB` (Port B, écriture ligne) | `PHI2 = 1` | `/CLKROW` | À `PHI2↓`, **`74LS273 #2` mémorise `D0..D2` → `A8..A10` de la RAM** (ligne clavier) |
| **`$0300`** | `0` | `0 0 0 0` | `1` (R) | `IORB` (Port B, lecture touche) | `JOYACT = 0`, `LEARNN = 0` | `/RAMWE` | **Apprentissage** : VIA actif (`/IOCTRL=1`), la RAM espionne `D0..D7` et écrit à l'adresse `(JOY, ROW, COL)` |
| **`$0300`** | `0` | `0 0 0 0` | `1` (R) | `IORB` (Port B, lecture touche) | `JOYACT = 0`, `LEARNN = 1` | `/IOCTRL`, `/RAMOE` | **Exécution** : VIA bloqué (`/IOCTRL=0`), la RAM restitue `D0..D7` depuis `(JOY, ROW, COL)` |
| **`$0300`** | `0` | `0 0 0 0` | `1` (R) | `IORB` (Port B, lecture touche) | `JOYACT = 1` (repos) | *(aucun)* | Joystick centré : VIA actif (`/IOCTRL=1`), clavier réel Oric lu normalement |

### Séquence chronologique pour mémoriser une touche (Mode Apprentissage, `LEARNN = 0`)

Exemple réel (ordre ROM Oric) : l'utilisateur maintient le joystick vers le **HAUT** (`UP = 0`, `JOYACT = 0`) et appuie sur la touche souhaitée du clavier Oric :

| Étape | Cycle bus Oric | Données `D7..D0` | État interne GAL & `74LS273` | Effet sur la `TC551001` |
| :---: | --- | --- | --- | --- |
| **1** | Écriture `$030F` | `$0E` (reg. 14 AY) | `CLKREG` pulse → **`LAST0E ← 1`** *(si `AYREG14` était déjà à `1`, `U3` voit brièvement `$0E` ~25 µs)* | RAM inactive (`/OE=1, /WE=1`) |
| **2** | Écriture `$030C` | `$FF` (`D3..D1 = 111`) | `CLKREG` pulse → **`AYREG14 ← LAST0E (1)`** | RAM inactive |
| **3** | Écriture `$030C` | `$DD` (`D3..D1 = 110`) | `CLKREG` pulse → états conservés | RAM inactive |
| **4** | Écriture `$030F` | Masque colonne (ex. `$FB`) | `AYREG14=1` → `CLKCOL` pulse → **`U3` latch `$FB`** | `A0..A7 = $FB` |
| **5** | Écriture `$030C` | `$FD` puis `$DD` | `CLKREG` pulse → états conservés | `A0..A7 = $FB` |
| **6** | Écriture `$0300` | N° de ligne (ex. `$03`) | `CLKROW` pulse → **`U4` latch `$03`** | `A8..A10 = 011` |
| **7** | **Lecture `$0300`** | VIA place `D3=1` (si touche pressée) ou `D3=0` | `JOYACT=0, LEARNN=0` → `/IOCTRL=1`, **`/RAMWE=0`** pendant `PHI2=1` | À `PHI2↓`, la RAM **enregistre `D0..D7`** à l'adresse `(UP=0, ROW=3, COL=$FB)` |

*(Pour mémoriser une autre direction, il suffit de relâcher le joystick d'abord, puis la touche, et de recommencer avec la direction suivante avant de basculer `SW1` en mode Exécution.)*

---

## 6. Matrice clavier de l'Oric (correspondance sorties `74LS273`)

Ce tableau permet de vérifier directement les signaux à l'oscilloscope en sortie des deux `74LS273` (`U4` pour les lignes `ROW2..ROW0` en binaire `0x00..0x07`, et `U3` pour les colonnes `COL7..COL0` actives à `0`) :

| Ligne `U4` (`ROW2..0`) | `COL0` `$FE` | `COL1` `$FD` | `COL2` `$FB` | `COL3` `$F7` | `COL4` `$EF` | `COL5` `$DF` | `COL6` `$BF` | `COL7` `$7F` |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`0x00`** | `7` | `N` | `5` | `V` | `R.CTRL` | `1` | `X` | `3` |
| **`0x01`** | `J` | `T` | `R` | `F` | `-` | `ESC` | `Q` | `D` |
| **`0x02`** | `M` | `6` | `B` | `4` | `L.CTRL` | `Z` | `2` | `C` |
| **`0x03`** | `K` | `9` | `;` | `-` | `-` | `-` | `\` | `'` |
| **`0x04`** | `SPACE` | `,` | `.` | `▲` (HAUT) | `L.SHIFT` | `◄` (GAUCHE) | `▼` (BAS) | `►` (DROITE) |
| **`0x05`** | `U` | `I` | `O` | `P` | `FUNCT` | `DEL` | `]` | `[` |
| **`0x06`** | `Y` | `H` | `G` | `E` | `-` | `A` | `S` | `W` |
| **`0x07`** | `8` | `L` | `0` | `/` | `R.SHIFT` | `RETURN` | `CAPS` | `=` |

### Vérification à l'oscilloscope (1ère étape de mise au point)
Sous BASIC (sans même brancher la SRAM), l'interruption à 100 Hz de la ROM Oric scanne le clavier en continu :
- **En sortie de `U4` (`74LS273 #2`, broches `2, 5, 6`)** : on observe le comptage cyclique des 8 lignes (`0x00` à `0x07`, soit un diviseur par 2 entre `ROW0`, `ROW1` et `ROW2`).
- **En sortie de `U3` (`74LS273 #1`, broches `2, 5, 6, 9, 12, 15, 16, 19`)** : on observe un créneau actif à **`0`** (~540 µs) qui défile successivement sur `COL0` (`$FE`) jusqu'à `COL7` (`$7F`). *(Note : sur `COL0, COL4, COL5, COL6, COL7`, il est normal d'observer de brèves impulsions de ~25 µs entre les colonnes : c'est l'écriture de `$0E` = `0000 1110` sur `$030F` juste avant `$030C = $FF` ; aucun accès à `$0300` n'a lieu pendant ces 25 µs.)*

### Note sur le port Centronics (Port A du VIA)
Le port imprimante Centronics de l'Oric utilise également le **Port A (`$030F`/`$0301`)** pour envoyer les caractères ASCII (avec `/STROBE` sur `PB4` en `$0300`). En pratique, il n'y a **pas de conflit gênant** :
- Pendant une impression (`LPRINT`), `CA2 = 0` et `CB2 = 0` (`$DD` dans `$030C`), donc l'AY-3-8912 ignore les données. Si `AYREG14` était resté à `1` depuis le dernier scan clavier, `U3` mémorisera temporairement l'octet imprimé, mais dès le scan clavier suivant (dans les 10 ms sous IRQ) la bonne colonne sera rechargée.
- Tant que l'on n'imprime pas pendant qu'on maintient le joystick en mode Apprentissage, la SRAM ne risque aucune écriture parasite.

---

![PCB](images/pcb.png)

## 7. Liste des composants (BOM)

- **U1** : `GAL22V10` (programmée avec [oric_joystick.pld](file:///home/alecren/Documents/oric/joystick/oric_joystick.pld) via `galasm`) — relier `CLKREG` (pin 23) à `CLK` (pin 1)
- **U2** : SRAM `TC551001` (128K × 8 bits, DIP-32) — `/CE1` (pin 22) à `GND`, `CE2` (pin 30) à `+5V`, `A16` (pin 2) à `GND`
- **U3, U4** : 2 × `74LS273` (registres octaux à bascules D, DIP-20) — `/MR` (pin 1) à `+5V` ; entrées inutilisées `4D..8D` de `U4` à `GND`
- **J1** : Connecteur IDC 34 broches (bus d'extension Oric)
- **J2** : Connecteur DB9 mâle (joystick standard Atari/Oric)
- **SW1** : Interrupteur simple (`SPST`) entre `LEARNN` (U1.15) et `GND`
- **Diodes** : 5 × `1N4148` (cathode / anneau côté joystick, anode vers le nœud `JOYACT`)
- **Résistances** : 7 × `10 kΩ` (5 pull-ups sur le joystick, 1 pull-up sur `JOYACT`, 1 pull-up sur `LEARNN`)
- **Condensateurs** : 5 × `100 nF` céramique (4 pour le découplage au plus près de chaque CI + 1 entre `JOYACT` et `GND` comme filtre antirebond) + 1 × `10 µF` électrolytique sur `+5V / GND`
