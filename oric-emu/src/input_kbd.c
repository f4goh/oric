/*
 * Abstraction entree clavier (PS/2 sur PIO1 + matrice clavier physique Oric)
 */

#include "input_kbd.h"
#include "via6522.h"
#include "pico/time.h"

#include <string.h>

#define PHYS_QUEUE_SIZE 32U
#define PHYS_QUEUE_MASK (PHYS_QUEUE_SIZE - 1U)
#define PHYS_POLL_US    10000ULL /* 10 ms (anti-rebond + faible charge CPU) */

typedef struct {
    uint8_t code;
    uint8_t ext;
} PhysKeyMap;

static const PhysKeyMap s_oricToPs2[8][8] = {
    /* ROW 0 : 7, N, 5, V, RCtrl, 1, X, 3 */
    { {0x3Du, 0}, {0x31u, 0}, {0x2Eu, 0}, {0x2Au, 0}, {0x14u, 1}, {0x16u, 0}, {0x22u, 0}, {0x26u, 0} },
    /* ROW 1 : J, T, R, F, -, ESC, Q, D */
    { {0x3Bu, 0}, {0x2Cu, 0}, {0x2Du, 0}, {0x2Bu, 0}, {0x00u, 0}, {0x76u, 0}, {0x15u, 0}, {0x23u, 0} },
    /* ROW 2 : M, 6, B, 4, LCtrl, Z, 2, C */
    { {0x3Au, 0}, {0x36u, 0}, {0x32u, 0}, {0x25u, 0}, {0x14u, 0}, {0x1Au, 0}, {0x1Eu, 0}, {0x21u, 0} },
    /* ROW 3 : K, 9, ;, -, -, -, \, ' */
    { {0x42u, 0}, {0x46u, 0}, {0x4Cu, 0}, {0x4Eu, 0}, {0x00u, 0}, {0x00u, 0}, {0x5Du, 0}, {0x52u, 0} },
    /* ROW 4 : SPACE, ,, ., UP, LSHIFT, LEFT, DOWN, RIGHT */
    { {0x29u, 0}, {0x41u, 0}, {0x49u, 0}, {0x75u, 1}, {0x12u, 0}, {0x6Bu, 1}, {0x72u, 1}, {0x74u, 1} },
    /* ROW 5 : U, I, O, P, FUNC, DEL, ], [ */
    { {0x3Cu, 0}, {0x43u, 0}, {0x44u, 0}, {0x4Du, 0}, {0x11u, 0}, {0x66u, 0}, {0x5Bu, 0}, {0x54u, 0} },
    /* ROW 6 : Y, H, G, E, -, A, S, W */
    { {0x35u, 0}, {0x33u, 0}, {0x34u, 0}, {0x24u, 0}, {0x00u, 0}, {0x1Cu, 0}, {0x1Bu, 0}, {0x1Du, 0} },
    /* ROW 7 : 8, L, 0, /, RSHIFT, RETURN, -, = */
    { {0x3Eu, 0}, {0x4Bu, 0}, {0x45u, 0}, {0x4Au, 0}, {0x59u, 0}, {0x5Au, 0}, {0x00u, 0}, {0x55u, 0} }
};

static Ps2Decoder  s_ps2Dec;
static bool        s_menuActive = false;
static uint8_t     s_prevRows[8];
static uint8_t     s_prevHotMask = 0u;
static uint64_t    s_lastScanUs  = 0u;

static Ps2KeyEvent s_physQ[PHYS_QUEUE_SIZE];
static uint8_t     s_physHead = 0u;
static uint8_t     s_physTail = 0u;

static void phys_push(uint8_t code, bool extended, bool pressed)
{
    uint8_t next = (uint8_t)((s_physHead + 1u) & PHYS_QUEUE_MASK);
    if (next == s_physTail) {
        return;
    }
    s_physQ[s_physHead].code     = code;
    s_physQ[s_physHead].extended = extended;
    s_physQ[s_physHead].pressed  = pressed;
    s_physQ[s_physHead].source   = 2u; /* Clavier physique Oric */
    s_physHead = next;
}

static bool phys_pop(Ps2KeyEvent *ev)
{
    if (s_physHead == s_physTail) {
        return false;
    }
    *ev = s_physQ[s_physTail];
    s_physTail = (uint8_t)((s_physTail + 1u) & PHYS_QUEUE_MASK);
    return true;
}

