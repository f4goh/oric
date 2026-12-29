/*
 * Point d'entree principal RP2040
 * Framework Arduino Earle Philhower avec main() direct (sans setup/loop)
 */

#include <Arduino.h>
#include "bus.h"
#include "config.h"

static void boot_blink(void)
{
    pinMode(ORIC_PIN_LED, OUTPUT);
    for (int i = 0; i < 3; i++) {
        digitalWrite(ORIC_PIN_LED, HIGH);
        delay(80);
        digitalWrite(ORIC_PIN_LED, LOW);
        delay(80);
    }
}

int main(void)
{
    initVariant();
    boot_blink();
    delay(50);

    busInit();
    busMainLoop();

    return 0;
}
