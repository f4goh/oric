/*
 * Parametres VGA standards
 */

#include "vga_modes.h"

static void vgaUpdateTotalPixels(VgaSyncParams *params)
{
    if (!params) {
        return;
    }
    params->totalPixels = params->displayPixels +
                          params->frontPorchPixels +
                          params->syncPixels +
                          params->backPorchPixels;
}

VgaParams vgaGetParams(VgaMode mode, int pixelScale)
{
    if (pixelScale < 1) {
        pixelScale = 1;
    }

    VgaParams params = {0};

    switch (mode) {
        case VGA_640_480_60HZ:
            params.pixelClockKHz = 25175;
            params.hSyncParams = (VgaSyncParams){ 640, 16, 96, 48, 0, 0.0f, false };
            params.vSyncParams = (VgaSyncParams){ 480, 10,  2, 33, 0, 0.0f, false };
            break;

        case VGA_640_400_70HZ:
            params.pixelClockKHz = 25175;
            params.hSyncParams = (VgaSyncParams){ 640, 16, 96, 48, 0, 0.0f, false };
            params.vSyncParams = (VgaSyncParams){ 400, 12,  2, 35, 0, 0.0f, true  };
            break;

        case VGA_800_600_60HZ:
            params.pixelClockKHz = 40000;
            params.hSyncParams = (VgaSyncParams){ 800, 40, 128, 88, 0, 0.0f, true };
            params.vSyncParams = (VgaSyncParams){ 600,  1,   4, 23, 0, 0.0f, true };
            break;

        case VGA_1024_768_60HZ:
            params.pixelClockKHz = 65000;
            params.hSyncParams = (VgaSyncParams){ 1024, 24, 136, 160, 0, 0.0f, false };
            params.vSyncParams = (VgaSyncParams){  768,  5,   6,  27, 0, 0.0f, false };
            break;

        case VGA_1280_1024_60HZ:
            params.pixelClockKHz = 108000;
            params.hSyncParams = (VgaSyncParams){ 1280, 48, 112, 248, 0, 0.0f, true };
            params.vSyncParams = (VgaSyncParams){ 1024,  1,   3,  38, 0, 0.0f, true };
            break;
    }

    if (params.pixelClockKHz && params.hSyncParams.displayPixels && params.vSyncParams.displayPixels) {
        vgaUpdateTotalPixels(&params.hSyncParams);
        vgaUpdateTotalPixels(&params.vSyncParams);

        float scanlineTime = (float)params.hSyncParams.totalPixels / (params.pixelClockKHz * 1000.0f);
        float frameTime    = scanlineTime * (float)params.vSyncParams.totalPixels;

        params.hSyncParams.freqHz = 1.0f / scanlineTime;
        params.vSyncParams.freqHz = 1.0f / frameTime;
    }

    params.hPixelScale    = (uint32_t)pixelScale;
    params.vPixelScale    = (uint32_t)pixelScale;
    params.hVirtualPixels = params.hSyncParams.displayPixels / params.hPixelScale;
    params.vVirtualPixels = params.vSyncParams.displayPixels / params.vPixelScale;

    return params;
}