static void scan_physical_oric_kbd(void)
{
    uint64_t now = time_us_64();
    if ((now - s_lastScanUs) < PHYS_POLL_US) {
        return;
    }
    s_lastScanUs = now;

    if (!s_menuActive) {
        /* En emulation normale : sonde uniquement FUNC/CTRL + 1..4 */
        bool mod = via_probe_phys_key(4u, 5u) || /* FUNC */
                   via_probe_phys_key(4u, 2u) || /* LCTRL */
                   via_probe_phys_key(4u, 0u);   /* RCTRL */
        uint8_t mask = 0u;
        if (mod) {
            if (via_probe_phys_key(5u, 0u)) mask |= 0x01u; /* 1 -> F1 (NMI) */
            if (via_probe_phys_key(6u, 2u) || via_probe_phys_key(2u, 7u)) mask |= 0x02u; /* 2 ou 0 -> F2 (Reset) */
            if (via_probe_phys_key(7u, 0u)) mask |= 0x04u; /* 3 -> F3 (Moniteur) */
            if (via_probe_phys_key(3u, 2u) || via_probe_phys_key(1u, 3u)) mask |= 0x08u; /* 4 ou 9 -> F4 (Menu) */
        }
        via_restore_keyscan_mux();

        uint8_t rising = (uint8_t)(mask & (uint8_t)(~s_prevHotMask));
        s_prevHotMask = mask;

        if (rising & 0x01u) phys_push(0x05u, false, true); /* F1 */
        if (rising & 0x02u) phys_push(0x06u, false, true); /* F2 */
        if (rising & 0x04u) phys_push(0x04u, false, true); /* F3 */
        if (rising & 0x08u) phys_push(0x0Cu, false, true); /* F4 */
        return;
    }

    /* En mode Menu / Moniteur : scan complet 8x8 de la matrice Oric */
    uint8_t cur[8] = {0};
    for (uint8_t r = 0u; r < 8u; r++) {
        uint8_t rowbits = 0u;
        for (uint8_t c = 0u; c < 8u; c++) {
            if (via_probe_phys_key(c, r)) {
                rowbits |= (uint8_t)(1u << c);
            }
        }
        cur[r] = rowbits;
    }
    via_restore_keyscan_mux();

    bool mod = ((cur[5] & (1u << 4)) != 0u) || /* FUNC */
               ((cur[2] & (1u << 4)) != 0u) || /* CTRL */
               ((cur[0] & (1u << 4)) != 0u);   /* RCTRL */

    for (uint8_t r = 0u; r < 8u; r++) {
        uint8_t diff = (uint8_t)(cur[r] ^ s_prevRows[r]);
        if (diff == 0u) {
            continue;
        }
        for (uint8_t c = 0u; c < 8u; c++) {
            if ((diff & (1u << c)) == 0u) {
                continue;
            }
            bool pressed = (cur[r] & (1u << c)) != 0u;

            if (pressed && mod) {
                /* FUNC/CTRL + 1..4 (et 0=Reset, 9=Menu pour Oric-1) -> F1..F4 */
                if (r == 0u && c == 5u) { phys_push(0x05u, false, true); continue; }
                if ((r == 2u && c == 6u) || (r == 7u && c == 2u)) { phys_push(0x06u, false, true); continue; }
                if (r == 0u && c == 7u) { phys_push(0x04u, false, true); continue; }
                if ((r == 2u && c == 3u) || (r == 3u && c == 1u)) { phys_push(0x0Cu, false, true); continue; }
                /* FUNC/CTRL + Fleche Droite -> TAB */
                if (r == 4u && c == 7u) { phys_push(0x0Du, false, true); continue; }
            }

            const PhysKeyMap *km = &s_oricToPs2[r][c];
            if (km->code != 0u) {
                phys_push(km->code, km->ext != 0u, pressed);
            }
        }
    }
    memcpy(s_prevRows, cur, sizeof(s_prevRows));
}

void input_kbd_init(void)
{
    ps2_decoder_reset(&s_ps2Dec);
    ps2_queue_clear();
    memset(s_prevRows, 0, sizeof(s_prevRows));
    s_prevHotMask = 0u;
    s_physHead    = 0u;
    s_physTail    = 0u;
    s_menuActive  = false;
}

void input_kbd_clear(void)
{
    ps2_decoder_reset(&s_ps2Dec);
    ps2_queue_clear();
    s_physHead = 0u;
    s_physTail = 0u;
    /* Synchronise s_prevRows / s_prevHotMask avec l'etat physique actuel pour eviter tout rebond */
    if (s_menuActive) {
        for (uint8_t r = 0u; r < 8u; r++) {
            uint8_t rowbits = 0u;
            for (uint8_t c = 0u; c < 8u; c++) {
                if (via_probe_phys_key(c, r)) {
                    rowbits |= (uint8_t)(1u << c);
                }
            }
            s_prevRows[r] = rowbits;
        }
        via_restore_keyscan_mux();
    } else {
        memset(s_prevRows, 0, sizeof(s_prevRows));
        s_prevHotMask = 0x0Fu; /* Evite un declenchement immediat si une touche est encore maintenue */
        bool mod = via_probe_phys_key(4u, 5u) || via_probe_phys_key(4u, 2u) || via_probe_phys_key(4u, 0u);
        uint8_t mask = 0u;
        if (mod) {
            if (via_probe_phys_key(5u, 0u)) mask |= 0x01u;
            if (via_probe_phys_key(6u, 2u)) mask |= 0x02u;
            if (via_probe_phys_key(7u, 0u)) mask |= 0x04u;
            if (via_probe_phys_key(3u, 2u)) mask |= 0x08u;
        }
        via_restore_keyscan_mux();
        s_prevHotMask = mask;
    }
}

bool input_kbd_set_menu_active(bool active)
{
    bool prev = s_menuActive;
    if (!active && prev) {
        /* Attendre le relachement de ESC / FUNC / CTRL sur le clavier Oric avant retour ROM */
        uint32_t guard = 0u;
        while (guard++ < 200u &&
               (via_probe_phys_key(5u, 1u) || /* ESC */
                via_probe_phys_key(4u, 5u) || /* FUNC */
                via_probe_phys_key(4u, 2u) || /* LCTRL */
                via_probe_phys_key(4u, 0u)))  /* RCTRL */ {
            sleep_ms(5);
        }
        via_restore_keyscan_mux();
    }
    s_menuActive = active;
    input_kbd_clear();
    return prev;
}

bool input_kbd_poll(Ps2KeyEvent *ev)
{
    uint8_t raw = 0;
    while (ps2_queue_pop(&raw)) {
        if (ps2_decoder_feed(&s_ps2Dec, raw, ev)) {
            return true;
        }
    }

    scan_physical_oric_kbd();
    return phys_pop(ev);
}
