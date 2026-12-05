/*
 * Pilote VGA PIO0 + DMA (Core 1)
 * Buffers statiques alignes (aucun malloc).
 */

#include "vga.h"
#include "config.h"
#include "vga.pio.h"
#include "pio_utils.h"
#include "divider.h"

#include "hardware/clocks.h"
#include "hardware/dma.h"
#include "hardware/irq.h"
#include "hardware/pio.h"
#include "pico/multicore.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

#define VGA_PIO              pio0_hw
#define SYNC_SM              0U
#define RGB_SM               1U

#define END_OF_SCANLINE_MSG  0x40000000u
#define END_OF_FRAME_MSG     0x80000000u

static uint32_t __aligned(4) s_syncDataActive[4];
static uint32_t __aligned(4) s_syncDataPorch[4];
static uint32_t __aligned(4) s_syncDataSync[4];

/* Buffers 8 bits statiques (320 octets chacun en 640x480/2) */
static uint8_t __aligned(4) s_rgbBufferEven[VGA_MAX_VIRTUAL_WIDTH];
static uint8_t __aligned(4) s_rgbBufferOdd[VGA_MAX_VIRTUAL_WIDTH];

static int           s_syncDmaChan = 0;
static int           s_rgbDmaChan  = 0;
static VgaInitParams s_vgaParams;

uint32_t vgaMinimumPioClockKHz(const VgaParams *params)
{
    if (!params) {
        return 0;
    }
    return params->pixelClockKHz * vga_rgb_LOOP_TICKS / params->hPixelScale;
}

static bool buildSyncData(void)
{
    uint32_t sysClockKHz = clock_get_hz(clk_sys) / 1000u;
    uint32_t minClockKHz = vgaMinimumPioClockKHz(&s_vgaParams.params);
    if (minClockKHz < 50000u) {
        minClockKHz *= 2u;
    }

    if (sysClockKHz < minClockKHz) {
        return false;
    }

    s_vgaParams.params.pioDivider = roundf((float)sysClockKHz / (float)minClockKHz);
    s_vgaParams.params.pioFreqKHz = (float)sysClockKHz / s_vgaParams.params.pioDivider;
    s_vgaParams.params.pioClocksPerPixel =
        s_vgaParams.params.pioFreqKHz / (float)s_vgaParams.params.pixelClockKHz;
    s_vgaParams.params.pioClocksPerScaledPixel =
        s_vgaParams.params.pioFreqKHz * (float)s_vgaParams.params.hPixelScale /
        (float)s_vgaParams.params.pixelClockKHz;

    const uint32_t activeTicks = (uint32_t)roundf(s_vgaParams.params.pioClocksPerPixel *
        (float)s_vgaParams.params.hSyncParams.displayPixels) - vga_sync_SETUP_OVERHEAD;
    const uint32_t fPorchTicks = (uint32_t)roundf(s_vgaParams.params.pioClocksPerPixel *
        (float)s_vgaParams.params.hSyncParams.frontPorchPixels) - vga_sync_SETUP_OVERHEAD;
    const uint32_t syncTicks   = (uint32_t)roundf(s_vgaParams.params.pioClocksPerPixel *
        (float)s_vgaParams.params.hSyncParams.syncPixels) - vga_sync_SETUP_OVERHEAD;
    const uint32_t bPorchTicks = (uint32_t)roundf(s_vgaParams.params.pioClocksPerPixel *
        (float)s_vgaParams.params.hSyncParams.backPorchPixels) - vga_sync_SETUP_OVERHEAD;

    const uint32_t hSyncOff = (s_vgaParams.params.hSyncParams.syncHigh ? 0u : 1u) << vga_sync_WORD_HSYNC_OFFSET;
    const uint32_t hSyncOn  = (s_vgaParams.params.hSyncParams.syncHigh ? 1u : 0u) << vga_sync_WORD_HSYNC_OFFSET;
    const uint32_t vSyncOff = (s_vgaParams.params.vSyncParams.syncHigh ? 0u : 1u) << vga_sync_WORD_VSYNC_OFFSET;
    const uint32_t vSyncOn  = (s_vgaParams.params.vSyncParams.syncHigh ? 1u : 0u) << vga_sync_WORD_VSYNC_OFFSET;

    const uint32_t instIrq = (uint32_t)pio_encode_irq_set(false, vga_rgb_RGB_IRQ) << vga_sync_WORD_EXEC_OFFSET;
    const uint32_t instNop = (uint32_t)pio_encode_nop() << vga_sync_WORD_EXEC_OFFSET;

    s_syncDataActive[0] = instIrq | vSyncOff | hSyncOff | activeTicks;
    s_syncDataActive[1] = instNop | vSyncOff | hSyncOff | fPorchTicks;
    s_syncDataActive[2] = instNop | vSyncOff | hSyncOn  | syncTicks;
    s_syncDataActive[3] = instNop | vSyncOff | hSyncOff | bPorchTicks;

    s_syncDataPorch[0]  = instNop | vSyncOff | hSyncOff | activeTicks;
    s_syncDataPorch[1]  = instNop | vSyncOff | hSyncOff | fPorchTicks;
    s_syncDataPorch[2]  = instNop | vSyncOff | hSyncOn  | syncTicks;
    s_syncDataPorch[3]  = instNop | vSyncOff | hSyncOff | bPorchTicks;

    s_syncDataSync[0]   = instNop | vSyncOn  | hSyncOff | activeTicks;
    s_syncDataSync[1]   = instNop | vSyncOn  | hSyncOff | fPorchTicks;
    s_syncDataSync[2]   = instNop | vSyncOn  | hSyncOn  | syncTicks;
    s_syncDataSync[3]   = instNop | vSyncOn  | hSyncOff | bPorchTicks;

    return true;
}

