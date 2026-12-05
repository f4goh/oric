/*
 * Mini-Assembleur 6502 style Steve Wozniak (Apple II) adapte pour Oric Atmos
 */

#include "woz_asm.h"

#include <ctype.h>
#include <stdio.h>
#include <string.h>

typedef enum {
    AM_NONE = 0,
    AM_IMP,   /* Implied: RTS, NOP, INX */
    AM_ACC,   /* Accumulator: ASL, ASL A */
    AM_IMM,   /* Immediate: #$12, #12, #'A' */
    AM_ZP,    /* Zero Page: $12 */
    AM_ZPX,   /* Zero Page,X: $12,X */
    AM_ZPY,   /* Zero Page,Y: $12,Y */
    AM_ABS,   /* Absolute: $1234 */
    AM_ABSX,  /* Absolute,X: $1234,X */
    AM_ABSY,  /* Absolute,Y: $1234,Y */
    AM_IND,   /* Indirect: ($1234) */
    AM_INDX,  /* Indexed Indirect: ($12,X) */
    AM_INDY,  /* Indirect Indexed: ($12),Y */
    AM_REL    /* Relative branch: BNE $1234 */
} AddrMode;

typedef struct {
    const char *name;
    uint16_t    addr;
} OricSym;

/* Routines ROM Oric Atmos v1.1 verifiees */
static const OricSym kOricSyms[] = {
    { "CLS",     0xCCCEu },
    { "PRINT",   0xF77Cu },
    { "COUT",    0xF77Cu },
    { "GETKEY",  0xEB78u },
    { "RDKEY",   0xEB78u },
    { "GETCHAR", 0x023Bu },
    { "TEXT",    0xEC21u },
    { "HIRES",   0xEC33u },
    { "CURSET",  0xF0C8u },
    { "CURMOV",  0xF0FDu },
    { "DRAW",    0xF110u },
    { "CHAR",    0xF12Du },
    { "PAPER",   0xF204u },
    { "INK",     0xF210u },
    { "CIRCLE",  0xF37Fu },
    { "EXPLODE", 0xFACBu },
    { "ZAP",     0xFAE1u },
    { "SHOOT",   0xFB14u },
    { "PING",    0xFB2Au },
    { "SOUND",   0xFA86u },
    { "SCREEN",  0xBB80u },
    { "SCR",     0xBB80u },
    { "HIRESRAM",0xA000u }
};

typedef struct {
    const char *mnem;
    uint8_t     mode;
    uint8_t     opcode;
} OpcodeEntry;

