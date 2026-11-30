/* SPDX-FileCopyrightText: 2025-2026 Zhuhai RobotDyn Technology Co., Ltd.
 * SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
 */
/**
 * @file rbwebserver_ota.c
 * @brief OTA firmware endpoints (part of the web server, see rbwebserver_internal.h).
 *
 * GET  /api/system/version — running firmware/partition description.
 * POST /api/system/ota     — stream a .bin into the next OTA slot, validate, set boot, reboot.
 *
 * Both handlers run on the httpd task.
 */

#include "rbwebserver_internal.h"
/** @brief Persist the open hour (PARTIAL record) before a planned restart (declared in rbhome_types.h). @return Number of units flushed. */
extern int rbpower_stats_flush_open_hours(void);   /* rbhome_types.h — open-hour flush on planned restart */
#include "rbstats_migrate.h"   /* storage_state in /api/system/version (deferred migration) */
#include "esp_log.h"
#include "esp_ota_ops.h"
#include "esp_app_desc.h"
#include "esp_partition.h"
#include "esp_image_format.h"
#include "esp_rom_md5.h"
#include "mbedtls/sha256.h"       /* stream-hash the OTA upload */
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include <string.h>
#include <stdlib.h>
#include <stdio.h>

#include "rbgrid_core.h"
#include "rbled.h"             /* P2: firmware update on both LEDs */
#include "rbstorage_media.h"   /* stats_media */
#include "rbextflash_operations.h"   /* history_slots */

static const char *TAG = "RBWEBSERVER_OTA";

/* Documented in rbwebserver.h. Moved to the core (rbgrid_core_running_image_md5). */
const char* rbwebserver_running_image_md5(void) { return rbgrid_core_running_image_md5(); }

/* GET /api/system/version (documented in rbwebserver_internal.h). */
esp_err_t rbwebserver_api_version_handler(httpd_req_t *req)
{
    add_cors_headers(req);
    httpd_resp_set_type(req, "application/json");
    const esp_app_desc_t* app = esp_app_get_description();
    const esp_partition_t* running = esp_ota_get_running_partition();
    char body[400];
    snprintf(body, sizeof(body),
             "{\"version\":\"%s\",\"project\":\"%s\",\"idf\":\"%s\",\"build_date\":\"%s %s\",\"partition\":\"%s\","
             "\"storage_state\":\"%s\",\"storage_progress\":%u,\"stats_media\":\"%s\",\"history_slots\":%d,\"image_md5\":\"%s\"}",
             app ? app->version : "?", app ? app->project_name : "?", app ? app->idf_ver : "?",
             app ? app->date : "?", app ? app->time : "?", running ? running->label : "?",
             rbstats_store_state_str(), (unsigned)rbstats_migrate_progress(), rbmedia_stats_media_str(),
             (rbmedia_mode() == RBMEDIA_NONE ? 0 : rbpower_flash_max_usable_slots()), rbwebserver_running_image_md5());
    httpd_resp_sendstr(req, body);
    return ESP_OK;
}

/* POST /api/system/ota — stream a firmware .bin into the OTA slot, validate, set boot, reboot.
 * Safe: esp_ota_end validates (magic/SHA) and the boot partition is only switched on success, so a
 * truncated/bad upload leaves the running image intact (factory stays as cable-free recovery). */
static esp_err_t ota_upload(httpd_req_t *req);

/* True while a firmware image is being received and written. Background writers that would contend with the
 * OTA flash writes under a shared lock (the ESP-NOW period inject: home lock → hour image NVS commit) hold off. */
static volatile bool s_ota_busy = false;
bool rbwebserver_ota_in_progress(void) { return s_ota_busy; }
/* rbgrid_app: a node firmware transfer that still uses the passive slot stops before this upload writes it. */
void rbgrid_hub_ota_starting(void) __attribute__((weak));


/* An RBgrid-for-ESPHome image carries this tag from 1.3.1 on (the standalone hub's flash layout). Older ESPHome images
 * use another layout and would only roll back: they are refused before the boot partition is switched. */
/* An ESP-IDF app image starts with the image header (magic 0xE9), and its first segment (the one
 * esp_ota_get_partition_description reads) starts with esp_app_desc_t (magic 0xABCD5432) right after the 24-byte image
 * header and the 8-byte segment header. A bootloader image, a merged factory image or any other file fails this. */
