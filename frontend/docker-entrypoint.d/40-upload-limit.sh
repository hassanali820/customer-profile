#!/bin/sh
set -eu

number() {
  value=$1
  fallback=$2
  case "$value" in
    ''|*[!0-9]*) printf '%s' "$fallback" ;;
    *) printf '%s' "$value" ;;
  esac
}

video=$(number "${MAX_VIDEO_MB:-100}" 100)
logo=$(number "${MAX_LOGO_MB:-5}" 5)
document=$(number "${MAX_DOCUMENT_MB:-25}" 25)

# One create request can include 5 videos, the profile picture, and up to 20 documents.
total=$((video * 5 + logo + document * 20 + 64))

sed -i "s/client_max_body_size[[:space:]]*[^;]*;/client_max_body_size ${total}m;/" /etc/nginx/conf.d/default.conf
