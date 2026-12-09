/*
 * Exemples ASM prêts à copier-coller / charger pour simulateurOric-ASM
 */
'use strict';

var ORIC_ASM_EXAMPLES = [
  {
    id: 'text',
    title: '1. Mode TEXT : Texte coloré',
    description: 'Affiche un bandeau coloré et le mot "ORIC ATMOS!" en mode TEXT ($BB80-$BFDF).',
    code:
`; Exemple 1 : Affichage d'un texte en mode TEXT
; Mémoire écran TEXT : $BB80 à $BFDF (40 colonnes x 28 lignes)
; Attributs PAPER : 16..23 ($10..$17) | INK : 0..7

    LDX #$00
bandeau:
    LDA #20          ; PAPER Bleu (20 = $14)
    STA $BBD0,X
    INX
    LDA #21          ; PAPER Magenta (21 = $15)
    STA $BBD0,X
    INX
    CPX #$28         ; 40 colonnes
    BNE bandeau

    LDA #18          ; PAPER Vert (18) sur ligne suivante
    STA $BBF8
    LDA #3           ; INK Jaune (3)
    STA $BBF9

    LDX #$00
affiche_msg:
    LDA message,X
    BEQ fin
    STA $BBFB,X
    INX
    BNE affiche_msg
fin:
    RTS

; "ORIC ATMOS!" en ASCII hexadécimal
message:
    DCB $4F, $52, $49, $43, $20, $41, $54, $4D, $4F, $53, $21, $00`
  },
  {
    id: 'hires',
    title: '2. Mode HIRES : Figure colorée (JSR $EC33)',
    description: 'Appelle la routine ROM HIRES (JSR $EC33) pour basculer en 240x200 et effacer l\'écran, dessine une figure colorée ($A000-$BF3F) et affiche un texte en bas ($BF68).',
    code:
`; Exemple 2 : Mode HIRES via routine ROM Atmos
;   $EC33 = HIRES (bascule en 240x200 + efface l'écran HIRES)
;   $EC21 = TEXT  (retour en mode texte 40x28)

    JSR $EC33        ; Appel ROM HIRES !

; Afficher un texte dans les 3 lignes du bas ($BF68..$BFDF)
    LDX #$00
titre:
    LDA msg_hires,X
    BEQ dessine
    STA $BF6A,X
    INX
    BNE titre

; Dessiner 80 lignes colorées au centre de l'écran HIRES ($A000 + 60*40 = $A960)
dessine:
    LDA #$60
    STA $00
    LDA #$A9
    STA $01
    LDX #$50         ; 80 lignes de haut
ligne:
    LDY #$00
    LDA #$14         ; PAPER Bleu ($14)
    STA ($00),Y
    INY
    LDA #$03         ; INK Jaune ($03)
    STA ($00),Y

    ; Dessiner une barre colorée sur la ligne
    LDY #$08
    LDA #$01         ; INK Rouge
    STA ($00),Y
    LDY #$09
    LDA #$7F         ; 6 pixels allumés
    STA ($00),Y
    LDY #$0A
    LDA #$02         ; INK Vert
    STA ($00),Y
    LDY #$0B
    LDA #$6A         ; Motif alterné 101010
    STA ($00),Y
    LDY #$0C
    LDA #$06         ; INK Cyan
    STA ($00),Y
    LDY #$0D
    LDA #$7F         ; 6 pixels allumés
    STA ($00),Y

    ; Ligne suivante : pointeur += 40 ($28)
    CLC
    LDA $00
    ADC #$28
    STA $00
    BCC pas_retenue
    INC $01
pas_retenue:
    DEX
    BNE ligne
    RTS

; $12=PAPER Vert, $07=INK Blanc, "DEMO HIRES ORIC"
msg_hires:
    DCB $12, $07, $44, $45, $4D, $4F, $20, $48, $49, $52, $45, $53, $20, $4F, $52, $49, $43, $00`
  },
  {
    id: 'sound',
    title: '3. Sons ROM : ZAP, EXPLODE, SHOOT, PING',
    description: 'Appelle les routines sonores de la ROM Atmos via VIA 6522 + AY-3-8910 ($FA9F, $FACB, $FAB5, $FAE1).',
    code:
`; Exemple 3 : Effets sonores ROM Oric Atmos (VIA 6522 -> AY-3-8910)
; Adresses ROM Atmos v1.1b :
;   $FA9F = ZAP
;   $FAB5 = SHOOT
;   $FACB = EXPLODE
;   $FAE1 = PING

    ; Afficher un message à l'écran
    LDX #$00
aff:
    LDA msg_son,X
    BEQ joue_sons
    STA $BB82,X
    INX
    BNE aff

joue_sons:
    JSR $FA9F        ; ZAP !
    JSR pause

    JSR $FAB5        ; SHOOT !
    JSR pause

    JSR $FACB        ; EXPLODE !
    JSR pause

    JSR $FAE1        ; PING !
    RTS

; Boucle d'attente (~1.0 seconde à 1 MHz) pour bien distinguer chaque son
pause:
    LDA #$03
    STA $02
p_super:
    LDY #$FF
p_ext:
    LDX #$FF
p_int:
    DEX
    BNE p_int
    DEY
    BNE p_ext
    DEC $02
    BNE p_super
    RTS

; $03=INK Jaune, "ZAP - SHOOT - EXPLODE - PING!"
msg_son:
    DCB $03, $5A, $41, $50, $20, $2D, $20, $53, $48, $4F, $4F, $54, $20, $2D, $20, $45, $58, $50, $4C, $4F, $44, $45, $20, $2D, $20, $50, $49, $4E, $47, $21, $00`
  }
];