static bool ota_first_chunk_is_app_image(const char *b, int n)
{
    if (n < 36 || (uint8_t)b[0] != 0xE9) return false;
    uint32_t m; memcpy(&m, b + 32, sizeof(m));
    return m == ESP_APP_DESC_MAGIC_WORD;
}

static bool ota_image_has_esphome_layout_tag(const esp_partition_t *p, size_t len)
{
    static const char tag[] = "RBGRID-ESPHOME-LAYOUT:standalone-v1";
    const size_t tl = sizeof(tag) - 1;
    uint8_t *buf = malloc(4096 + tl);
    if (!buf) return false;
    bool found = false;
    size_t keep = 0;
    for (size_t off = 0; off < len && !found; off += 4096) {
        size_t n = len - off < 4096 ? len - off : 4096;
        if (esp_partition_read(p, off, buf + keep, n) != ESP_OK) break;
        size_t have = keep + n;
        for (size_t i = 0; i + tl <= have; i++)
            if (buf[i] == 'R' && memcmp(buf + i, tag, tl) == 0) { found = true; break; }
        keep = have < tl - 1 ? have : tl - 1;
        memmove(buf, buf + have - keep, keep);
    }
    free(buf);
    return found;
}

esp_err_t rbwebserver_api_ota_handler(httpd_req_t *req)
{
    if (req->method == HTTP_POST) { s_ota_busy = true; rbled_process(RBLED_PROC_OTA, true); if (rbgrid_hub_ota_starting) rbgrid_hub_ota_starting(); }
    esp_err_t r = ota_upload(req);
    s_ota_busy = false;
    rbled_process(RBLED_PROC_OTA, false);   /* a successful upload restarts inside ota_upload; this runs on every failure path */
    return r;
}

