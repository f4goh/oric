/*
 * Emulation ULA Oric Atmos
 */

#include "ula.h"
#include "bus.h"
#include "ps2_kbd.h"
#include "nes_ctrl.h"
#include "pico/stdlib.h"

#include <string.h>

extern const uint8_t charset[];

/* Palette VGA 3 bits sur GPIO 2..4 (bit0=R, bit1=G, bit2=B) */
static uint8_t s_vgaPal[8] = {
    0x00u, /* noir */
    0x01u, /* rouge */
    0x02u, /* vert */
    0x03u, /* jaune */
    0x04u, /* bleu */
    0x05u, /* magenta */
    0x06u, /* cyan */
    0x07u  /* blanc */
};
static UlaPalette s_curPal = ULA_PAL_RGB;

void ula_set_palette(UlaPalette pal)
{
    s_curPal = (UlaPalette)((uint8_t)pal & 3u);
    uint8_t mono = 0x07u;
    if (s_curPal == ULA_PAL_RGB) {
        for (uint8_t i = 0u; i < 8u; i++) {
            s_vgaPal[i] = i;
        }
        return;
    }
    if (s_curPal == ULA_PAL_GREEN) mono = 0x02u;
    else if (s_curPal == ULA_PAL_AMBER) mono = 0x03u;
    s_vgaPal[0] = 0x00u;
    for (uint8_t i = 1u; i < 8u; i++) {
        s_vgaPal[i] = mono;
    }
}

UlaPalette ula_get_palette(void)
{
    return s_curPal;
}

volatile uint8_t ula_nesValue = 0xFFu;
volatile uint8_t ula_nesSt    = 0x00u;

void ula_init(Ula *u)
{
    ps2kbd_begin();
    ps2kbd_write(0xEDu);
    ps2kbd_write(0x02u);

    nes_begin();
    nes_read_start();
    ula_reset(u);
}

void ula_reset(Ula *u)
{
    u->pattr         = 0;
    u->pattrSave     = 0;
    u->blink_counter = 0;
    u->enMonitor     = false;
}

void ula_monitor(Ula *u, bool enable)
{
    if (enable && !u->enMonitor) {
        u->enMonitor = true;
        u->pattrSave = u->pattr;
        u->pattr    &= (uint8_t)~PATTR_HIRES;
    } else if (!enable && u->enMonitor) {
        u->enMonitor = false;
        u->pattr     = u->pattrSave;
    }
}

void __not_in_flash_func(ula_render_oric_line)(
    uint8_t       *pattr_io,
    uint16_t       y,
    const uint8_t *oric_ram,
    const uint8_t *text_override,
    const uint8_t *charset_override,
    bool           blink_hide,
    uint8_t        fb_out[ORIC_FRAMEBUFFER_SIZE])
{
    uint8_t  pattr = *pattr_io;
    uint8_t  lattr = 0;
    uint8_t  fgcol = 7;
    uint8_t  bgcol = 0;
    uint8_t *p     = fb_out;

    for (uint16_t x = 0; x < ORIC_SCREEN_COLS; x++) {
        uint8_t ch, pat;

        if ((pattr & PATTR_HIRES) && y < 200u) {
            ch = pat = oric_ram[ORIC_HIRES_ADDR + y * ORIC_SCREEN_COLS + x];
        } else {
            uint16_t cell = (uint16_t)((y >> 3) * ORIC_SCREEN_COLS + x);
            ch = text_override ? text_override[cell]
                               : oric_ram[ORIC_SCREEN_ADDR + cell];

            int off = ((lattr & LATTR_DSIZE) ? (y >> 1) : y) & 7;
            const uint8_t *base;
            if (pattr & PATTR_HIRES) {
                base = oric_ram + ((lattr & LATTR_ALT) ? 0x9C00u : 0x9800u);
            } else if (lattr & LATTR_ALT) {
                base = oric_ram + 0xB800u;
            } else {
                base = charset_override ? charset_override : (oric_ram + 0xB400u);
            }
            pat = base[((ch & 0x7Fu) << 3) | (uint16_t)off];
        }

        if (!(ch & 0x60u)) {
            pat = 0x00u;
            switch (ch & 0x18u) {
                case 0x00u: fgcol = ch & 7u; break;
                case 0x08u: lattr = ch & 7u; break;
                case 0x10u: bgcol = ch & 7u; break;
                case 0x18u: pattr = ch & 7u; break;
            }
        }

        uint8_t c_fg = fgcol;
        uint8_t c_bg = bgcol;

        if (ch & 0x80u) {
            c_fg ^= 0x07u;
            c_bg ^= 0x07u;
        }
        if ((lattr & LATTR_BLINK) && blink_hide) {
            c_fg = c_bg;
        }

        uint8_t c0 = (pat & 0x20u) ? c_fg : c_bg;
        uint8_t c1 = (pat & 0x10u) ? c_fg : c_bg;
        *p++ = (uint8_t)((c0 << 4) | c1);

        c0 = (pat & 0x08u) ? c_fg : c_bg;
        c1 = (pat & 0x04u) ? c_fg : c_bg;
        *p++ = (uint8_t)((c0 << 4) | c1);

        c0 = (pat & 0x02u) ? c_fg : c_bg;
        c1 = (pat & 0x01u) ? c_fg : c_bg;
        *p++ = (uint8_t)((c0 << 4) | c1);
    }

    *pattr_io = pattr;
}

void __not_in_flash_func(ula_scanline)(Ula *u, uint16_t y, uint8_t *vga_out)
{
    if (y >= ORIC_SCREEN_HEIGHT) {
        memset(vga_out, 0, 320);
        return;
    }

    bool blink_hide = (u->blink_counter & 0x10) != 0;
    uint8_t pattr   = u->enMonitor ? 0u : u->pattr;

    ula_render_oric_line(&pattr,
                         y,
                         ram,
                         u->enMonitor ? ramMoni : NULL,
                         u->enMonitor ? charset : NULL,
                         blink_hide,
                         u->fb);

    if (!u->enMonitor) {
        u->pattr = pattr;
    }

    /* Centrage dans 320 pixels virtuels : 40 px noir | 240 px Oric | 40 px noir */
    int pos = 0;
    for (int i = 0; i < 40; i++) {
        vga_out[pos++] = 0;
    }
    for (int i = 0; i < (int)ORIC_FRAMEBUFFER_SIZE; i++) {
        uint8_t v = u->fb[i];
        vga_out[pos++] = s_vgaPal[(v >> 4) & 0x07u];
        vga_out[pos++] = s_vgaPal[v & 0x07u];
    }
    for (int i = 0; i < 40; i++) {
        vga_out[pos++] = 0;
    }
}

void __not_in_flash_func(ula_endframe)(Ula *u)
{
    /* Vide completement le FIFO PS/2 pour ne jamais perdre une sequence E0/F0 */
    for (int i = 0; i < 8; i++) {
        uint8_t c = ps2kbd_read();
        if (c == 0) {
            break;
        }
        ps2_queue_push(c);
    }

    nes_read_finish();
    nes_read_start();
    ula_nesValue = nes_get_state_1();
    ula_nesSt    = 1;

    u->blink_counter = (u->blink_counter + 1) & 0x1F;
}
