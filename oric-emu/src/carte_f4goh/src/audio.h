/*
 * Pilote Audio PWM + AY-3-8910 (emu2149)
 */

#ifndef ORIC_AUDIO_H
#define ORIC_AUDIO_H

#include <stdbool.h>
#include <stdint.h>
#include "config.h"

void     audioInit(int psgClock, int sampleRate);
void     audioReset(void);
void     audioUpdate(void);

void     audioSetMute(bool mute);
void     audioSetVolume(uint8_t percent);
void     audioSetDcFilter(bool enable);

uint8_t  audioReadPsg0(void);
void     audioWritePsg0(uint16_t addr, uint8_t val);

uint8_t  audioSize(void);
void     audioSaveState(uint8_t *dst);
void     audioLoadState(const uint8_t *src);

#endif /* ORIC_AUDIO_H */