/* Table complete des 151 opcodes officiels 6502 (56 mnemoniques) */
static const OpcodeEntry kOpcodes[] = {
    /* ADC */
    {"ADC", AM_IMM,  0x69}, {"ADC", AM_ZP,   0x65}, {"ADC", AM_ZPX,  0x75},
    {"ADC", AM_ABS,  0x6D}, {"ADC", AM_ABSX, 0x7D}, {"ADC", AM_ABSY, 0x79},
    {"ADC", AM_INDX, 0x61}, {"ADC", AM_INDY, 0x71},
    /* AND */
    {"AND", AM_IMM,  0x29}, {"AND", AM_ZP,   0x25}, {"AND", AM_ZPX,  0x35},
    {"AND", AM_ABS,  0x2D}, {"AND", AM_ABSX, 0x3D}, {"AND", AM_ABSY, 0x39},
    {"AND", AM_INDX, 0x21}, {"AND", AM_INDY, 0x31},
    /* ASL */
    {"ASL", AM_ACC,  0x0A}, {"ASL", AM_ZP,   0x06}, {"ASL", AM_ZPX,  0x16},
    {"ASL", AM_ABS,  0x0E}, {"ASL", AM_ABSX, 0x1E},
    /* Branches */
    {"BCC", AM_REL,  0x90}, {"BCS", AM_REL,  0xB0}, {"BEQ", AM_REL,  0xF0},
    {"BMI", AM_REL,  0x30}, {"BNE", AM_REL,  0xD0}, {"BPL", AM_REL,  0x10},
    {"BVC", AM_REL,  0x50}, {"BVS", AM_REL,  0x70},
    /* BIT */
    {"BIT", AM_ZP,   0x24}, {"BIT", AM_ABS,  0x2C},
    /* BRK */
    {"BRK", AM_IMP,  0x00},
    /* Flags / Stack / Transfers / Inc-Dec / NOP / RTS / RTI */
    {"CLC", AM_IMP,  0x18}, {"CLD", AM_IMP,  0xD8}, {"CLI", AM_IMP,  0x58},
    {"CLV", AM_IMP,  0xB8},
    {"DEX", AM_IMP,  0xCA}, {"DEY", AM_IMP,  0x88},
    {"INX", AM_IMP,  0xE8}, {"INY", AM_IMP,  0xC8},
    {"NOP", AM_IMP,  0xEA},
    {"PHA", AM_IMP,  0x48}, {"PHP", AM_IMP,  0x08}, {"PLA", AM_IMP,  0x68},
    {"PLP", AM_IMP,  0x28}, {"RTI", AM_IMP,  0x40}, {"RTS", AM_IMP,  0x60},
    {"SEC", AM_IMP,  0x38}, {"SED", AM_IMP,  0xF8}, {"SEI", AM_IMP,  0x78},
    {"TAX", AM_IMP,  0xAA}, {"TAY", AM_IMP,  0xA8}, {"TSX", AM_IMP,  0xBA},
    {"TXA", AM_IMP,  0x8A}, {"TXS", AM_IMP,  0x9A}, {"TYA", AM_IMP,  0x98},
    /* CMP */
    {"CMP", AM_IMM,  0xC9}, {"CMP", AM_ZP,   0xC5}, {"CMP", AM_ZPX,  0xD5},
    {"CMP", AM_ABS,  0xCD}, {"CMP", AM_ABSX, 0xDD}, {"CMP", AM_ABSY, 0xD9},
    {"CMP", AM_INDX, 0xC1}, {"CMP", AM_INDY, 0xD1},
    /* CPX */
    {"CPX", AM_IMM,  0xE0}, {"CPX", AM_ZP,   0xE4}, {"CPX", AM_ABS,  0xEC},
    /* CPY */
    {"CPY", AM_IMM,  0xC0}, {"CPY", AM_ZP,   0xC4}, {"CPY", AM_ABS,  0xCC},
    /* DEC */
    {"DEC", AM_ZP,   0xC6}, {"DEC", AM_ZPX,  0xD6}, {"DEC", AM_ABS,  0xCE},
    {"DEC", AM_ABSX, 0xDE},
    /* EOR */
    {"EOR", AM_IMM,  0x49}, {"EOR", AM_ZP,   0x45}, {"EOR", AM_ZPX,  0x55},
    {"EOR", AM_ABS,  0x4D}, {"EOR", AM_ABSX, 0x5D}, {"EOR", AM_ABSY, 0x59},
    {"EOR", AM_INDX, 0x41}, {"EOR", AM_INDY, 0x51},
    /* INC */
    {"INC", AM_ZP,   0xE6}, {"INC", AM_ZPX,  0xF6}, {"INC", AM_ABS,  0xEE},
    {"INC", AM_ABSX, 0xFE},
    /* JMP / JSR */
    {"JMP", AM_ABS,  0x4C}, {"JMP", AM_IND,  0x6C},
    {"JSR", AM_ABS,  0x20},
    /* LDA */
    {"LDA", AM_IMM,  0xA9}, {"LDA", AM_ZP,   0xA5}, {"LDA", AM_ZPX,  0xB5},
    {"LDA", AM_ABS,  0xAD}, {"LDA", AM_ABSX, 0xBD}, {"LDA", AM_ABSY, 0xB9},
    {"LDA", AM_INDX, 0xA1}, {"LDA", AM_INDY, 0xB1},
    /* LDX */
    {"LDX", AM_IMM,  0xA2}, {"LDX", AM_ZP,   0xA6}, {"LDX", AM_ZPY,  0xB6},
    {"LDX", AM_ABS,  0xAE}, {"LDX", AM_ABSY, 0xBE},
    /* LDY */
    {"LDY", AM_IMM,  0xA0}, {"LDY", AM_ZP,   0xA4}, {"LDY", AM_ZPX,  0xB4},
    {"LDY", AM_ABS,  0xAC}, {"LDY", AM_ABSX, 0xBC},
    /* LSR */
    {"LSR", AM_ACC,  0x4A}, {"LSR", AM_ZP,   0x46}, {"LSR", AM_ZPX,  0x56},
    {"LSR", AM_ABS,  0x4E}, {"LSR", AM_ABSX, 0x5E},
    /* ORA */
    {"ORA", AM_IMM,  0x09}, {"ORA", AM_ZP,   0x05}, {"ORA", AM_ZPX,  0x15},
    {"ORA", AM_ABS,  0x0D}, {"ORA", AM_ABSX, 0x1D}, {"ORA", AM_ABSY, 0x19},
    {"ORA", AM_INDX, 0x01}, {"ORA", AM_INDY, 0x11},
    /* ROL */
    {"ROL", AM_ACC,  0x2A}, {"ROL", AM_ZP,   0x26}, {"ROL", AM_ZPX,  0x36},
    {"ROL", AM_ABS,  0x2E}, {"ROL", AM_ABSX, 0x3E},
    /* ROR */
    {"ROR", AM_ACC,  0x6A}, {"ROR", AM_ZP,   0x66}, {"ROR", AM_ZPX,  0x76},
    {"ROR", AM_ABS,  0x6E}, {"ROR", AM_ABSX, 0x7E},
    /* SBC */
    {"SBC", AM_IMM,  0xE9}, {"SBC", AM_ZP,   0xE5}, {"SBC", AM_ZPX,  0xF5},
    {"SBC", AM_ABS,  0xED}, {"SBC", AM_ABSX, 0xFD}, {"SBC", AM_ABSY, 0xF9},
    {"SBC", AM_INDX, 0xE1}, {"SBC", AM_INDY, 0xF1},
    /* STA */
    {"STA", AM_ZP,   0x85}, {"STA", AM_ZPX,  0x95}, {"STA", AM_ABS,  0x8D},
    {"STA", AM_ABSX, 0x9D}, {"STA", AM_ABSY, 0x99}, {"STA", AM_INDX, 0x81},
    {"STA", AM_INDY, 0x91},
    /* STX */
    {"STX", AM_ZP,   0x86}, {"STX", AM_ZPY,  0x96}, {"STX", AM_ABS,  0x8E},
    /* STY */
    {"STY", AM_ZP,   0x84}, {"STY", AM_ZPX,  0x94}, {"STY", AM_ABS,  0x8C}
};

