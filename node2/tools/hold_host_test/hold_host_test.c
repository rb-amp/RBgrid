/* Host test of the node's held-period queue (rbnhold flash ring), code included verbatim from rbgrid_node_main.c. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <stdbool.h>
#include "espnow_proto.h"
/* ---- stubs ---- */
typedef int esp_err_t;
#define ESP_OK 0
#define ESP_FAIL -1
#define ESP_PARTITION_TYPE_DATA 1
typedef struct { size_t size; } esp_partition_t;
#define PART_SIZE (256*1024)
static uint8_t g_flash[PART_SIZE];
static esp_partition_t g_part = { PART_SIZE };
static int g_part_present = 1;
static long g_fail_write_after = -1;   /* simulate power loss: writes after N bytes are dropped */
static const esp_partition_t *esp_partition_find_first(int t, int st, const char *l) { (void)t;(void)st;(void)l; return g_part_present ? &g_part : NULL; }
static esp_err_t esp_partition_read(const esp_partition_t *p, size_t off, void *dst, size_t n) { (void)p; if (off+n>PART_SIZE) return ESP_FAIL; memcpy(dst, g_flash+off, n); return ESP_OK; }
static esp_err_t esp_partition_write(const esp_partition_t *p, size_t off, const void *src, size_t n) {
  (void)p; if (off+n>PART_SIZE) return ESP_FAIL;
  if (g_fail_write_after >= 0) { if ((long)n > g_fail_write_after) { n = (size_t)g_fail_write_after; } g_fail_write_after -= (long)n; if (g_fail_write_after < 0) g_fail_write_after = 0; }
  const uint8_t *s = src; for (size_t i=0;i<n;i++) g_flash[off+i] &= s[i];   /* NOR: only clears bits */
  return ESP_OK; }
static esp_err_t esp_partition_erase_range(const esp_partition_t *p, size_t off, size_t n) { (void)p; if (off%4096||n%4096||off+n>PART_SIZE) return ESP_FAIL; memset(g_flash+off,0xFF,n); return ESP_OK; }
static uint32_t esp_rom_crc32_le(uint32_t crc, const uint8_t *buf, uint32_t len) {
  crc = ~crc; for (uint32_t i=0;i<len;i++){ crc ^= buf[i]; for(int k=0;k<8;k++) crc = (crc>>1) ^ (0xEDB88320u & (-(int32_t)(crc&1))); } return ~crc; }
