# Tests Unitaires du Mini-Assembleur 6502 (`versionhdmi_woz`)

Ce document permet de valider **les 56 mnémoniques officiels du 6502** et **les 13 modes d'adressage** (151 opcodes) entre le **Mini-Assembleur (`A 0500`)** et le **Désassembleur (`D 0500`)** du moniteur Oric.

## Protocole de test
1. Ouvrir le moniteur avec **`F3`**.
2. Taper **`A 0500`** pour entrer en mode assembleur à `$0500`.
3. Saisir les instructions d'un bloc ci-dessous.
4. Appuyer sur **`Entrée`** (ligne vide) pour revenir au moniteur.
5. Taper **`D 0500`** et vérifier que chaque ligne désassemblée correspond exactement aux **octets** et au **mnémonique** attendus.

---

## Bloc 1 — Arithmétique & Logique (8 modes d'adressage)
À saisir après `A 0500` :

| Entrée Assembleur | Octets attendus | Désassembleur (`D`) attendu |
| :--- | :--- | :--- |
| `ADC #$12` | `69 12` | `ADC #$12` |
| `ADC $12` | `65 12` | `ADC $12` |
| `ADC $12,X` | `75 12` | `ADC $12,X` |
| `ADC $1234` | `6D 34 12` | `ADC $1234` |
| `ADC $1234,X` | `7D 34 12` | `ADC $1234,X` |
| `ADC $1234,Y` | `79 34 12` | `ADC $1234,Y` |
| `ADC ($12,X)` | `61 12` | `ADC ($12,X)` |
| `ADC ($12),Y` | `71 12` | `ADC ($12),Y` |
| `AND #$12` | `29 12` | `AND #$12` |
| `CMP #$12` | `C9 12` | `CMP #$12` |
| `EOR #$12` | `49 12` | `EOR #$12` |
| `ORA #$12` | `09 12` | `ORA #$12` |
| `SBC #$12` | `E9 12` | `SBC #$12` |

*(Pour `AND`, `CMP`, `EOR`, `ORA`, `SBC`, les mêmes 8 modes `ZP`, `ZP,X`, `ABS`, `ABS,X`, `ABS,Y`, `(ZP,X)`, `(ZP),Y` sont tous supportés.)*

---

## Bloc 2 — Chargement / Stockage (`LDA`, `LDX`, `LDY`, `STA`, `STX`, `STY`)
À saisir après `A 0500` :

| Entrée Assembleur | Octets attendus | Désassembleur (`D`) attendu |
| :--- | :--- | :--- |
| `LDA #$41` | `A9 41` | `LDA #$41` |
| `LDA #'A'` | `A9 41` | `LDA #$41` |
| `LDA $20` | `A5 20` | `LDA $20` |
| `LDA $20,X` | `B5 20` | `LDA $20,X` |
| `LDA $BB80` | `AD 80 BB` | `LDA $BB80` |
| `LDA $BB80,X` | `BD 80 BB` | `LDA $BB80,X` |
| `LDA $BB80,Y` | `B9 80 BB` | `LDA $BB80,Y` |
| `LDA ($20,X)` | `A1 20` | `LDA ($20,X)` |
| `LDA ($20),Y` | `B1 20` | `LDA ($20),Y` |
| `LDX #$05` | `A2 05` | `LDX #$05` |
| `LDX $20` | `A6 20` | `LDX $20` |
| `LDX $20,Y` | `B6 20` | `LDX $20,Y` |
| `LDX $1234` | `AE 34 12` | `LDX $1234` |
| `LDX $1234,Y` | `BE 34 12` | `LDX $1234,Y` |
| `LDY #$05` | `A0 05` | `LDY #$05` |
| `LDY $20` | `A4 20` | `LDY $20` |
| `LDY $20,X` | `B4 20` | `LDY $20,X` |
| `LDY $1234` | `AC 34 12` | `LDY $1234` |
| `LDY $1234,X` | `BC 34 12` | `LDY $1234,X` |
| `STA $20` | `85 20` | `STA $20` |
| `STA $20,X` | `95 20` | `STA $20,X` |
| `STA $BB80` | `8D 80 BB` | `STA $BB80` |
| `STA $BB80,X` | `9D 80 BB` | `STA $BB80,X` |
| `STA $BB80,Y` | `99 80 BB` | `STA $BB80,Y` |
| `STA ($20,X)` | `81 20` | `STA ($20,X)` |
| `STA ($20),Y` | `91 20` | `STA ($20),Y` |
| `STX $20` | `86 20` | `STX $20` |
| `STX $20,Y` | `96 20` | `STX $20,Y` |
| `STX $1234` | `8E 34 12` | `STX $1234` |
| `STY $20` | `84 20` | `STY $20` |
| `STY $20,X` | `94 20` | `STY $20,X` |
| `STY $1234` | `8C 34 12` | `STY $1234` |

---

## Bloc 3 — Décalages, Rotations, Incréments, `BIT`, `CPX`, `CPY`
À saisir après `A 0500` :

