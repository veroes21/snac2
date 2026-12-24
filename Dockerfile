# syntax=docker/dockerfile:1
# snac2 image for plain container app hosting (for example Altare).
# Based on the upstream Dockerfile from https://codeberg.org/grunfink/snac2
# Difference: this image uses docker-entrypoint.sh from this repo. That
# entrypoint takes the server name and the users from env vars, and keeps
# the user passwords in sync with those env vars on every start.

ARG ALPINE_VERSION=latest
ARG SNAC_COMMIT=0d7dc85c6fec80420d20cccad3c8956906cde847

FROM alpine:${ALPINE_VERSION} AS builder
ARG SNAC_COMMIT
RUN apk -U --no-progress --no-cache add git curl-dev openssl-dev build-base
WORKDIR /build
RUN git clone https://codeberg.org/grunfink/snac2.git . \
    && git checkout "${SNAC_COMMIT}"
RUN make \
    && make PREFIX="/build/out/usr/local" PREFIX_MAN="/build/out/usr/local/share/man" install

FROM alpine:${ALPINE_VERSION}
RUN apk -U --no-progress --no-cache add libcurl openssl tzdata ca-certificates
COPY --from=builder /build/out/ /
# Site style file: docker-entrypoint.sh copies it to /data/data/style.css
# when that file is missing.
COPY --from=builder /build/doc/style.css /usr/local/share/snac/style.css
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh && mkdir -p /data
EXPOSE 8001
VOLUME [ "/data" ]
ENTRYPOINT [ "/usr/local/bin/docker-entrypoint.sh" ]
