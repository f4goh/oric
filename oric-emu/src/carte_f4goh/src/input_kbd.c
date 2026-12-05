/*
 * Abstraction entree clavier (PS/2 sur PIO1 pour RP2040 VGA)
 */

#include "input_kbd.h"

static Ps2Decoder s_ps2Dec;

void input_kbd_init(void)
{
    ps2_decoder_reset(&s_ps2Dec);
    ps2_queue_clear();
}

void input_kbd_clear(void)
{
    ps2_decoder_reset(&s_ps2Dec);
    ps2_queue_clear();
}

bool input_kbd_poll(Ps2KeyEvent *ev)
{
    uint8_t raw = 0;
    while (ps2_queue_pop(&raw)) {
        if (ps2_decoder_feed(&s_ps2Dec, raw, ev)) {
            return true;
        }
    }
    return false;
}