static esp_err_t ota_upload(httpd_req_t *req)
{
    add_cors_headers(req);
    if (!rbapi_require_auth(req)) return ESP_FAIL;   // OTA flash requires the admin token (when provisioned)
    httpd_resp_set_type(req, "application/json");

    const esp_partition_t* running = esp_ota_get_running_partition();
    const esp_partition_t* update = esp_ota_get_next_update_partition(NULL);
    bool to_factory = false;
    /* SECOND-OTA FIX: the table has factory + ONE ota slot, and
     * esp_ota_get_next_update_partition only iterates OTA-subtype slots — running from ota_0 it
     * returns ota_0 itself, esp_ota_begin then fails PARTITION_CONFLICT and every OTA after the
     * first one died with 500. Fall back to writing the FACTORY slot in that case (esp_ota_begin
     * accepts any non-running app partition). Trade-off until the table gains ota_1 (a partition
     * table change needs a full reflash): a factory-targeted update has NO auto-rollback (otadata is
     * erased to boot factory), which the response flags as rollback:"none". */
    if (!update || update == running) {
        const esp_partition_t* factory = esp_partition_find_first(
            ESP_PARTITION_TYPE_APP, ESP_PARTITION_SUBTYPE_APP_FACTORY, NULL);
        if (factory && factory != running) {
            update = factory;
            to_factory = true;
        } else {
            update = NULL;
        }
    }
    if (!update) {
        httpd_resp_set_status(req, "500 Internal Server Error");
        httpd_resp_sendstr(req, "{\"status\":\"error\",\"message\":\"no usable update partition\"}");
        return ESP_OK;
    }
    if (req->content_len <= 0 || (size_t)req->content_len > update->size) {
        httpd_resp_set_status(req, "400 Bad Request");
        httpd_resp_sendstr(req, "{\"status\":\"error\",\"message\":\"missing or oversized firmware\"}");
        return ESP_OK;
    }
    ESP_LOGW(TAG, "OTA: receiving %d bytes into '%s' (%lu KB)", req->content_len, update->label,
             (unsigned long)(update->size / 1024));

    /* Optional integrity pins from the uploader — verified BEFORE activation.
     * X-FW-SHA256: 64-hex digest of the .bin; X-FW-Version: expected esp_app_desc version string.
     * Absent headers keep the legacy flow (esp_ota_end's own magic+SHA image validation only). */
    char want_sha[72] = {0}, want_ver[36] = {0};
    httpd_req_get_hdr_value_str(req, "X-FW-SHA256", want_sha, sizeof(want_sha));
    httpd_req_get_hdr_value_str(req, "X-FW-Version", want_ver, sizeof(want_ver));
    if (want_sha[0] && strlen(want_sha) != 64) {
        httpd_resp_set_status(req, "400 Bad Request");
        httpd_resp_sendstr(req, "{\"status\":\"error\",\"message\":\"X-FW-SHA256 must be 64 hex chars\"}");
        return ESP_OK;
    }

    /* Factory-target path: esp_ota_begin REFUSES non-OTA subtypes (is_ota_partition), so the
     * factory slot is written with the raw partition API. Image validity is still enforced:
     * X-FW-SHA256 is REQUIRED here, and esp_ota_set_boot_partition() runs the image validation
     * before switching (returns OTA_VALIDATE_FAILED on a bad image, boot selector untouched). */
    esp_ota_handle_t ota = 0;
    if (to_factory) {
        if (!want_sha[0]) {
            httpd_resp_set_status(req, "400 Bad Request");
            httpd_resp_sendstr(req, "{\"status\":\"error\",\"message\":\"factory-target OTA requires X-FW-SHA256\"}");
            return ESP_OK;
        }
        /* Erase happens ON THE FLY inside the write loop (erase-ahead per 64 KB, interleaved
         * with recv) — the same cadence OTA_WITH_SEQUENTIAL_WRITES uses. Up-front bulk erase
         * (full or 64 KB-chunked) stalls the CPU long enough that the upload socket resets
         * (observed in the field). Nothing to do here. */
    } else {
        esp_err_t be = esp_ota_begin(update, OTA_WITH_SEQUENTIAL_WRITES, &ota);
        if (be == ESP_ERR_OTA_ROLLBACK_INVALID_STATE) {
            /* the running image came from an update less than a minute ago and is not confirmed yet
             * (ota_confirm_task, 60 s on the network) — the bootloader refuses a new update until then */
            rbpower_diag_printf("ota: update refused — the running image is not confirmed yet (try again in about a minute)");
            httpd_resp_set_status(req, "409 Conflict");
            httpd_resp_set_hdr(req, "Retry-After", "60");
            httpd_resp_sendstr(req, "{\"status\":\"error\",\"error_code\":\"IMAGE_NOT_CONFIRMED\","
                                    "\"message\":\"The hub is still confirming the firmware installed less than a minute ago. "
                                    "Try again in about a minute.\",\"retry_after_s\":60}");
            return ESP_OK;
        }
        if (be != ESP_OK) {
            rbpower_diag_printf("FAIL ota: ota_begin '%s' failed: %s", update->label, esp_err_to_name(be));
            httpd_resp_set_status(req, "500 Internal Server Error");
            char eb[112];
            snprintf(eb, sizeof(eb), "{\"status\":\"error\",\"message\":\"ota_begin failed: %s\"}", esp_err_to_name(be));
            httpd_resp_sendstr(req, eb);
            return ESP_OK;
        }
    }
    char* buf = malloc(4096);
    if (!buf) { if (!to_factory) esp_ota_abort(ota); httpd_resp_send_err(req, HTTPD_500_INTERNAL_SERVER_ERROR, "oom"); return ESP_FAIL; }
    mbedtls_sha256_context sha;
    mbedtls_sha256_init(&sha);
    mbedtls_sha256_starts(&sha, 0 /* SHA-256 */);
    int remaining = req->content_len;
    size_t woff = 0, f_erased = 0;
    bool ok = true;
    int stalls = 0;
    while (remaining > 0) {
        int r = httpd_req_recv(req, buf, remaining > 4096 ? 4096 : remaining);
        if (r == HTTPD_SOCK_ERR_TIMEOUT && ++stalls <= 3) continue;   /* bounded: a stall pinned httpd forever */
        stalls = 0;
        if (r <= 0) { ok = false; break; }
        if (woff == 0 && !ota_first_chunk_is_app_image(buf, r)) {
            /* A .factory.bin (bootloader + partition table + app, for USB) or any non-app file: refuse before a
             * byte is written, with the same words on both chips. On ESP32 such a file starts with 4 KB of 0xFF
             * (esp_ota_write would fail with a bare write error); on ESP32-S3 it starts with the bootloader. */
            if (!to_factory) esp_ota_abort(ota);
            free(buf);
            mbedtls_sha256_free(&sha);
            rbpower_diag_printf("FAIL ota: not an over-the-air app image (a USB/factory image or another file) — refused");
            httpd_resp_set_status(req, "400 Bad Request");
            httpd_resp_sendstr(req, "{\"status\":\"error\",\"error_code\":\"NOT_OTA_IMAGE\","
                                    "\"message\":\"This file is not an over-the-air image. Use the .ota.bin file "
                                    "(or the hub's .bin); a .factory.bin is for the USB install.\"}");
            return ESP_OK;
        }
        unsigned img_chip = (r >= 14) ? ((uint8_t)buf[12] | ((uint8_t)buf[13] << 8)) : 0xFFFFu;
        if (woff == 0 && img_chip != CONFIG_IDF_FIRMWARE_CHIP_ID) {
            /* esp_image_header_t.chip_id (offset 12): an image built for the other chip (ESP32 vs ESP32-S3) */
            if (!to_factory) esp_ota_abort(ota);
            free(buf);
            mbedtls_sha256_free(&sha);
            rbpower_diag_printf("FAIL ota: image built for another chip (id %u, this hub %u) — refused",
                                img_chip, (unsigned)CONFIG_IDF_FIRMWARE_CHIP_ID);
            httpd_resp_set_status(req, "400 Bad Request");
            httpd_resp_sendstr(req, "{\"status\":\"error\",\"error_code\":\"WRONG_CHIP\","
                                    "\"message\":\"This file is for another chip. Use the file for this hub's chip "
                                    "(esp32s3 for an ESP32-S3 hub, esp32 for an ESP32 hub).\"}");
            return ESP_OK;
        }
        if (to_factory) {
            /* erase-ahead: make sure [woff, woff+r) is erased, one 64 KB block at a time */
            while (f_erased < woff + (size_t)r) {
                size_t chunk = 65536;
                if (f_erased + chunk > update->size) chunk = update->size - f_erased;
                if (chunk == 0 || esp_partition_erase_range(update, f_erased, chunk) != ESP_OK) { ok = false; break; }
                f_erased += chunk;
                vTaskDelay(1);
            }
            if (!ok) break;
            if (esp_partition_write(update, woff, buf, r) != ESP_OK) { ok = false; break; }
        } else if (esp_ota_write(ota, buf, r) != ESP_OK) { ok = false; break; }
        woff += (size_t)r;
        mbedtls_sha256_update(&sha, (const unsigned char*)buf, r);
        remaining -= r;
        /* Pace the upload: each flash write stops the cache on both cores, and Wi-Fi + lwIP on core 0 take the rest at
         * full rate — IDLE0 got no time for 5 s and the task watchdog reset the hub mid-upload (classic ESP32, 22.11).
         * The pause lets the TCP window close, so the sender slows and core 0 idles; about +5 s for a 1.9 MB image. */
        vTaskDelay(pdMS_TO_TICKS(10));
    }
    free(buf);
    unsigned char digest[32];
    mbedtls_sha256_finish(&sha, digest);
    mbedtls_sha256_free(&sha);
    if (!ok) {
        if (!to_factory) esp_ota_abort(ota);
        rbpower_diag_printf("FAIL ota: upload into '%s' broke at %u of %d bytes (running image intact)",
                            update->label, (unsigned)woff, req->content_len);
        httpd_resp_set_status(req, "400 Bad Request");
        httpd_resp_sendstr(req, "{\"status\":\"error\",\"message\":\"recv/write failed\"}");
        return ESP_OK;
    }
    if (want_sha[0]) {
        char got_hex[65];
        for (int i = 0; i < 32; i++) sprintf(&got_hex[i * 2], "%02x", digest[i]);
        got_hex[64] = '\0';
        if (strcasecmp(got_hex, want_sha) != 0) {
            if (!to_factory) esp_ota_abort(ota);
            ESP_LOGE(TAG, "OTA REJECTED: sha256 mismatch (got %s)", got_hex);
            rbpower_diag_printf("FAIL ota: sha256 mismatch — image rejected (got %.16s…)", got_hex);
            httpd_resp_set_status(req, "400 Bad Request");
            httpd_resp_sendstr(req, "{\"status\":\"error\",\"message\":\"sha256 mismatch — image rejected\"}");
            return ESP_OK;
        }
    }
    if (!to_factory) {
        esp_err_t err = esp_ota_end(ota);   // validates image (magic + SHA256)
        if (err != ESP_OK) {
            rbpower_diag_printf("FAIL ota: invalid image (ota_end %s)", esp_err_to_name(err));
            httpd_resp_set_status(req, "400 Bad Request");
            httpd_resp_sendstr(req, "{\"status\":\"error\",\"message\":\"invalid image (ota_end)\"}");
            return ESP_OK;
        }
    }
    /* Role switches (1.3.1): an image of another project is taken only when the uploader asks for it, and only an
     * image that fits the asked role:
     *  - X-FW-Role: node     → the RBgrid node firmware (project rbgrid_node). It confirms itself once it hears a hub
     *                          within 120 s; otherwise the bootloader returns the board to this hub image.
     *  - X-FW-Role: esphome  → RBgrid for ESPHome 1.3.1 or later (any other project than this hub's or the node's;
     *                          the ready-made images are 'rbgrid-hub'). It uses this hub's flash layout, so NVS
     *                          (energy anchors, Wi-Fi), history, event log and config stay; ESPHome confirms the
     *                          image after a minute of running, otherwise the bootloader returns to this image.
     * Anything else of another project is refused, so a stray upload never turns a hub into something else. The
     * image is already written (esp_ota_end done) but the boot partition is not switched, so a refusal leaves the
     * running hub image in charge. */
    bool to_node = false, to_esphome = false;
    {
        char want_role[12] = {0};
        httpd_req_get_hdr_value_str(req, "X-FW-Role", want_role, sizeof(want_role));
        const esp_app_desc_t* me = esp_app_get_description();
        esp_app_desc_t img;
        bool have = esp_ota_get_partition_description(update, &img) == ESP_OK;
        bool other = have && me && strncmp(img.project_name, me->project_name, sizeof(img.project_name)) != 0;
        bool is_node = have && strncmp(img.project_name, "rbgrid_node", sizeof(img.project_name)) == 0;
        bool ask_node = strcasecmp(want_role, "node") == 0;
        bool ask_esphome = strcasecmp(want_role, "esphome") == 0;
        if (want_role[0] && !ask_node && !ask_esphome) {
            httpd_resp_set_status(req, "400 Bad Request");
            httpd_resp_sendstr(req, "{\"status\":\"error\",\"error_code\":\"BAD_ROLE\",\"message\":\"X-FW-Role takes 'node' or 'esphome'\"}");
            return ESP_OK;
        }
        if (ask_node && !is_node) {
            rbpower_diag_printf("FAIL ota: switch to node refused — the image is '%.31s', not the RBgrid node firmware",
                                have ? img.project_name : "?");
            httpd_resp_set_status(req, "400 Bad Request");
            httpd_resp_sendstr(req, "{\"status\":\"error\",\"error_code\":\"NOT_NODE_IMAGE\","
                                    "\"message\":\"This file is not the RBgrid node firmware.\"}");
            return ESP_OK;
        }
        if (ask_esphome && other && !is_node && !ota_image_has_esphome_layout_tag(update, (size_t)req->content_len)) {
            rbpower_diag_printf("FAIL ota: switch to ESPHome refused — '%.31s' is an ESPHome image older than 1.3.1 "
                                "(another flash layout)", img.project_name);
            httpd_resp_set_status(req, "400 Bad Request");
            httpd_resp_sendstr(req, "{\"status\":\"error\",\"error_code\":\"ESPHOME_TOO_OLD\","
                                    "\"message\":\"This RBgrid for ESPHome image is older than 1.3.1. Use 1.3.1 or later.\"}");
            return ESP_OK;
        }
        if (ask_esphome && (!other || is_node)) {
            rbpower_diag_printf("FAIL ota: switch to ESPHome refused — the image is '%.31s', not RBgrid for ESPHome",
                                have ? img.project_name : "?");
            httpd_resp_set_status(req, "400 Bad Request");
            httpd_resp_sendstr(req, "{\"status\":\"error\",\"error_code\":\"NOT_ESPHOME_IMAGE\","
                                    "\"message\":\"This file is not RBgrid for ESPHome.\"}");
            return ESP_OK;
        }
        if (other && !ask_node && !ask_esphome) {
            rbpower_diag_printf("FAIL ota: image of another project '%.31s' refused (running '%.31s')",
                                img.project_name, me->project_name);
            httpd_resp_set_status(req, "400 Bad Request");
            httpd_resp_sendstr(req, is_node
                ? "{\"status\":\"error\",\"error_code\":\"NODE_IMAGE\",\"message\":\"This is the RBgrid node firmware. "
                  "To turn this hub into a node, use the switch-to-node step.\"}"
                : "{\"status\":\"error\",\"error_code\":\"OTHER_PROJECT\",\"message\":\"This file is not RBgrid hub firmware. "
                  "To move this hub to ESPHome, use the switch-to-ESPHome step.\"}");
            return ESP_OK;
        }
        to_node = ask_node;
        to_esphome = ask_esphome;
    }
    if (want_ver[0]) {
        esp_app_desc_t desc;
        if (esp_ota_get_partition_description(update, &desc) != ESP_OK ||
            strncmp(desc.version, want_ver, sizeof(desc.version)) != 0) {
            ESP_LOGE(TAG, "OTA REJECTED: version mismatch (image '%s' != expected '%s')",
                     desc.version, want_ver);
            rbpower_diag_printf("FAIL ota: version mismatch (image '%.31s' != expected '%.31s')", desc.version, want_ver);
            httpd_resp_set_status(req, "400 Bad Request");
            httpd_resp_sendstr(req, "{\"status\":\"error\",\"message\":\"version mismatch — image rejected\"}");
            return ESP_OK;   /* boot partition NOT switched — running image intact */
        }
    }
    esp_err_t sb = esp_ota_set_boot_partition(update);   /* factory: validates image + erases otadata */
    if (sb != ESP_OK) {
        ESP_LOGE(TAG, "set_boot failed: %s", esp_err_to_name(sb));
        rbpower_diag_printf("FAIL ota: set_boot '%s' failed: %s", update->label, esp_err_to_name(sb));
        httpd_resp_set_status(req, "500 Internal Server Error");
        char eb[96];
        snprintf(eb, sizeof(eb), "{\"status\":\"error\",\"message\":\"set_boot failed: %s\"}", esp_err_to_name(sb));
        httpd_resp_sendstr(req, eb);
        return ESP_OK;
    }
    char body[224];
    snprintf(body, sizeof(body),
             "{\"status\":\"ok\",\"message\":\"flashed, rebooting\",\"partition\":\"%s\",\"rollback\":\"%s\",\"role\":\"%s\"}",
             update->label, to_factory ? "none" : "auto", to_node ? "node" : to_esphome ? "esphome" : "hub");
    httpd_resp_sendstr(req, body);
    ESP_LOGW(TAG, "OTA applied to '%s' — rebooting in 1s", update->label);
    {
        esp_app_desc_t nd;
        bool hv = esp_ota_get_partition_description(update, &nd) == ESP_OK;
        rbpower_diag_printf("ota: %d bytes into '%s' (from '%s'), version '%.31s', rollback=%s%s — rebooting",
                            req->content_len, update->label, running ? running->label : "?",
                            hv ? nd.version : "?", to_factory ? "none" : "auto",
                            to_node ? ", switching this hub to a node" : to_esphome ? ", switching this hub to ESPHome" : "");
    }
    vTaskDelay(pdMS_TO_TICKS(1000));   // let the response flush
    /* Planned restart: persist the open hour (PARTIAL record) before going down — field OTA is
     * the most common reboot, and it used to drop up to an hour of aggregated quarters. */
    (void)rbpower_stats_flush_open_hours();
    /* Mark it PLANNED (runs the pre-restart hook too): without the marker the next boot classified every
     * OTA as "software reset (NOT planned: panic/abort?)" — a false FAIL on OTA-only hubs. */
    rbpower_mark_planned_restart();
    esp_restart();
    return ESP_OK;
}
