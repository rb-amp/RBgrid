#!/bin/sh
# Host test of the held-period queue (rbnhold flash ring): the queue code is taken verbatim from
# main/rbgrid_node_main.c, the flash is simulated with NOR rules (writes only clear bits, 4 KB erase).
set -e
cd "$(dirname "$0")"
src=../../main/rbgrid_node_main.c
a=$(grep -n '^#define RBN_HELD_MAX 8' $src | cut -d: -f1)
b=$(grep -n '^static inline unsigned held_pending' $src | cut -d: -f1)
sed -n "${a},${b}p" $src > hold_code.inc
gcc -O1 -Wno-unused-value -I../../main -o /tmp/rbn_hold_test hold_host_test.c
/tmp/rbn_hold_test | grep -v DROPPED
