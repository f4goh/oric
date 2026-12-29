/*
 * Oric Atmos Emulator for Raspberry Pi Pico (RP2040)
 * Configuration materielle et carte memoire Oric
 */

#ifndef ORIC_CONFIG_H
#define ORIC_CONFIG_H

/* --------------------------------------------------------------------------
 * Horloge et memoire Oric Atmos
 * -------------------------------------------------------------------------- */
#define ORIC_CLOCK_FREQ         1000000UL
#define ORIC_AY38910_CLOCK      1000000UL

#define ORIC_RAM_START          0x0000U
#define ORIC_RAM_SIZE           0xC000U   /* 48 Ko RAM : 0x0000 - 0xBFFF */
#define ORIC_ROM_START          0xC000U
#define ORIC_ROM_SIZE           0x4000U   /* 16 Ko ROM : 0xC000 - 0xFFFF */

#define ORIC_IO_START           0x0300U
#define ORIC_IO_END             0x0400U   /* Plage I/O complete 0x0300 - 0x03FF */
#define ORIC_ACIA_START         0x031CU
#define ORIC_ACIA_END           0x0320U   /* ACIA 6551 : 0x031C - 0x031F */

#define ORIC_SCREEN_ADDR        0xBB80U
#define ORIC_HIRES_ADDR         0xA000U
#define ORIC_SCREEN_COLS        40U
#define ORIC_SCREEN_ROWS        28U
#define ORIC_MONITOR_SIZE       (ORIC_SCREEN_COLS * ORIC_SCREEN_ROWS) /* 1120 octets */

#define ORIC_SCREEN_WIDTH       240U
#define ORIC_SCREEN_HEIGHT      224U

/* --------------------------------------------------------------------------
 * Brochage RP2040 (conserve a l'identique du hardware)
 * -------------------------------------------------------------------------- */
/* VGA (PIO0) */
#define PIN_VGA_SYNC_BASE       0U   /* GPIO 0: HSYNC, GPIO 1: VSYNC */
#define PIN_VGA_RGB_BASE        2U   /* GPIO 2: R, GPIO 3: G, GPIO 4: B */

/* Matrice clavier physique Oric */
#define PIN_KEYSCAN_OUT_BASE    5U   /* GPIO 5..10 : 3 bits col + 3 bits ligne */
#define PIN_KEYSCAN_OUT_COUNT   6U
#define PIN_KEYSCAN_IN          11U

/* UART0 (ACIA 6551) */
#define PIN_UART_TX             12U
#define PIN_UART_RX             13U

/* Clavier PS/2 (PIO1) */
#define PIN_PS2_DATA            14U
#define PIN_PS2_CLOCK           15U

/* Carte SD (SPI0) */
#define PIN_SD_MISO             16U
#define PIN_SD_CS               17U
#define PIN_SD_SCK              18U
#define PIN_SD_MOSI             19U

/* Bus I2C0 */
#define PIN_I2C_SDA             20U
#define PIN_I2C_SCL             21U

/* Manette NES (PIO1) */
#define PIN_NES_CLOCK           22U
#define PIN_NES_LATCH           26U
#define PIN_NES_DATA            27U

/* LED et Audio PWM */
#define ORIC_PIN_LED            25U
#define PIN_AUDIO_PWM           28U

/* Audio */
#define SAMPLE_FREQUENCY        31480U
#define AUDIO_FILTER_ALPHA      60

/* Limites stockage SD (noms longs supportes sans troncature) */
#define SD_MAX_FILENAME_LEN     48U
#define SD_MAX_LIST_FILES       64U
#define NES_CSV_ROWS            8U
#define NES_CSV_COLS            3U

/* Pas de Microdisc (pas de PSRAM sur RP2040 VGA) */
#define ENABLE_MICRODISC        0

#endif /* ORIC_CONFIG_H */
