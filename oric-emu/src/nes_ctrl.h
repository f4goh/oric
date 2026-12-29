/*
 * Pilote manette NES via PIO1
 */

#ifndef NES_CTRL_H
#define NES_CTRL_H

#include <stdbool.h>
#include <stdint.h>

bool    nes_begin(void);
void    nes_read_start(void);
void    nes_read_finish(void);
uint8_t nes_get_state_1(void);
uint8_t nes_read_blocking(void);
bool    nes_poll_nonblocking(uint8_t *bits_out);

#endif /* NES_CTRL_H */
