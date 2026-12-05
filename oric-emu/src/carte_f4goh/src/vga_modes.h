/*
 * Parametres VGA (640x480 @ 60 Hz, etc.)
 */

#ifndef VGA_MODES_H
#define VGA_MODES_H

#include "vga.h"

typedef enum {
    VGA_640_480_60HZ,
    VGA_640_400_70HZ,
    VGA_800_600_60HZ,
    VGA_1024_768_60HZ,
    VGA_1280_1024_60HZ,
} VgaMode;

VgaParams vgaGetParams(VgaMode mode, int pixelScale);

#endif /* VGA_MODES_H */
