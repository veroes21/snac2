#!/bin/sh
# Entrypoint for the snac2 image.
# Reads these env vars:
#   TZ                  - optional time zone (for example Europe/Amsterdam)
#   SNAC_DOMAIN         - host name of the instance (default: snac.local)
#   SNAC_ADMIN_USER     - first user name, letters, digits and _ only (default: admin)
#   SNAC_ADMIN_PASSWORD - password for the first user (default: snac generates one)
# The snac base directory is /data/data. It sits in the /data volume, like
# in the upstream image.
set -eu

BASE_DIR="/data/data"
SNAC_PORT="8001"
SNAC_ADDRESS="0.0.0.0"

if [ -n "${TZ:-}" ] ; then
    ln -snf "/usr/share/zoneinfo/$TZ" /etc/localtime \
        && echo "$TZ" > /etc/timezone
fi

if [ ! -f "$BASE_DIR/server.json" ] ; then
    SNAC_DOMAIN="${SNAC_DOMAIN:-snac.local}"
    SNAC_ADMIN_USER="${SNAC_ADMIN_USER:-admin}"
    SNAC_ADMIN_PASSWORD="${SNAC_ADMIN_PASSWORD:-}"

    echo "First boot: snac init with host name $SNAC_DOMAIN"
    mkdir -p /data

    # snac init asks for: network address, port, host name, URL prefix,
    # admin email address (optional). Empty lines take the default.
    printf '%s\n' "$SNAC_ADDRESS" "$SNAC_PORT" "$SNAC_DOMAIN" "" "" \
        | snac init "$BASE_DIR"

    echo "First boot: snac adduser $SNAC_ADMIN_USER"
    snac adduser "$BASE_DIR" "$SNAC_ADMIN_USER"

    if [ -n "$SNAC_ADMIN_PASSWORD" ] ; then
        # snac adduser makes a random password. snac stores a password as
        # "nonce:sha1(nonce:user:password)". Write the wanted password into
        # user.json with the same format.
        NONCE=$(od -An -tx1 -N4 /dev/urandom | tr -d ' \n')
        HASH=$(printf '%s:%s:%s' "$NONCE" "$SNAC_ADMIN_USER" "$SNAC_ADMIN_PASSWORD" \
            | sha1sum | cut -d' ' -f1)
        sed -i "s|\"passwd\": *\"[^\"]*\"|\"passwd\": \"${NONCE}:${HASH}\"|" \
            "$BASE_DIR/user/$SNAC_ADMIN_USER/user.json"
        echo "Password for $SNAC_ADMIN_USER is set from SNAC_ADMIN_PASSWORD."
    else
        echo "SNAC_ADMIN_PASSWORD is not set. The password printed above was made by snac."
    fi
fi

exec snac httpd "$BASE_DIR"
