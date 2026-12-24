#!/bin/sh
# Entrypoint for the snac2 image.
# Reads these env vars:
#   TZ                  - optional time zone (for example Europe/Amsterdam)
#   SNAC_DOMAIN         - host name of the instance (default: snac.local)
#   SNAC_ADMIN_USER     - admin user name, letters, digits and _ only (default: admin)
#   SNAC_ADMIN_PASSWORD - password for the admin user. When set and not empty, this
#                         user is created if missing and its password is set on
#                         every start. When empty, the password is not changed.
#   SNAC_EXTRA_USERS    - optional comma-separated list of name:password pairs,
#                         for example "alice:secret,bob:other". Each user is
#                         created if missing and its password is set on every
#                         start. Empty entries are ignored. Malformed entries
#                         are ignored with a log line.
# The snac base directory is /data/data. It sits in the /data volume, like
# in the upstream image.
set -eu

BASE_DIR="/data/data"
SNAC_PORT="8001"
SNAC_ADDRESS="0.0.0.0"
STYLE_SRC="/usr/local/share/snac/style.css"

if [ -n "${TZ:-}" ] ; then
    ln -snf "/usr/share/zoneinfo/$TZ" /etc/localtime \
        && echo "$TZ" > /etc/timezone
fi

# snac2 checks a password like this (snac.c, hash_password and check_password):
#   the stored value is "nonce:hash"
#   hash = lowercase hex SHA-1 of the text "nonce:user:password"
#   the nonce is 8 lowercase hex digits (snac makes it with xs_fmt("%08x", r))
# This is the same value that snac2 itself writes in user/<name>/user.json.
# snac has no command to set a given password: adduser and resetpwd always make
# a random one, so we write the hash ourselves.
valid_uid() {
    case "${1:-}" in
        ''|*[!A-Za-z0-9_]*) return 1 ;;
        *) return 0 ;;
    esac
}

set_password() {
    uid=$1
    password=$2
    user_json="$BASE_DIR/user/$uid/user.json"
    created=0

    if [ ! -f "$user_json" ] ; then
        echo "User '$uid' does not exist. Creating it with snac adduser."
        if ! snac adduser "$BASE_DIR" "$uid" >/dev/null 2>&1 ; then
            echo "ERROR: snac adduser failed for user '$uid'." >&2
            return 1
        fi
        if [ ! -f "$user_json" ] ; then
            echo "ERROR: user '$uid' was not created ($user_json is missing)." >&2
            return 1
        fi
        created=1
    fi

    nonce=$(od -An -N4 -tx1 /dev/urandom 2>/dev/null | tr -d ' \n' || true)
    if [ -z "$nonce" ] ; then
        nonce=$(openssl rand -hex 4 2>/dev/null || true)
    fi
    if [ -z "$nonce" ] ; then
        echo "ERROR: cannot generate a password nonce for user '$uid'." >&2
        return 1
    fi

    hash=$(printf '%s:%s:%s' "$nonce" "$uid" "$password" | sha1sum | cut -d' ' -f1)
    if [ -z "$hash" ] ; then
        echo "ERROR: cannot hash the password for user '$uid'." >&2
        return 1
    fi
    stored="$nonce:$hash"

    # The stored value only has hex digits and a colon, so it is safe in sed.
    if ! sed -i 's/"passwd"[[:space:]]*:[[:space:]]*"[^"]*"/"passwd": "'"$stored"'"/' "$user_json" ; then
        echo "ERROR: cannot write the password for user '$uid' to $user_json." >&2
        return 1
    fi
    if ! grep -qF "\"passwd\": \"$stored\"" "$user_json" ; then
        echo "ERROR: the password for user '$uid' was not written to $user_json." >&2
        return 1
    fi

    if [ "$created" = 1 ] ; then
        echo "Created user '$uid' and set its password."
    else
        echo "Password set for user '$uid'."
    fi
    return 0
}

apply_extra_users() {
    [ -n "${SNAC_EXTRA_USERS:-}" ] || return 0

    old_ifs=$IFS
    IFS=','
    set -f
    index=0
    for entry in $SNAC_EXTRA_USERS ; do
        index=$((index + 1))
        if [ -z "$entry" ] ; then
            continue
        fi
        case "$entry" in
            *:*) ;;
            *)
                echo "SNAC_EXTRA_USERS: ignoring malformed entry $index (no ':' in name:password)." >&2
                continue
                ;;
        esac
        uid=${entry%%:*}
        password=${entry#*:}
        if [ -z "$uid" ] || [ -z "$password" ] ; then
            echo "SNAC_EXTRA_USERS: ignoring malformed entry $index (empty user name or password)." >&2
            continue
        fi
        if ! valid_uid "$uid" ; then
            echo "SNAC_EXTRA_USERS: ignoring malformed entry $index (user name '$uid' must have only letters, digits and _)." >&2
            continue
        fi
        set_password "$uid" "$password" || true
    done
    set +f
    IFS=$old_ifs
}

# Was style.css missing at the start? Check before snac init, because snac
# init always writes a default style.css and would overwrite ours.
NEED_STYLE=0
if [ ! -f "$BASE_DIR/style.css" ] ; then
    NEED_STYLE=1
fi

FIRST_BOOT=0
if [ ! -f "$BASE_DIR/server.json" ] ; then
    FIRST_BOOT=1
    SNAC_DOMAIN="${SNAC_DOMAIN:-snac.local}"
    SNAC_ADMIN_USER="${SNAC_ADMIN_USER:-admin}"
    SNAC_ADMIN_PASSWORD="${SNAC_ADMIN_PASSWORD:-}"

    echo "First boot: snac init with host name $SNAC_DOMAIN"
    mkdir -p /data

    # snac init asks for: network address, port, host name, URL prefix,
    # admin email address (optional). Empty lines take the default.
    printf '%s\n' "$SNAC_ADDRESS" "$SNAC_PORT" "$SNAC_DOMAIN" "" "" \
        | snac init "$BASE_DIR"
fi

# The admin password is set on every start, so a changed SNAC_ADMIN_PASSWORD
# takes effect after a redeploy.
admin_uid="${SNAC_ADMIN_USER:-admin}"
admin_password="${SNAC_ADMIN_PASSWORD:-}"

if ! valid_uid "$admin_uid" ; then
    echo "ERROR: SNAC_ADMIN_USER='$admin_uid' is not valid. Use only letters, digits and _." >&2
elif [ -n "$admin_password" ] ; then
    set_password "$admin_uid" "$admin_password" || true
else
    echo "SNAC_ADMIN_PASSWORD is not set or empty. The password of '$admin_uid' is not changed."
    if [ "$FIRST_BOOT" = 1 ] && [ ! -f "$BASE_DIR/user/$admin_uid/user.json" ] ; then
        # Keep the old first-boot behaviour: make the admin user and print
        # the random password that snac generates.
        echo "First boot: snac adduser $admin_uid"
        snac adduser "$BASE_DIR" "$admin_uid" || true
    fi
fi

apply_extra_users

# Put the site style into a new or empty data folder. Never replace a file
# that already exists.
if [ "$NEED_STYLE" = 1 ] ; then
    if [ -f "$STYLE_SRC" ] ; then
        if cp "$STYLE_SRC" "$BASE_DIR/style.css" ; then
            echo "Wrote $BASE_DIR/style.css from $STYLE_SRC."
        else
            echo "ERROR: cannot write $BASE_DIR/style.css." >&2
        fi
    else
        echo "WARNING: $STYLE_SRC is missing. snac will use its built-in style.css." >&2
    fi
fi

exec snac httpd "$BASE_DIR"