static const char *skip_sp(const char *p)
{
    while (*p == ' ' || *p == '\t') {
        p++;
    }
    return p;
}

static void fail_err(WozAsmResult *res, const char *msg)
{
    res->ok = false;
    snprintf(res->err, sizeof(res->err), "%s", msg);
}

static bool find_opcode(const char *mnem, AddrMode mode, uint8_t *opcode_out)
{
    for (size_t i = 0; i < sizeof(kOpcodes) / sizeof(kOpcodes[0]); i++) {
        if (strcmp(kOpcodes[i].mnem, mnem) == 0 && kOpcodes[i].mode == (uint8_t)mode) {
            *opcode_out = kOpcodes[i].opcode;
            return true;
        }
    }
    return false;
}

static bool has_mnemonic(const char *mnem)
{
    for (size_t i = 0; i < sizeof(kOpcodes) / sizeof(kOpcodes[0]); i++) {
        if (strcmp(kOpcodes[i].mnem, mnem) == 0) {
            return true;
        }
    }
    return false;
}

static bool lookup_symbol(const char *name, uint16_t *val_out)
{
    for (size_t i = 0; i < sizeof(kOricSyms) / sizeof(kOricSyms[0]); i++) {
        if (strcmp(kOricSyms[i].name, name) == 0) {
            *val_out = kOricSyms[i].addr;
            return true;
        }
    }
    return false;
}

/* Parse une valeur hex ($xxxx ou xxxx), caractere ('A') ou symbole ROM Oric */
static bool parse_expr(const char **pp, uint32_t *val_out, uint8_t *digits_out)
{
    const char *p = skip_sp(*pp);
    if (*p == '\0') {
        return false;
    }

    /* Litteral caractere 'A' */
    if (*p == '\'') {
        p++;
        if (*p == '\0') {
            return false;
        }
        *val_out = (uint8_t)*p;
        p++;
        if (*p == '\'') {
            p++;
        }
        if (digits_out) *digits_out = 2u;
        *pp = p;
        return true;
    }

    bool had_dollar = false;
    if (*p == '$') {
        had_dollar = true;
        p++;
    }

    /* Verifie si c'est un symbole ROM Oric (si pas prefixe par $) */
    if (!had_dollar && isalpha((unsigned char)*p)) {
        char sym[16];
        size_t slen = 0;
        const char *q = p;
        while (isalnum((unsigned char)*q) && slen < sizeof(sym) - 1u) {
            sym[slen++] = (char)toupper((unsigned char)*q++);
        }
        sym[slen] = '\0';
        uint16_t saddr = 0;
        if (lookup_symbol(sym, &saddr)) {
            *val_out = saddr;
            if (digits_out) *digits_out = 4u;
            *pp = q;
            return true;
        }
    }

    uint32_t val = 0;
    uint8_t  cnt = 0;
    while (isxdigit((unsigned char)*p)) {
        char c = (char)toupper((unsigned char)*p);
        uint32_t d = (c >= 'A') ? (uint32_t)(c - 'A' + 10) : (uint32_t)(c - '0');
        val = (val << 4) | d;
        cnt++;
        p++;
        if (cnt > 4u) {
            return false;
        }
    }
    if (cnt == 0u) {
        return false;
    }

    *val_out = val;
    if (digits_out) *digits_out = cnt;
    *pp = p;
    return true;
}