// Exemples OSDK importés depuis assembly_samples/
ORIC_ASM_EXAMPLES.push({
  id: "osdk_hello",
  title: "4. OSDK : Hello World (ASM)",
  description: "Exemple OSDK hello_world_assembly : #define, #<, #>, code auto-modifiant et .asc.",
  code: "\n\n;\n; X_POS and Y_POS are used to define \n; the position of the message to display\n; on the screen.\n; This shows you that XA understand defines.\n;\n#define X_POS\t2\n#define Y_POS\t1\n\n\n;\n; Using the TEXT screen adress, and the two\n; values defined above, we compute the adress\n; of the first byte that will be accessed when\n; writing the message\n;\n#define DISPLAY_ADRESS ($BB80+X_POS+Y_POS*40)\n\n\n;\n; This is the entry point of the program.\n;\n_main\n  ; Initialise message adress\n  ; this uses self-modifying code\n  ; (the $0123 is replaced by message adress)\n  lda #<message\n  sta read+1\n  lda #>message\n  sta read+2\n\n  ; Initialise display adress\n  ; this uses self-modifying code\n  ; (the $0123 is replaced by display adress)\n  lda #<DISPLAY_ADRESS\n  sta write+1\n  lda #>DISPLAY_ADRESS\n  sta write+2\n\n  ; Start at the first character\n  ldx #0\nloop_char\n\n  ; Read the character, exit if it's a 0\nread\n  lda $0123,x\n  beq end_loop_char\n\n  ; Write the character on screen\nwrite\n  sta $0123,x\n\n  ; Next character, and loop\n  inx\n  jmp loop_char  \n\n  ; Finished !\nend_loop_char\n  rts\n\nmessage\n  .asc \"Hello World !\",0\n\n"
});
ORIC_ASM_EXAMPLES.push({
  id: "osdk_6551",
  title: "5. OSDK : Console S\u00e9rie ACIA 6551",
  description: "Exemple OSDK 6551 : envoie \"AB\" en boucle sur le port s\u00e9rie ACIA 6551 ($031C-$031F).",
  code: "\n\n;6551\n\n\n\n#define UART_TRX_BUF\t$031c \n#define UART_STATE\t\t$031d\n#define UART_CDE\t\t$031e \n#define UART_CTRL\t\t$031f\n\n\n\t.zero\n\n\t*= $50\n\n;// Some two byte values\n_zp_start_\n\nplayerP1State\n\t.dsb 1\n\t\n\t\t\n_zp_end_\n\n\n\n\n\t.text\n\n_main\n.(\n\tlda #11  ; 1011\n\tsta UART_CDE\n\tlda #30\n\tsta UART_CTRL\n\tldy #10\nloop\n\tldx #65\n\tjsr sendChar\n\tldx #66\n\tjsr sendChar\n\tdey\n\t;bne loop\n\tjmp loop\n\n\nrts\n.)\n\nsendChar\n.(\n    lda UART_STATE\n\tand #$10\n\tbeq sendChar ;0 pas vide attends\n\tstx UART_TRX_BUF\n\trts\n.)\n\ngetChar\n.(\n    lda UART_STATE\n\tand #$08\n\tbeq getChar  ;1 plein , 0 vide ici bloquant\n\tldx UART_TRX_BUF\n\trts\n.)\n\n\n\n\ntableMasque\n         ;0   1  2  3  4  5 \n\t.byt $20,$10,$8,$4,$2,$1\n\t\t\n"
});
ORIC_ASM_EXAMPLES.push({
  id: "osdk_labels",
  title: "6. OSDK : R\u00e9f\u00e9rence Labels XA",
  description: "Exemple OSDK labels : blocs .( .), labels locaux @, globaux +, \u00e9chappement &, anonymes :+/:\u2212.",
  code: "\n; ==========================================================================\n;\n;  XA Label Reference\n;  ------------------\n;  This sample demonstrates every type of label supported by XA.\n;  It assembles and runs on an Oric, but its main purpose is to serve as a reference you can read alongside the documentation.\n;\n;  Label types covered:\n;    1. Global labels             (visible everywhere)\n;    2. Scoped Global labels      (+prefix, exported in relocatable mode)\n;    3. Block-scoped labels       (.( / .) blocks)\n;    4. Block escape (&prefix)    (define a label one level up)\n;    5. Redefinable labels        (-prefix, like a variable)\n;    6. Cheap local labels        (@prefix, scoped to routine)\n;    7. Unnamed labels             (: define, :+/:- reference)\n;\n; ==========================================================================\n\n\n; Screen geometry\n#define SCREEN_BASE  $BB80\n#define LINE_WIDTH   40\n\n\n; --------------------------------------------------------------------------\n;\n;  1. Standar/global LABELS\n;\n;  A plain label is visible from anywhere in the file, both before and after its definition (XA is a two-pass assembler).  \n;  Use them for routines and data that other code needs to reference.\n;\n;  Labels outside a .( / .) block are already global.  \n;  The '+' prefix is only useful INSIDE a block: it forces the label to be visible at the global level despite being in a scope.\n;  This lets you hide a routine's internals in a block while still exposing some parts of it to the outside world.\n;\n;  The _ in front of main is only useful when linking with the C runtintime\n;\n; --------------------------------------------------------------------------\n\n_main  \n    ; The 4 labels all point to the same routine at the exact same address\n    jsr global_label\n    jsr _global_label_for_c\n    jsr global_label_in_scope\n    jsr global_label_in_scope_for_c\n\n    jsr demo_blocks\n    jsr demo_block_escape\n    jsr demo_redefinable\n    jsr demo_cheap_local\n    jsr demo_unnamed\n    rts\n\n\nglobal_label                    ; Label that is global from XA point of view, but not usable from a C module\n_global_label_for_c             ; Adding a _ in front of a label makes the label usable from a C module (where it can be used without the \"_\")\n    .(                          ; Opens a scope\n+global_label_in_scope          ; visible globally despite the block\n+global_label_in_scope_for_c    ; visible globally despite the block\nloop                            ; this one stays block-local\n    nop\n    bne loop                    ; Branch to the local label (that one can exist many times in the code since it's local)\n    rts\n    .)                          ; Closes a scope\n\n\n\n; --------------------------------------------------------------------------\n;\n;  3. BLOCK-SCOPED LABELS  (.( / .) )\n;\n;  A .( / .) pair creates a scope block.  \n;  Labels defined inside the block are local: they are invisible from outside.  \n;  This lets you reuse common names like \"loop\" without worrying about collisions.\n;\n;  The typical pattern is: entry point label outside the block, internal labels (loop, skip, done...) hidden inside.\n;\n; --------------------------------------------------------------------------\n\ndemo_blocks\n    ; Both blocks below define \"loop\" \u2014 no collision because each .( .) is its own scope.\n    .(\n    lda #65                 ; 'A'\n    ldx #0\nloop\n    sta SCREEN_BASE+LINE_WIDTH*2,x\n    inx\n    cpx #LINE_WIDTH\n    bne loop\n    .)\n\n    .(\n    lda #66                 ; 'B'\n    ldx #0\nloop                        ; same name, different scope \u2014 no problem\n    sta SCREEN_BASE+LINE_WIDTH*3,x\n    inx\n    cpx #LINE_WIDTH\n    bne loop\n    .)\n    rts\n\n\n\n; --------------------------------------------------------------------------\n;\n;  4. BLOCK ESCAPE  (&prefix)\n;\n;  When you have nested blocks, a label in the inner block is invisible\n;  to the outer block.  Prefixing it with '&' makes it visible one\n;  level up, so the outer block can reference it.\n;\n;  Use '&&' to escape two levels, '&&&' for three, etc.\n;\n; --------------------------------------------------------------------------\n\ndemo_block_escape\n    .(                          ; outer block\n    .(                          ; inner block\n&print_char                     ; & escapes one level: visible in outer block\n    lda #66                     ; 'B'\n    sta SCREEN_BASE+LINE_WIDTH*4\n    rts\n    .)\n    ; Without &, calling print_char here would fail \u2014 it would be trapped inside the inner block.  \n    ; The & makes it reachable.\n    jsr print_char\n    .)\n    rts\n\n\n; --------------------------------------------------------------------------\n;\n;  5. REDEFINABLE LABELS  (-prefix)\n;\n;  A '-' prefix allows a label to be redefined later using an assignment operator.  \n;  Normal labels can only be defined once; redefinable labels act like variables whose value can change.\n;\n;  This is handy for building tables where each row is computed from the previous one, or for compile-time counters.\n;\n; --------------------------------------------------------------------------\n\ndemo_redefinable\n    ; Start with cursor at line 6\n-cursor = SCREEN_BASE + LINE_WIDTH*6\n\n    lda #67                 ; 'C'\n    sta cursor              ; writes to line 6\n\n    ; Advance cursor to line 7\n-cursor += LINE_WIDTH\n\n    lda #68                 ; 'D'\n    sta cursor              ; writes to line 7\n\n    ; Advance cursor to line 8\n-cursor += LINE_WIDTH\n\n    lda #69                 ; 'E'\n    sta cursor              ; writes to line 8\n\n    rts\n\n\n\n; --------------------------------------------------------------------------\n;\n;  6. CHEAP LOCAL LABELS  (@prefix)\n;\n;  Cheap local labels are a lightweight alternative to .( / .) blocks.\n;  They are prefixed with '@' and are scoped to the nearest preceding standard label definition.  \n;  Each time a new standard label is defined, the cheap local scope resets, so the same @name can be reused in the next routine without collision.\n;\n;  Advantages over blocks:\n;   - No .( / .) boilerplate\n;   - One label per routine is enough to create a scope\n;   - Ideal for short loop/skip patterns inside routines\n;\n;  Rules:\n;   - @labels are only visible between their enclosing standard label and the next standard label.\n;   - You can mix @labels with .( / .) blocks if needed.\n;\n; --------------------------------------------------------------------------\n\ndemo_cheap_local\n    jsr fill_line_10\n    jsr fill_line_11\n    rts\n\n\nfill_line_10\n    ; @loop here belongs to fill_line_10's scope\n    lda #70                 ; 'F'\n    ldx #0\n@loop\n    sta SCREEN_BASE+LINE_WIDTH*10,x\n    inx\n    cpx #LINE_WIDTH\n    bne @loop\n    rts\n\n\nfill_line_11\n    ; @loop here belongs to fill_line_11's scope -- no collision!\n    lda #71                 ; 'G'\n    ldx #0\n@loop\n    sta SCREEN_BASE+LINE_WIDTH*11,x\n    inx\n    cpx #LINE_WIDTH\n    bne @loop\n    rts\n\n\n\n; --------------------------------------------------------------------------\n;\n;  7. UNNAMED LABELS  (: define, :+/:- reference)\n;\n;  Unnamed labels have no name at all.  You define one with a bare ':'\n;  at the start of a line, and reference the nearest one with :+ (next\n;  forward) or :- (previous backward).  Use :++ to skip one forward,\n;  :+++ to skip two, etc.\n;\n;  They are even more lightweight than @cheap locals \u2014 useful for tiny\n;  branches where even naming the label feels like overkill.\n;\n;  Requires the -a assembler flag (set via OSDKXAPARAMS in osdk_config.bat).\n;\n; --------------------------------------------------------------------------\n\ndemo_unnamed\n    ; Fill line 13 with 'H', then line 14 with 'I'\n    lda #72                 ; 'H'\n    ldx #0\n:                               ; first unnamed label (the loop)\n    sta SCREEN_BASE+LINE_WIDTH*13,x\n    inx\n    cpx #LINE_WIDTH\n    bne :-                      ; branch back to the nearest ':'\n\n    lda #73                 ; 'I'\n    ldx #0\n:                               ; second unnamed label (another loop)\n    sta SCREEN_BASE+LINE_WIDTH*14,x\n    inx\n    cpx #LINE_WIDTH\n    bne :-                      ; branch back \u2014 refers to THIS ':', not the first one\n    rts\n\n\n\n; --------------------------------------------------------------------------\n;\n;  SUMMARY - When to use what\n;\n;  Label type      Syntax      Best for\n;  \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500  \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500  \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n;  Standard        name        Routines, data, anything shared\n;  Global          +name       Entry points for linker (with -R)\n;  Block-scoped    .( / .)     Isolating a section of code\n;  Block-escape    &name       Exporting from inside a block\n;  Redefinable     -name       Compile-time variables / cursors\n;  Cheap local     @name       Quick loop/skip labels in routines\n;  Unnamed         : :+ :-    Tiny branches not worth naming\n;\n; --------------------------------------------------------------------------\n"
});
ORIC_ASM_EXAMPLES.push({
  id: "osdk_zp",
  title: "7. OSDK : Code en Page Z\u00e9ro",
  description: "Exemple OSDK zero_page_code : copie et ex\u00e9cute une routine directement en page z\u00e9ro ($0050).",
  code: "\n\t.text\n\n_main\n\tjsr CopyZeroPageRoutine\t\n\tjmp ZeroPageRoutine\n\t\nStartZeroPageRoutine \n\t*=$50\n \nZeroPageRoutine \n.(\n\tnop\nloop\t\n\tldx #16+1\n\tstx $BB80\n\tldx #16+4\n\tstx $BB80\n\tjmp loop\n.)\t\nEndZeroPageRoutine\n\n\t*=StartZeroPageRoutine+EndZeroPageRoutine-ZeroPageRoutine\n\t\nCopyZeroPageRoutine\t\n.(\n\tldx #0\nloop\t\n\tlda StartZeroPageRoutine,x\n\tsta ZeroPageRoutine,x\n\tinx\n\tcpx #EndZeroPageRoutine-ZeroPageRoutine\n\tbne loop\n\trts\n.)\n\n"
});
ORIC_ASM_EXAMPLES.push({
  id: "osdk_bin",
  title: "8. OSDK : Inclusion Binaire (.bin / HIRES)",
  description: "Exemple OSDK binary_include : charge picture.bin via .bin et l'affiche en mode HIRES.",
  code: "; --------------------------------------\n;           .bin and .dsb demo\n; --------------------------------------\n;\n; This sample shows you how to use \".bin\" to directly include a binary file into your executable.\n;\n\n\t.text\n\n_main\n\t; Switch to HIRES\n\tjsr _hires\n\n\t; Copy the image data to screen\n\tlda #<ImageData\n\tsta tmp0+0\n\tlda #>ImageData\n\tsta tmp0+1\n\n\tlda #<$a000\n\tsta tmp1+0\n\tlda #>$a000\n\tsta tmp1+1\n\n\tldx #18\nloop_outer\n\tldy #0\nloop_inner\n\tlda (tmp0),y\n\tsta (tmp1),y\n\tiny\n\tbne loop_inner\n\tinc tmp0+1\n\tinc tmp1+1\n\tdex\n\tbne loop_outer\n\trts\n\n;\n; Syntax:  .bin offset, length, \"filename\"\n;   offset  = byte position to start reading from\n;   length  = number of bytes (0 = rest of file)\nImageData\n\t.bin 40*35, 40*115, \"BUILD/picture.bin\"    ; 115 lines of the picture, starting at line 35\n\t.dsb 40,16+1                               ; One line worth of red paper attribute to pad\n\t\n"
});
ORIC_ASM_EXAMPLES.push({
  id: "osdk_256b",
  title: "9. OSDK : D\u00e9mo 256 octets HIRES",
  description: "Exemple OSDK demo_256_bytes : d\u00e9mo HIRES compl\u00e8te avec cercles et lignes.",
  code: "\n;// --------------------------------------\n;// 256b moving backgound (Working title)\n;// --------------------------------------\n;// (c) 2006 Mickael Pointier\n;// This code is provided as-is.\n;// I do not assume any responsability\n;// concerning the fact this is a bug-free\n;// software !!!\n;// Except that, you can use this example\n;// without any limitation !\n;// If you manage to do something with that\n;// please, contact me.\n;// --------------------------------------\n;// Note: This text was typed with a Win32\n;// editor. So perhaps the text will not be\n;// displayed correctly with other OS.\n\n\n;#define DEBUGMODE\n\n\n\n;//\n;// ROM system defines\n;// (Works only on ROM 1.1)\n;//\n#define _rom_hires\t\t$ec33\n//#define _rom_text\t\t$ec21\n\n#define _rom_ink\t\t$f210\n#define _rom_paper\t\t$f204\n\n#define _rom_ping\t\t$fa9f\n#define _rom_shoot\t\t$fab5\n#define _rom_zap\t\t$fae1\n#define _rom_explode\t$facb\n\n#define _rom_kbdclick1\t$fb14\n#define _rom_kbdclick2\t$fb2a\n\n//#define _rom_cls\t\t$ccce\n//#define _rom_lores0\t\t$d9ed\n//#define _rom_lores1\t\t$d9ea\n\n#define _rom_curset\t\t$f0c8\n#define _rom_curmov\t\t$f0fd\n#define _rom_draw\t\t$f110\n#define _rom_fill\t\t$f268\n#define _rom_circle\t\t$f37f\n\n#define _rom_redef_chars\t$f8d0\n\n#define\tKEY_NONE\t$38\n#define KEY_UP\t\t11\t//$9c\n#define\tKEY_DOWN\t10\t//$b4\n#define KEY_LEFT\t8\t//$ac\n#define KEY_RIGHT\t9\t//$bc\n#define KEY_SPACE\t32\t//$84\n#define KEY_P\t\t80\t//$9d\n#define KEY_DELETE\t127\n#define KEY_ESCAPE\t27\t//$a9\n#define KEY_ENTER\t13\n\n\n;//\n;// Page two definition\n;//\n#define ROM_CURX\t$219\n#define ROM_CURY\t$21a\n\n;//\n;// Zero page definition\n;//\n\n\t.zero\n\n\t*= $50\n\n;// Some two byte values\n_zp_start_\n\ncircle_ray\t\t\t.dsb 1\n\ntmp0\t\t\t\t.dsb 1\ntmp1\t\t\t\t.dsb 1\n\nptr_src\t\t\t\t.dsb 2\nptr_src2\t\t\t.dsb 2\n\nptr_dst\t\t\t\t.dsb 2\n\n\nparam\t\t\t\t.dsb 1\nparam_x\t\t\t\t.dsb 2\nparam_y\t\t\t\t.dsb 2\nparam_fb\t\t\t.dsb 2\n\n\n\n_zp_end_\n\n\n\n\n\t.text\n\n_main\n\t;\n\t; Switch to hires\n\t;\n#ifndef DEBUGMODE\t\n\tjsr _rom_hires\n#endif\n\n\t;\n\t; Erase the parameter area\n\t;\n\t.(\n\tlda #0\n\tldx #7\nloop\n\tsta $2e0-1,x\n\tdex \n\tbne loop\n    .)\n \n\t\t\n\t;\n\t; Force \"manualy\" text mode\n\t;\n\tlda #26\t\t; 50hz TEXT switch\n\tsta $bfdf\n\t\n\t;\n\t; More CPU time, and no more blinking cursor !\n\t;\n\tsei\n\t\n\t.(\n\t;\n\t; Let's fill screen with a pattern of characters, for example that:\n\t;\n\t; @CFI\n\t; ADGJ\n\t; BEHK\n\t;\n\tlda #0\n\tsta tmp0\n\tsta tmp1\n\t\n\tlda #<$bb80\n\tsta ptr_src+0\n\tlda #>$bb80\n\tsta ptr_src+1\n\t\n\tldx #28\nloop_y\t\n\tldy #39\nloop_x\t\n\n\t.(\n\tlda tmp0\n\tbne skip\n\tlda #12\nskip\t\n\tsec\n\tsbc #3\n\tsta tmp0\n\t.)\n\t\n\tclc\n\tlda #\"@\"\n\tadc tmp0\n\tadc tmp1\n\n\t; Write character in video memory\n\tsta (ptr_src),y\n\n\tdey\n\tbne loop_x\n\n\tsty tmp0\n\t\n\t; End of line, we write the color attribute at the begining,\n\t; and update line pointers...\n\tlda #4\t; BLUE INK\n\tsta (ptr_src),y\n\t\n\t.(\n\tclc\n\tlda tmp1\n\tadc #1\n\tcmp #3\n\tbne skip\n\tlda #0\nskip\t\n\tsta tmp1\n\t.)\n\n\tjsr IncPtrSrc\n\t\t\t\n\tdex\n\tbne loop_y\n\t.)\n\n#ifdef DEBUGMODE\t\nBreakkk\n\tjmp Breakkk\t\n#endif\t\n\t\n\tlda #1\t\n    sta $2e0+3\t\t\t; Set the FB parameter to \"draw\"    \nBigLoop\t\t\n\t.(\n\t;\n\t; Draw a first animated circle\n\t;\n\tldx circle_ray\n\tinx\n\ttxa\n\tand #15\n\tsta circle_ray\n\t\n\t;\n\t; Draw two circles\n\t;\n\tldx #2\nloop_circle\n\tstx tmp0\n\t\n\tlda CircleData-1,x\n\tsta ROM_CURX\n\tsta ROM_CURY\n\t\n\tldx circle_ray\n\tinx\n    stx $2e0+1\n        \n\tjsr _rom_circle\n\t\n\tldx tmp0\n\tdex\n\tbne loop_circle\n\t\n\t.)\n\t\n\t; Pattern register\n\tinc $213\n\t\t\t\n\t.(\n\t;\n\t; Let's dump a 24x24 pixels area of the HIRES screen to the redefined characters area :D\n\t;\n#define SCREEN_SRC $a000\n#define SCREEN_DST $b400+8*\"@\"\n\n#define SCREEN_SRC_OFFSET\t(-40*24)+1\n\t\n\tlda #<SCREEN_SRC\n\tsta ptr_src+0\n\tlda #>SCREEN_SRC\n\tsta ptr_src+1\n\t\n\tlda #<SCREEN_DST\n\tsta ptr_dst+0\n\tlda #>SCREEN_DST\n\tsta ptr_dst+1\n\n\tldx #4\nloop_x\n\tstx tmp0\n\t\n\tldx #24\nloop_y\n\t; Compute the secondary pointer to access the tiled versions \n\t; of HIRES bitmap\n\tclc\n\tlda ptr_src+0\n\tadc #<40*24\n\tsta ptr_src2+0\n\tlda ptr_src+1\n\tadc #>40*24\n\tsta ptr_src2+1\n\t\t\n\tldy #4\n\tlda (ptr_src),y\n\tora (ptr_src2),y\n\tldy #0\n\tora (ptr_src),y\n\tora (ptr_src2),y\n\t\n\t; Update the char map\n\tsta (ptr_dst),y\n\n\t; Clean the HIRES buffer\t\n\tlda #64\n\tsta (ptr_src),y\n\tsta (ptr_src2),y\n\tldy #4\n\tsta (ptr_src),y\n\tsta (ptr_src2),y\n\n\tjsr IncPtrSrc\n\t\n\t.(\n\tinc ptr_dst+0\n\tbne skip\n\tinc ptr_dst+1\nskip\n\t.)\t\n\n\tdex\n\tbne loop_y\n\n\t.(\n\tclc\n\tlda ptr_src+0\n\tadc #<SCREEN_SRC_OFFSET\n\tsta ptr_src+0\n\tlda ptr_src+1\n\tadc #>SCREEN_SRC_OFFSET\n\tsta ptr_src+1\n\t.)\t\n\t\t\n\tldx tmp0\n\tdex\n\tbne loop_x\n\t.)\n\tjmp BigLoop\n\t\n\t\nIncPtrSrc\t\n\t.(\n\tclc\n\tlda ptr_src+0\n\tadc #40\n\tsta ptr_src+0\n\tbcc skip\n\tinc ptr_src+1\nskip\t\n\t.)\n\trts\n\nCircleData\t.byt 12,24\n\t\t\t\t"
});
