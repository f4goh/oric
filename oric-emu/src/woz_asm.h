/*
 * Mini-Assembleur 6502 style Steve Wozniak (Apple II) adapte pour Oric Atmos
 * - Tous les 56 mnemoniques officiels et 13 modes d'adressage (151 opcodes)
 * - Calcul automatique des sauts relatifs (BPL/BMI/BVC/BVS/BCC/BCS/BNE/BEQ)
 * - Symboles ROM Oric Atmos integres (CLS, PRINT, GETKEY, HIRES, TEXT, ZAP, etc.)
 */

#ifndef ORIC_WOZ_ASM_H
#define ORIC_WOZ_ASM_H

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define WOZ_ASM_MAX_BYTES 16U

typedef struct {
    bool     ok;
    bool     is_org;
    uint16_t new_pc;
    uint8_t  len;
    uint8_t  bytes[WOZ_ASM_MAX_BYTES];
    char     err[36];
} WozAsmResult;

/* Assemble une ligne source 6502 a l'adresse `pc`. */
void woz_asm_line(uint16_t pc, const char *line, WozAsmResult *res);

/* Retourne la liste des symboles ROM Oric reconnus (pour aide/affichage). */
const char *woz_asm_symbols_help(uint8_t index);

#ifdef __cplusplus
}
#endif

#endif /* ORIC_WOZ_ASM_H */