static uint8_t mode_size(AddrMode m)
{
    switch (m) {
        case AM_IMP:
        case AM_ACC:
            return 1u;
        case AM_IMM:
        case AM_ZP:
        case AM_ZPX:
        case AM_ZPY:
        case AM_INDX:
        case AM_INDY:
        case AM_REL:
            return 2u;
        case AM_ABS:
        case AM_ABSX:
        case AM_ABSY:
        case AM_IND:
            return 3u;
        default:
            return 0u;
    }
}

void woz_asm_line(uint16_t pc, const char *line, WozAsmResult *res)
{
    memset(res, 0, sizeof(*res));
    if (!line) {
        fail_err(res, "ERR: LIGNE VIDE");
        return;
    }

    /* Copie locale en conservant les chaines/caracteres mais en retirant ';' hors quotes */
    char clean[64];
    size_t clen = 0;
    bool in_sq = false;
    bool in_dq = false;
    for (size_t i = 0; line[i] && clen < sizeof(clean) - 1u; i++) {
        char c = line[i];
        if (c == '\'' && !in_dq) in_sq = !in_sq;
        else if (c == '"' && !in_sq) in_dq = !in_dq;
        else if (c == ';' && !in_sq && !in_dq) break;
        clean[clen++] = c;
    }
    clean[clen] = '\0';
    while (clen > 0u && (clean[clen - 1u] == ' ' || clean[clen - 1u] == '\t')) {
        clean[--clen] = '\0';
    }

    const char *p = skip_sp(clean);
    if (*p == '\0') {
        fail_err(res, "ERR: LIGNE VIDE");
        return;
    }

    /* Directive ORG / *=xxxx */
    if (*p == '*') {
        p = skip_sp(p + 1);
        if (*p == '=') p++;
        uint32_t addr = 0;
        if (!parse_expr(&p, &addr, NULL) || *skip_sp(p) != '\0' || addr > 0xFFFFu) {
            fail_err(res, "ERR: ADRESSE ORG INVALIDE");
            return;
        }
        res->ok     = true;
        res->is_org = true;
        res->new_pc = (uint16_t)addr;
        return;
    }

    /* Lecture du mnemonique ou directive */
    char mnem[12];
    size_t mlen = 0;
    while (*p && *p != ' ' && *p != '\t' && mlen < sizeof(mnem) - 1u) {
        mnem[mlen++] = (char)toupper((unsigned char)*p++);
    }
    mnem[mlen] = '\0';
    p = skip_sp(p);

    if (strcmp(mnem, "ORG") == 0) {
        uint32_t addr = 0;
        if (!parse_expr(&p, &addr, NULL) || *skip_sp(p) != '\0' || addr > 0xFFFFu) {
            fail_err(res, "ERR: ADRESSE ORG INVALIDE");
            return;
        }
        res->ok     = true;
        res->is_org = true;
        res->new_pc = (uint16_t)addr;
        return;
    }

    if (strcmp(mnem, "DFB") == 0 || strcmp(mnem, ".BYTE") == 0 || strcmp(mnem, "FCB") == 0) {
        uint8_t cnt = 0;
        while (*p && cnt < WOZ_ASM_MAX_BYTES) {
            uint32_t v = 0;
            if (!parse_expr(&p, &v, NULL) || v > 0xFFu) {
                fail_err(res, "ERR: OCTET DFB INVALIDE");
                return;
            }
            res->bytes[cnt++] = (uint8_t)v;
            p = skip_sp(p);
            if (*p == ',') {
                p = skip_sp(p + 1);
            } else if (*p != '\0') {
                fail_err(res, "ERR: SYNTAXE DFB");
                return;
            }
        }
        if (cnt == 0u) {
            fail_err(res, "ERR: DFB SANS VALEUR");
            return;
        }
        res->ok  = true;
        res->len = cnt;
        return;
    }

    if (strcmp(mnem, "ASC") == 0 || strcmp(mnem, ".TEXT") == 0) {
        if (*p != '"') {
            fail_err(res, "ERR: UTILISEZ ASC \"TEXTE\"");
            return;
        }
        p++;
        uint8_t cnt = 0;
        while (*p && *p != '"' && cnt < WOZ_ASM_MAX_BYTES) {
            res->bytes[cnt++] = (uint8_t)*p++;
        }
        if (*p != '"') {
            fail_err(res, "ERR: GUILLEMET FERMANT MANQUANT");
            return;
        }
        res->ok  = true;
        res->len = cnt;
        return;
    }

    if (!has_mnemonic(mnem)) {
        fail_err(res, "ERR: MNEMONIQUE INCONNU");
        return;
    }

    /* Mode Implied ou Accumulator sans operande */
    if (*p == '\0') {
        uint8_t op = 0;
        if (find_opcode(mnem, AM_IMP, &op) || find_opcode(mnem, AM_ACC, &op)) {
            res->ok       = true;
            res->len      = 1u;
            res->bytes[0] = op;
            return;
        }
        fail_err(res, "ERR: OPERANDE MANQUANT");
        return;
    }

    /* Accumulator explicite : ASL A, LSR A, ROL A, ROR A */
    if ((toupper((unsigned char)p[0]) == 'A') && (*skip_sp(p + 1) == '\0')) {
        uint8_t op = 0;
        if (find_opcode(mnem, AM_ACC, &op)) {
            res->ok       = true;
            res->len      = 1u;
            res->bytes[0] = op;
            return;
        }
    }

    /* Mode Immediat : #xx ou #'c' */
    if (*p == '#') {
        p++;
        uint32_t val = 0;
        if (!parse_expr(&p, &val, NULL) || *skip_sp(p) != '\0' || val > 0xFFu) {
            fail_err(res, "ERR: IMMEDIAT 00..FF ATTENDU");
            return;
        }
        uint8_t op = 0;
        if (!find_opcode(mnem, AM_IMM, &op)) {
            fail_err(res, "ERR: MODE IMMEDIAT INTERDIT");
            return;
        }
        res->ok       = true;
        res->len      = 2u;
        res->bytes[0] = op;
        res->bytes[1] = (uint8_t)val;
        return;
    }

    /* Modes Indirects : (zp,X), (zp),Y, (abs) */
    if (*p == '(') {
        p = skip_sp(p + 1);
        uint32_t val = 0;
        if (!parse_expr(&p, &val, NULL)) {
            fail_err(res, "ERR: ADRESSE INDIRECTE INVALIDE");
            return;
        }
        p = skip_sp(p);
        if (*p == ',') {
            p = skip_sp(p + 1);
            if (toupper((unsigned char)*p) != 'X') {
                fail_err(res, "ERR: ATTENDU ,X)");
                return;
            }
            p = skip_sp(p + 1);
            if (*p != ')' || *skip_sp(p + 1) != '\0') {
                fail_err(res, "ERR: PARENTHESE ATTENDUE");
                return;
            }
            uint8_t op = 0;
            if (val > 0xFFu || !find_opcode(mnem, AM_INDX, &op)) {
                fail_err(res, "ERR: MODE (ZP,X) INVALIDE");
                return;
            }
            res->ok       = true;
            res->len      = 2u;
            res->bytes[0] = op;
            res->bytes[1] = (uint8_t)val;
            return;
        }
        if (*p != ')') {
            fail_err(res, "ERR: PARENTHESE ')' ATTENDUE");
            return;
        }
        p = skip_sp(p + 1);
        if (*p == ',') {
            p = skip_sp(p + 1);
            if (toupper((unsigned char)*p) != 'Y' || *skip_sp(p + 1) != '\0') {
                fail_err(res, "ERR: ATTENDU ),Y");
                return;
            }
            uint8_t op = 0;
            if (val > 0xFFu || !find_opcode(mnem, AM_INDY, &op)) {
                fail_err(res, "ERR: MODE (ZP),Y INVALIDE");
                return;
            }
            res->ok       = true;
            res->len      = 2u;
            res->bytes[0] = op;
            res->bytes[1] = (uint8_t)val;
            return;
        }
        if (*p != '\0') {
            fail_err(res, "ERR: SYNTAXE INDIRECTE");
            return;
        }
        uint8_t op = 0;
        if (val > 0xFFFFu || !find_opcode(mnem, AM_IND, &op)) {
            fail_err(res, "ERR: MODE INDIRECT INTERDIT");
            return;
        }
        res->ok       = true;
        res->len      = 3u;
        res->bytes[0] = op;
        res->bytes[1] = (uint8_t)(val & 0xFFu);
        res->bytes[2] = (uint8_t)((val >> 8) & 0xFFu);
        return;
    }

    /* Autres modes : REL, ZP, ZPX, ZPY, ABS, ABSX, ABSY */
    uint32_t val    = 0;
    uint8_t  digits = 0;
    if (!parse_expr(&p, &val, &digits) || val > 0xFFFFu) {
        fail_err(res, "ERR: OPERANDE/SYMBOLE INVALIDE");
        return;
    }
    p = skip_sp(p);

    char idx_reg = '\0';
    if (*p == ',') {
        p = skip_sp(p + 1);
        idx_reg = (char)toupper((unsigned char)*p);
        if ((idx_reg != 'X' && idx_reg != 'Y') || *skip_sp(p + 1) != '\0') {
            fail_err(res, "ERR: INDEX ,X OU ,Y ATTENDU");
            return;
        }
    } else if (*p != '\0') {
        fail_err(res, "ERR: CARACTERE INATTENDU");
        return;
    }

    /* Saut relatif : cible absolue -> calcul automatique offset signe */
    uint8_t rel_op = 0;
    if (idx_reg == '\0' && find_opcode(mnem, AM_REL, &rel_op)) {
        int32_t diff = (int32_t)val - (int32_t)(uint16_t)(pc + 2u);
        if (diff < -128 || diff > 127) {
            fail_err(res, "ERR: SAUT RELATIF > +-127");
            return;
        }
        res->ok       = true;
        res->len      = 2u;
        res->bytes[0] = rel_op;
        res->bytes[1] = (uint8_t)(int8_t)diff;
        return;
    }

    AddrMode chosen = AM_NONE;
    uint8_t  op     = 0;
    bool     prefer_zp = (val <= 0xFFu && digits <= 2u);

    if (idx_reg == 'X') {
        if (prefer_zp && find_opcode(mnem, AM_ZPX, &op)) {
            chosen = AM_ZPX;
        } else if (find_opcode(mnem, AM_ABSX, &op)) {
            chosen = AM_ABSX;
        } else if (val <= 0xFFu && find_opcode(mnem, AM_ZPX, &op)) {
            chosen = AM_ZPX;
        }
    } else if (idx_reg == 'Y') {
        if (prefer_zp && find_opcode(mnem, AM_ZPY, &op)) {
            chosen = AM_ZPY;
        } else if (find_opcode(mnem, AM_ABSY, &op)) {
            chosen = AM_ABSY;
        } else if (val <= 0xFFu && find_opcode(mnem, AM_ZPY, &op)) {
            chosen = AM_ZPY;
        }
    } else {
        if (prefer_zp && find_opcode(mnem, AM_ZP, &op)) {
            chosen = AM_ZP;
        } else if (find_opcode(mnem, AM_ABS, &op)) {
            chosen = AM_ABS;
        } else if (val <= 0xFFu && find_opcode(mnem, AM_ZP, &op)) {
            chosen = AM_ZP;
        }
    }

    if (chosen == AM_NONE) {
        fail_err(res, "ERR: MODE ADRESSAGE INVALIDE");
        return;
    }

    res->ok       = true;
    res->len      = mode_size(chosen);
    res->bytes[0] = op;
    res->bytes[1] = (uint8_t)(val & 0xFFu);
    if (res->len == 3u) {
        res->bytes[2] = (uint8_t)((val >> 8) & 0xFFu);
    }
}

const char *woz_asm_symbols_help(uint8_t index)
{
    static const char *const kHelp[] = {
        "CLS=CCCE PRINT=F77C GETKEY=EB78",
        "TEXT=EC21 HIRES=EC33 SCREEN=BB80",
        "CURSET=F0C8 DRAW=F110 CHAR=F12D",
        "PAPER=F204 INK=F210 CIRCLE=F37F",
        "EXPLODE=FACB ZAP=FAE1 SHOOT=FB14",
        "PING=FB2A SOUND=FA86"
    };
    return (index < (sizeof(kHelp) / sizeof(kHelp[0]))) ? kHelp[index] : NULL;
}