static void vgaInitSync(void)
{
    buildSyncData();

    for (uint i = 0; i < 2; i++) {
        pio_gpio_init(VGA_PIO, PIN_VGA_SYNC_BASE + i);
    }

    uint syncProgOffset = pio_add_program(VGA_PIO, &vga_sync_program);
    pio_sm_set_consecutive_pindirs(VGA_PIO, SYNC_SM, PIN_VGA_SYNC_BASE, 2, true);

    pio_sm_config syncConfig = vga_sync_program_get_default_config(syncProgOffset);
    sm_config_set_out_pins(&syncConfig, PIN_VGA_SYNC_BASE, 2);
    sm_config_set_clkdiv(&syncConfig, s_vgaParams.params.pioDivider);
    sm_config_set_out_shift(&syncConfig, true, true, 32);
    sm_config_set_fifo_join(&syncConfig, PIO_FIFO_JOIN_TX);
    pio_sm_init(VGA_PIO, SYNC_SM, syncProgOffset, &syncConfig);

    s_syncDmaChan = dma_claim_unused_channel(true);
    dma_channel_config cfg = dma_channel_get_default_config((uint)s_syncDmaChan);
    channel_config_set_transfer_data_size(&cfg, DMA_SIZE_32);
    channel_config_set_read_increment(&cfg, true);
    channel_config_set_write_increment(&cfg, false);
    channel_config_set_dreq(&cfg, pio_get_dreq(VGA_PIO, SYNC_SM, true));

    dma_channel_configure((uint)s_syncDmaChan, &cfg, &VGA_PIO->txf[SYNC_SM], s_syncDataSync, 4, false);
    dma_channel_set_irq0_enabled((uint)s_syncDmaChan, true);
}

static void vgaInitRgb(void)
{
    const uint32_t rgbCyclesPerPixel = (uint32_t)roundf(s_vgaParams.params.pioClocksPerScaledPixel);

    uint16_t rgbInstr[vga_rgb_program.length];
    memcpy(rgbInstr, vga_rgb_program.instructions, sizeof(rgbInstr));
    rgbInstr[vga_rgb_DELAY_INSTR] |= pio_encode_delay(rgbCyclesPerPixel - vga_rgb_LOOP_TICKS);

    pio_program_t rgbProgram = {
        .instructions = rgbInstr,
        .length       = vga_rgb_program.length,
        .origin       = vga_rgb_program.origin,
    };

    for (uint i = 0; i < 3; i++) {
        pio_gpio_init(VGA_PIO, PIN_VGA_RGB_BASE + i);
    }

    pio_sm_set_consecutive_pindirs(VGA_PIO, RGB_SM, PIN_VGA_RGB_BASE, 3, true);
    pio_set_y(VGA_PIO, RGB_SM, s_vgaParams.params.hVirtualPixels - 1u);

    uint rgbProgOffset = pio_add_program(VGA_PIO, &rgbProgram);
    pio_sm_config rgbConfig = vga_rgb_program_get_default_config(rgbProgOffset);

    sm_config_set_out_pins(&rgbConfig, PIN_VGA_RGB_BASE, 3);
    sm_config_set_clkdiv(&rgbConfig, s_vgaParams.params.pioDivider);
    sm_config_set_fifo_join(&rgbConfig, PIO_FIFO_JOIN_TX);
    sm_config_set_out_shift(&rgbConfig, true, true, 8);
    pio_sm_init(VGA_PIO, RGB_SM, rgbProgOffset, &rgbConfig);

    s_rgbDmaChan = dma_claim_unused_channel(true);
    dma_channel_config cfg = dma_channel_get_default_config((uint)s_rgbDmaChan);
    channel_config_set_transfer_data_size(&cfg, DMA_SIZE_8);
    channel_config_set_read_increment(&cfg, true);
    channel_config_set_write_increment(&cfg, false);
    channel_config_set_dreq(&cfg, pio_get_dreq(VGA_PIO, RGB_SM, true));

    dma_channel_configure((uint)s_rgbDmaChan, &cfg, &VGA_PIO->txf[RGB_SM],
                          s_rgbBufferEven, s_vgaParams.params.hVirtualPixels, false);
    dma_channel_set_irq0_enabled((uint)s_rgbDmaChan, true);
}

