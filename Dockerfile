FROM nginxinc/nginx-unprivileged:stable-alpine

ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    MAPY_API_KEY="" \
    OPEN_METEO_API_KEY=""

COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY public/ /usr/share/nginx/html/

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
