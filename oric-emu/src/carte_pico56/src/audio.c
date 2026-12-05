/*
 * Pilote Audio PWM + AY-3-8910 (emu2149)
 */

#include "audio.h"
#include "emu2149.h"

#include "hardware/gpio.h"
#include "hardware/pwm.h"

#include <string.h>

#define PWM_WRAP 1024U

static PSG     *s_psg0       = NULL;
static uint     s_audioSlice = 0;
static uint     s_audioChan  = 0;
static uint8_t  s_psg0Reg    = 0;
static int32_t  s_lp         = 512;
static bool     s_mute       = false;
static uint8_t  s_volPercent = 100u;
static bool     s_dcFilter   = true;

void audioSetMute(bool mute)
{
    s_mute = mute;
}

void audioSetVolume(uint8_t percent)
{
    if (percent > 100u) percent = 100u;
    s_volPercent = percent;
}

void audioSetDcFilter(bool enable)
{
    s_dcFilter = enable;
}

void audioInit(int psgClock, int sampleRate)
{
    s_psg0 = PSG_new((uint32_t)psgClock, (uint32_t)sampleRate);
    PSG_setVolumeMode(s_psg0, EMU2149_VOL_AY_3_8910);
    PSG_reset(s_psg0);

    gpio_set_function(PIN_AUDIO_PWM, GPIO_FUNC_PWM);
    gpio_set_function(PIN_AUDIO_PWM + 1u, GPIO_FUNC_PWM);
    s_audioSlice = pwm_gpio_to_slice_num(PIN_AUDIO_PWM);
    s_audioChan  = pwm_gpio_to_channel(PIN_AUDIO_PWM);

    pwm_set_clkdiv_int_frac(s_audioSlice, 1, 0);
    pwm_set_wrap(s_audioSlice, PWM_WRAP);
    pwm_set_both_levels(s_audioSlice, 0, 0);
    pwm_set_enabled(s_audioSlice, true);
}

void audioReset(void)
{
    if (s_psg0) {
        PSG_reset(s_psg0);
    }
    s_psg0Reg = 0;
    s_lp = 512;
}

void __not_in_flash_func(audioUpdate)(void)
{
    if (!s_psg0) {
        return;
    }

    int16_t sample = PSG_calc(s_psg0);
    if (s_mute || s_volPercent == 0u) {
        pwm_set_both_levels(s_audioSlice, 512u, 512u);
        return;
    }
    int32_t scaled = ((int32_t)sample * (int32_t)s_volPercent) / 100;
    int32_t pwm = (scaled >> 4) + 512;

    if (pwm < 0)    pwm = 0;
    if (pwm > 1023) pwm = 1023;

    /* Filtre passe-bas IIR simple */
    if (s_dcFilter) {
        s_lp += (AUDIO_FILTER_ALPHA * (pwm - s_lp)) >> 8;
    } else {
        s_lp = pwm;
    }

    int32_t out = s_lp;
    if (out < 0)    out = 0;
    if (out > 1023) out = 1023;

    /* Mono sur les deux sorties PWM (GPIO 20 et GPIO 21) */
    pwm_set_both_levels(s_audioSlice, (uint16_t)out, (uint16_t)out);
}

uint8_t __not_in_flash_func(audioReadPsg0)(void)
{
    return s_psg0 ? PSG_readReg(s_psg0, s_psg0Reg) : 0;
}

void __not_in_flash_func(audioWritePsg0)(uint16_t addr, uint8_t val)
{
    if (!s_psg0) {
        return;
    }
    if ((addr & 0x01u) == 0u) {
        s_psg0Reg = val;
    } else {
        PSG_writeReg(s_psg0, s_psg0Reg, val);
    }
}

uint8_t audioSize(void)
{
    return (uint8_t)sizeof(savePSG);
}

void audioSaveState(uint8_t *dst)
{
    if (s_psg0 && dst) {
        memcpy(dst, s_psg0, sizeof(savePSG));
    }
}

void audioLoadState(const uint8_t *src)
{
    if (s_psg0 && src) {
        memcpy(s_psg0, src, sizeof(savePSG));
    }
}
