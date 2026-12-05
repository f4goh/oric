/*
 * Abstraction entree clavier (PS/2 sur PIO1 pour RP2040 VGA)
 */

#ifndef ORIC_INPUT_KBD_H
#define ORIC_INPUT_KBD_H

#include <stdbool.h>
#include "ps2_kbd.h"

void input_kbd_init(void);
void input_kbd_clear(void);
bool input_kbd_poll(Ps2KeyEvent *ev);

#endif /* ORIC_INPUT_KBD_H */