| Entrée Assembleur | Octets attendus | Désassembleur (`D`) attendu |
| :--- | :--- | :--- |
| `ASL` | `0A` | `ASL A` |
| `ASL A` | `0A` | `ASL A` |
| `ASL $20` | `06 20` | `ASL $20` |
| `ASL $20,X` | `16 20` | `ASL $20,X` |
| `ASL $1234` | `0E 34 12` | `ASL $1234` |
| `ASL $1234,X` | `1E 34 12` | `ASL $1234,X` |
| `LSR A` | `4A` | `LSR A` |
| `LSR $20` | `46 20` | `LSR $20` |
| `ROL A` | `2A` | `ROL A` |
| `ROL $20` | `26 20` | `ROL $20` |
| `ROR A` | `6A` | `ROR A` |
| `ROR $20` | `66 20` | `ROR $20` |
| `INC $20` | `E6 20` | `INC $20` |
| `INC $20,X` | `F6 20` | `INC $20,X` |
| `INC $1234` | `EE 34 12` | `INC $1234` |
| `INC $1234,X` | `FE 34 12` | `INC $1234,X` |
| `DEC $20` | `C6 20` | `DEC $20` |
| `DEC $20,X` | `D6 20` | `DEC $20,X` |
| `DEC $1234` | `CE 34 12` | `DEC $1234` |
| `DEC $1234,X` | `DE 34 12` | `DEC $1234,X` |
| `BIT $20` | `24 20` | `BIT $20` |
| `BIT $1234` | `2C 34 12` | `BIT $1234` |
| `CPX #$10` | `E0 10` | `CPX #$10` |
| `CPX $20` | `E4 20` | `CPX $20` |
| `CPX $1234` | `EC 34 12` | `CPX $1234` |
| `CPY #$10` | `C0 10` | `CPY #$10` |
| `CPY $20` | `C4 20` | `CPY $20` |
| `CPY $1234` | `CC 34 12` | `CPY $1234` |

---

## Bloc 4 — Sauts, Sous-programmes et Branches relatives (calcul automatique)
À saisir à partir de **`A 0500`** (les adresses de gauche sont celles du prompt) :

| Adresse | Entrée Assembleur | Octets attendus | Désassembleur (`D`) attendu |
| :--- | :--- | :--- | :--- |
| `0500` | `BCC 0510` | `90 0E` | `BCC $0510` |
| `0502` | `BCS 0510` | `B0 0C` | `BCS $0510` |
| `0504` | `BEQ 0510` | `F0 0A` | `BEQ $0510` |
| `0506` | `BMI 0510` | `30 08` | `BMI $0510` |
| `0508` | `BNE 0500` | `D0 F6` | `BNE $0500` (saut arrière !) |
| `050A` | `BPL 0500` | `10 F4` | `BPL $0500` |
| `050C` | `BVC 0510` | `50 02` | `BVC $0510` |
| `050E` | `BVS 0510` | `70 00` | `BVS $0510` |
| `0510` | `JMP $0520` | `4C 20 05` | `JMP $0520` |
| `0513` | `JMP ($FFFC)` | `6C FC FF` | `JMP ($FFFC)` |
| `0516` | `JSR CLS` | `20 CE CC` | `JSR $CCCE` |
| `0519` | `RTS` | `60` | `RTS` |

---

## Bloc 5 — Instructions Implied (1 octet) — 25 mnémoniques
À saisir après `A 0500` :

| Entrée | Opcode | Entrée | Opcode | Entrée | Opcode |
| :--- | :---: | :--- | :---: | :--- | :---: |
| `BRK` | `00` | `INX` | `E8` | `RTI` | `40` |
| `CLC` | `18` | `INY` | `C8` | `RTS` | `60` |
| `CLD` | `D8` | `NOP` | `EA` | `SEC` | `38` |
| `CLI` | `58` | `PHA` | `48` | `SED` | `F8` |
| `CLV` | `B8` | `PHP` | `08` | `SEI` | `78` |
| `DEX` | `CA` | `PLA` | `68` | `TAX` | `AA` |
| `DEY` | `88` | `PLP` | `28` | `TAY` | `A8` |
| `TSX` | `BA` | `TXA` | `8A` | `TXS` | `9A` |
| `TYA` | `98` | | | | |

---

## Bloc 6 — Test des cas d'erreur attendus
- `BEQ 0700` depuis `$0500` → doit afficher **`ERR: SAUT RELATIF > +-127`** (n'avance pas le PC).
- `LDA #$123` → doit afficher **`ERR: IMMEDIAT 00..FF ATTENDU`**.
- `STA #$10` → doit afficher **`ERR: MODE IMMEDIAT INTERDIT`**.
- `XYZ` → doit afficher **`ERR: MNEMONIQUE INCONNU`**.
- `A C000` puis `NOP` (en mode Atmos Simple) → doit afficher **`ERR: ZONE ROM ($C000-$FFFF)`**.
