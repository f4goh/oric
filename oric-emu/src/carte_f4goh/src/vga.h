/*
 * Pilote VGA PIO0 + DMA (Core 1)
 */

#ifndef VGA_H
#define VGA_H

#include <stdbool.h>
#include <stdint.h>

#define VGA_MAX_VIRTUAL_WIDTH 640U

typedef struct {
    uint32_t displayPixels;
    uint32_t frontPorchPixels;
    uint32_t syncPixels;
    uint32_t backPorchPixels;
    uint32_t totalPixels;
    float    freqHz;
    bool     syncHigh;
} VgaSyncParams;

typedef struct {
    uint32_t      pixelClockKHz;
    VgaSyncParams hSyncParams;
    VgaSyncParams vSyncParams;
    uint32_t      hPixelScale;
    uint32_t      vPixelScale;
    uint32_t      hVirtualPixels;
    uint32_t      vVirtualPixels;
    float         pioDivider;
    float         pioFreqKHz;
    float         pioClocksPerPixel;
    float         pioClocksPerScaledPixel;
} VgaParams;

typedef void (*vgaScanlineRgbFn)(uint16_t y, VgaParams *params, uint8_t *pixels);
typedef void (*vgaEndOfFrameFn)(uint64_t frameNumber);
typedef void (*vgaEndOfScanlineFn)(void);

typedef struct {
    VgaParams          params;
    vgaScanlineRgbFn   scanlineFn;
    vgaEndOfFrameFn    endOfFrameFn;
    vgaEndOfScanlineFn endOfScanlineFn;
} VgaInitParams;

uint32_t      vgaMinimumPioClockKHz(const VgaParams *params);
void          vgaInit(VgaInitParams params);
VgaInitParams vgaCurrentParams(void);

#endif /* VGA_H */
