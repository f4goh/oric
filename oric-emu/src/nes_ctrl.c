/*
 * Pilote manette NES via PIO1
 */

#include "nes_ctrl.h"
#include "config.h"
#include "nes.pio.h"

#include "hardware/gpio.h"
#include "hardware/pio.h"

static PIO     s_nesPio    = pio1;
static int     s_nesSm     = -1;
static uint8_t s_nesState1 = 0xFFu;

uint8_t nes_get_state_1(void)
{
    return s_nesState1;
}

uint8_t nes_read_blocking(void)
{
    return s_nesState1;
}

bool nes_begin(void)
{
    if (!pio_can_add_program(s_nesPio, &nes_program)) {
        return false;
    }
    int sm = pio_claim_unused_sm(s_nesPio, true);
    if (sm < 0) {
        return false;
    }
    s_nesSm = sm;

    uint offset = pio_add_program(s_nesPio, &nes_program);
    pio_sm_config c = nes_program_get_default_config(offset);

    sm_config_set_sideset_pins(&c, PIN_NES_CLOCK);
    sm_config_set_in_pins(&c, PIN_NES_DATA);
    sm_config_set_set_pins(&c, PIN_NES_LATCH, 1);

    pio_gpio_init(s_nesPio, PIN_NES_CLOCK);
    pio_gpio_init(s_nesPio, PIN_NES_DATA);
    pio_gpio_init(s_nesPio, PIN_NES_LATCH);

    gpio_pull_up(PIN_NES_DATA);

    pio_sm_set_pindirs_with_mask(
        s_nesPio, (uint)s_nesSm,
        (1u << PIN_NES_CLOCK) | (1u << PIN_NES_LATCH),
        (1u << PIN_NES_CLOCK) | (1u << PIN_NES_DATA) | (1u << PIN_NES_LATCH));

    sm_config_set_in_shift(&c, false, true, 8);
    sm_config_set_clkdiv(&c, 266.0f);

    pio_set_irq0_source_enabled(s_nesPio,
                                (enum pio_interrupt_source)(pis_interrupt0 + s_nesSm),
                                false);
    pio_sm_clear_fifos(s_nesPio, (uint)s_nesSm);
    pio_sm_init(s_nesPio, (uint)s_nesSm, offset, &c);
    pio_sm_set_enabled(s_nesPio, (uint)s_nesSm, true);

    return true;
}

void __not_in_flash_func(nes_read_start)(void)
{
    pio_interrupt_clear(s_nesPio, 0);
}

void __not_in_flash_func(nes_read_finish)(void)
{
    uint32_t value = (s_nesSm >= 0) ? pio_sm_get_blocking(s_nesPio, (uint)s_nesSm) : 0xFFu;
    s_nesState1 = (uint8_t)(value & 0xFFu);
}

bool __not_in_flash_func(nes_poll_nonblocking)(uint8_t *bits_out)
{
    extern volatile uint8_t ula_nesValue;
    extern volatile uint8_t ula_nesSt;
    if (ula_nesSt == 0u) {
        return false;
    }
    if (bits_out) {
        *bits_out = ula_nesValue;
    }
    ula_nesSt = 0u;
    return true;
}
