/*
 * Interface video VGA + ULA
 */

#include "video.h"
#include "vga.h"
#include "vga_modes.h"
#include "ula.h"
#include "audio.h"

#include "hardware/clocks.h"
#include "pico/stdlib.h"

#define MAX_SYS_CLOCK_KHZ 270000L

static Ula s_ula;

static void setClosestClockFreqKhz(uint32_t clockKHz)
{
    if (clockKHz > (uint32_t)MAX_SYS_CLOCK_KHZ) {
        clockKHz = (uint32_t)MAX_SYS_CLOCK_KHZ;
    }
    clockKHz = (clockKHz / 10u) * 10u;

    uint32_t offset = 0;
    while (!set_sys_clock_khz(clockKHz + offset, false)) {
        offset += 10u;
        if (clockKHz > offset && set_sys_clock_khz(clockKHz - offset, false)) {
            break;
        }
    }
}

static void __time_critical_func(on_scanline)(uint16_t y, VgaParams *params, uint8_t *pixels)
{
    (void)params;
    ula_scanline(&s_ula, y, pixels);
}

static void __time_critical_func(on_end_frame)(uint64_t frame)
{
    (void)frame;
    ula_endframe(&s_ula);
}

static void __time_critical_func(on_end_scanline)(void)
{
    audioUpdate();
}

void monitorEnable(bool enable)
{
    ula_monitor(&s_ula, enable);
}

uint8_t videoGetPattr(void)
{
    return s_ula.enMonitor ? s_ula.pattrSave : s_ula.pattr;
}

void videoSetMode(uint8_t hires)
{
    uint8_t mode = hires ? PATTR_HIRES : 0u;
    if (s_ula.enMonitor) {
        s_ula.pattrSave = mode;
    } else {
        s_ula.pattr = mode;
    }
}

void videoSetPalette(uint8_t pal)
{
    ula_set_palette((UlaPalette)(pal & 3u));
}

uint8_t videoGetPalette(void)
{
    return (uint8_t)ula_get_palette();
}

void videoInit(void)
{
    ula_init(&s_ula);

    VgaInitParams initParams;
    initParams.params          = vgaGetParams(VGA_640_480_60HZ, 2);
    initParams.scanlineFn      = on_scanline;
    initParams.endOfFrameFn    = on_end_frame;
    initParams.endOfScanlineFn = on_end_scanline;

    uint32_t minClock = vgaMinimumPioClockKHz(&initParams.params);
    uint32_t sysClock = minClock;
    while (sysClock + minClock < (uint32_t)MAX_SYS_CLOCK_KHZ) {
        sysClock += minClock;
    }

    setClosestClockFreqKhz(sysClock);
    vgaInit(initParams);
}