static void __time_critical_func(dmaIrqHandler)(void)
{
    static int currentTimingLine  = -1;
    static int currentDisplayLine = -1;

    if (dma_hw->ints0 & (1u << s_syncDmaChan)) {
        dma_hw->ints0 = 1u << s_syncDmaChan;

        if (++currentTimingLine >= (int)s_vgaParams.params.vSyncParams.totalPixels) {
            currentTimingLine  = 0;
            currentDisplayLine = 0;
        }

        if (currentTimingLine < (int)s_vgaParams.params.vSyncParams.syncPixels) {
            dma_channel_set_read_addr((uint)s_syncDmaChan, s_syncDataSync, true);
        } else if (currentTimingLine < (int)(s_vgaParams.params.vSyncParams.syncPixels +
                                             s_vgaParams.params.vSyncParams.backPorchPixels)) {
            dma_channel_set_read_addr((uint)s_syncDmaChan, s_syncDataPorch, true);
        } else if (currentTimingLine < (int)(s_vgaParams.params.vSyncParams.totalPixels -
                                             s_vgaParams.params.vSyncParams.frontPorchPixels)) {
            dma_channel_set_read_addr((uint)s_syncDmaChan, s_syncDataActive, true);
        } else {
            dma_channel_set_read_addr((uint)s_syncDmaChan, s_syncDataPorch, true);
        }
        multicore_fifo_push_timeout_us(END_OF_SCANLINE_MSG | (uint32_t)currentTimingLine, 0);
    }

    if (dma_hw->ints0 & (1u << s_rgbDmaChan)) {
        dma_hw->ints0 = 1u << s_rgbDmaChan;

        divmod_result_t pxLineVal = divmod_u32u32((uint32_t)currentDisplayLine++, s_vgaParams.params.vPixelScale);
        uint32_t pxLine    = to_quotient_u32(pxLineVal);
        uint32_t pxLineRpt = to_remainder_u32(pxLineVal);

        dma_channel_set_read_addr((uint)s_rgbDmaChan,
                                  (pxLine & 1u) ? s_rgbBufferOdd : s_rgbBufferEven, true);

        if (pxLineRpt == 0u) {
            uint32_t requestLine = pxLine + 1u;
            if (requestLine >= s_vgaParams.params.vVirtualPixels) {
                requestLine -= s_vgaParams.params.vVirtualPixels;
            }
            multicore_fifo_push_timeout_us(requestLine, 0);

            if (requestLine == s_vgaParams.params.vVirtualPixels - 1u) {
                multicore_fifo_push_timeout_us(END_OF_FRAME_MSG, 0);
            }
        }
    }
}

static void __time_critical_func(vgaLoop)(void)
{
    uint64_t frameNumber = 0;
    while (1) {
        uint32_t msg = multicore_fifo_pop_blocking();

        if (msg == END_OF_FRAME_MSG) {
            if (s_vgaParams.endOfFrameFn) {
                s_vgaParams.endOfFrameFn(frameNumber);
            }
            frameNumber++;
        } else if (msg & END_OF_SCANLINE_MSG) {
            if (s_vgaParams.endOfScanlineFn) {
                s_vgaParams.endOfScanlineFn();
            }
        } else {
            uint16_t line = (uint16_t)(msg & 0xFFFu);
            uint8_t *dst  = (line & 1u) ? s_rgbBufferOdd : s_rgbBufferEven;
            s_vgaParams.scanlineFn(line, &s_vgaParams.params, dst);
        }
    }
}

void vgaInit(VgaInitParams params)
{
    s_vgaParams = params;
    memset(s_rgbBufferEven, 0, sizeof(s_rgbBufferEven));
    memset(s_rgbBufferOdd, 0, sizeof(s_rgbBufferOdd));

    vgaInitSync();
    vgaInitRgb();

    irq_set_exclusive_handler(DMA_IRQ_0, dmaIrqHandler);
    irq_set_enabled(DMA_IRQ_0, true);
    dma_channel_start((uint)s_syncDmaChan);
    dma_channel_start((uint)s_rgbDmaChan);

    pio_sm_set_enabled(VGA_PIO, SYNC_SM, true);
    pio_sm_set_enabled(VGA_PIO, RGB_SM, true);

    multicore_launch_core1(vgaLoop);
}

VgaInitParams vgaCurrentParams(void)
{
    return s_vgaParams;
}
