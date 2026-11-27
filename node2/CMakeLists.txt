# RBgrid Node 2: remote metering node for an RBgrid hub (ESP-NOW). Target: ESP32-S3, 16 MB flash (sdkconfig.node2_s3.defaults).
cmake_minimum_required(VERSION 3.16)
set(PROJECT_VER "2.0")   # image descriptor version = the node firmware version the hub shows (version); fw_ver 0x0200
include($ENV{IDF_PATH}/tools/cmake/project.cmake)
project(rbgrid_node)