typedef void *SemaphoreHandle_t;
static SemaphoreHandle_t xSemaphoreCreateMutex(void) { return (void*)1; }
#define xSemaphoreTake(a,b) ((void)(a),1)
#define xSemaphoreGive(a) ((void)(a))
#define portMAX_DELAY 0
#define pdMS_TO_TICKS(x) (x)
static void vTaskDelay(int t) { (void)t; }
#define ESP_LOGE(tag, ...) do { printf("E: " __VA_ARGS__); printf("\n"); } while (0)
#define ESP_LOGW(tag, ...) do { if (g_verbose) { printf("W: " __VA_ARGS__); printf("\n"); } } while (0)
#define ESP_LOGI(tag, ...) do { if (g_verbose) { printf("I: " __VA_ARGS__); printf("\n"); } } while (0)
static int g_verbose = 0;
static const char *TAG = "T";
static uint32_t s_period_seq = 0;
static volatile uint32_t s_period_last_ack = 0;
static bool s_hub_enc_peer = true;
static int g_hub_online = 0;
static uint32_t g_sent[4096]; static int g_nsent = 0;
static int g_ack_budget = 1 << 30;     /* how many frames the hub acknowledges before going away */
static void node_send_hub(const void *buf, size_t len) {
  (void)len; const rbn_period_t *m = buf;
  if (!g_hub_online) return;
  if (g_nsent < 4096) g_sent[g_nsent++] = m->h.seq;
  if (g_ack_budget > 0) { g_ack_budget--; s_period_last_ack = m->h.seq; }
}
#include "hold_code.inc"
/* ---- helpers ---- */
static void reboot(void) {   /* RAM state lost, flash kept */
  s_held_head = s_held_n = 0; s_held_dropped = 0; s_held_lock = NULL;
  free(s_hold_q); s_hold_q = NULL; s_hold_part = NULL; s_hold_slots = 0; s_hold_q_head = s_hold_q_n = 0; s_hold_next = 0;
  s_period_seq = 0; s_period_last_ack = 0;
  hold_init();
}
static uint32_t g_content = 0;
static void push_period(void) {
  uint8_t buf[sizeof(rbn_period_t) + 2 * sizeof(rbn_period_rec_t)]; memset(buf, 0, sizeof(buf));
  rbn_period_t *m = (rbn_period_t *)buf; uint32_t seq = ++s_period_seq;
  m->h.msg_type = RBN_MSG_PERIOD; m->h.seq = seq; m->h.node_ts = 1794000000u + seq * 900u; m->rec_count = 2;
  m->recs[0].energy_wh = (float)(++g_content) * 1.37f; m->recs[1].energy_wh = (float)seq * 2 + (float)g_content;   /* unique per write */
  held_push(buf, sizeof(buf), seq);
}
static void flush_all(void) {   /* held_flush sends at most RBN_FLUSH_MAX per call: call until nothing moves */
  unsigned prev; do { prev = held_pending(); held_flush(); } while (held_pending() && held_pending() < prev);
}
static int fails = 0;
#define CHECK(c, ...) do { if (!(c)) { fails++; printf("FAIL %s:%d: ", __FILE__, __LINE__); printf(__VA_ARGS__); printf("\n"); } } while (0)
int main(void) {
  memset(g_flash, 0xFF, sizeof(g_flash));
  reboot();
  CHECK(s_hold_part != NULL && s_hold_slots == 512, "init slots %u", s_hold_slots);
  CHECK(held_pending() == 0, "fresh pending %u", held_pending());
  /* 1: offline, 3 periods */
  g_hub_online = 0; for (int i = 0; i < 3; i++) { push_period(); held_flush(); }
  CHECK(held_pending() == 3, "offline pending %u", held_pending());
  /* 2: reboot keeps them, seq continues */
  reboot();
  CHECK(held_pending() == 3, "after reboot pending %u", held_pending());
  CHECK(s_period_seq == 3, "seq after reboot %u", s_period_seq);
  /* 3: online: sent in order, acked, reboot = empty */
  g_hub_online = 1; g_nsent = 0; flush_all();
  CHECK(g_nsent == 3 && g_sent[0] == 1 && g_sent[1] == 2 && g_sent[2] == 3, "sent %d [%u %u %u]", g_nsent, g_sent[0], g_sent[1], g_sent[2]);
  CHECK(held_pending() == 0, "pending after ack %u", held_pending());
  reboot();
  CHECK(held_pending() == 0 && s_period_seq == 3, "after reboot: pending %u seq %u", held_pending(), s_period_seq);
  /* 4: partial ack then hub gone */
  g_hub_online = 0; for (int i = 0; i < 5; i++) push_period();             /* seq 4..8 */
  g_hub_online = 1; g_ack_budget = 2; g_nsent = 0; held_flush();             /* acks 4,5; 6 sent but not acked */
  CHECK(held_pending() == 3, "after partial ack pending %u", held_pending());
  g_ack_budget = 1 << 30; g_hub_online = 0;
  reboot();
  CHECK(held_pending() == 3, "partial ack + reboot pending %u", held_pending());
  g_hub_online = 1; g_nsent = 0; flush_all();
  CHECK(g_nsent == 3 && g_sent[0] == 6 && g_sent[2] == 8, "resent %d first %u last %u", g_nsent, g_sent[0], g_sent[2]);
  /* 5: overflow: 1000 periods offline */
  g_hub_online = 0; uint32_t first_new = s_period_seq + 1;
  for (int i = 0; i < 1000; i++) push_period();
  unsigned pend = held_pending();
  CHECK(pend >= 504 && pend <= 512, "overflow pending %u", pend);
  CHECK(s_held_dropped > 0, "dropped counter %u", s_held_dropped);
  uint32_t last_seq = s_period_seq;
  reboot();
  CHECK(held_pending() == pend, "overflow reboot pending %u vs %u", held_pending(), pend);
  CHECK(s_period_seq == last_seq, "overflow seq %u vs %u", s_period_seq, last_seq);
  g_hub_online = 1; g_nsent = 0; held_flush();
  CHECK(g_nsent == RBN_FLUSH_MAX, "one call sent %d (expect the cap %d)", g_nsent, RBN_FLUSH_MAX);
  flush_all();
  int ordered = 1; for (int i = 1; i < g_nsent; i++) if (g_sent[i] != g_sent[i-1] + 1) ordered = 0;
  CHECK(g_nsent == (int)pend && ordered && g_sent[g_nsent-1] == last_seq && g_sent[0] == last_seq - pend + 1,
        "overflow resend n=%d ordered=%d first=%u last=%u (expect last %u, first new %u)", g_nsent, ordered, g_sent[0], g_sent[g_nsent-1], last_seq, first_new);
  CHECK(held_pending() == 0, "overflow after flush %u", held_pending());
  /* 6: torn write (power loss while writing): the slot must be ignored */
  g_hub_online = 0; push_period(); uint32_t good = s_period_seq;
  g_fail_write_after = 40;  push_period();    /* frame data cut short, header/state never complete */
  g_fail_write_after = -1;
  reboot();
  CHECK(held_pending() == 1, "torn write pending %u (expect 1, seq %u)", held_pending(), good);
  /* 7: a corrupted frame byte → CRC skip */
  g_hub_online = 0; push_period(); push_period();
  uint16_t slot = s_hold_q[(s_hold_q_head + s_hold_q_n - 1) % s_hold_slots];
  g_flash[(size_t)slot * 512 + sizeof(rbnh_hdr_t) + 3] &= 0x00;   /* corrupt the last one */
  reboot();
  CHECK(held_pending() == 2, "crc skip pending %u (expect 2: the good one before the torn write + the first new one)", held_pending());
  /* 7b: what was queued is intact and goes out */
  g_hub_online = 1; g_nsent = 0; flush_all();
  CHECK(g_nsent == 2, "after torn+crc: sent %d (expect 2)", g_nsent);
  /* 8: no partition → RAM fallback of 8 */
  g_part_present = 0; reboot(); g_hub_online = 0;
  for (int i = 0; i < 10; i++) push_period();
  CHECK(s_held_n == 8 && s_held_dropped == 2, "RAM fallback n=%u dropped=%u", s_held_n, s_held_dropped);
  printf("%s (%d failures)\n", fails ? "FAILED" : "ALL PASS", fails);
  return fails ? 1 : 0;
}
